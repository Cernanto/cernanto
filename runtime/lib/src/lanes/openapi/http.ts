// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  isAnyArrayBuffer,
  isBigIntObject,
  isBooleanObject,
  isNumberObject,
  isStringObject,
} from 'node:util/types';
import { processFacts } from '../../kernel/facts.js';
import { CernantoError } from '../../language/errors.js';
import {
  isJsonMedia,
  mediaName,
  openApiCallArgsSchema,
  openApiOperationBindingSchema,
} from './schema.js';
import type { OpenApiCallArgs, OpenApiOperationBinding } from './schema.js';
import type { OutsideOutcome } from '../../language/outside.js';
import {
  DeclinedAttempt,
  fetchWrite,
  redirectFailure,
  declined,
  neverConnected,
  retryAfterMsOf,
  statusMayPass,
} from '../trouble.js';

// The openapi lane's wire, pure on purpose: placing a credential and
// building a request from a binding are deterministic, and the one
// attempt that touches the network takes its fetch injected so tests
// classify outcomes without a server. The generated module hands the
// attempt to the outside-call step, which journals only its outcome;
// the request itself, which may carry a resolved secret, lives in
// memory for exactly one execution.

/** A resolved credential, already placed where the scheme wants it. */
interface RequestAuth {
  header?: { name: string; value: string };
  query?: { name: string; value: string };
}

/** One ready-to-send request. `describe` is the auth agent display form
 * (method and path, query stripped) used in every error message, so an
 * api key riding a query parameter stays out of every journal and
 * trace a failure text reaches. */
interface OpenApiHttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string | Uint8Array<ArrayBuffer>;
  binaryResponses?: number[];
  binaryMedia?: Partial<Record<number | '2XX', string[]>>;
  textMedia?: Partial<Record<number | '2XX', string[]>>;
  describe: string;
}

/**
 * The binding's declared scheme applied to a resolved wire value:
 * pure, the secret rides only the caller's memory. A secured binding
 * with no credential in hand throws retryable (the account is not
 * connected yet; the call retries once it is), and a binding
 * whose api-key scheme names no carrier is a terminal mistake of the
 * document.
 */
export function openApiAuthOf(
  binding: OpenApiOperationBinding,
  secret: string | undefined,
): RequestAuth {
  const security = binding.security;
  if (security === undefined) return {};
  if (secret === undefined || secret === '') {
    throw new DeclinedAttempt(
      `the ${binding.module} api authenticates with ${security.scheme} and no credential arrived; connect the "${binding.module}" account`,
    );
  }
  if (security.scheme === 'bearer') {
    return { header: { name: 'authorization', value: `Bearer ${bearerOf(secret)}` } };
  }
  const carrier = security.name;
  if (carrier === undefined) {
    throw new CernantoError({
      kind: 'terminal',
      message: `the binding of ${binding.module}.${binding.operation} names no parameter for its api key`,
    });
  }
  return security.scheme === 'apiKeyHeader'
    ? { header: { name: carrier, value: secret } }
    : { query: { name: carrier, value: secret } };
}

const REQUEST_TIMEOUT_MS = 120_000;

/** The bound on one request to the outside world: the rule's, or the
 * shorter one a proof hands the process. It rides the machine's own
 * timer, never the journal's: the request's outcome is what the step
 * records, and a replay never makes the request again. */
function requestTimeoutMs(): number {
  const named = processFacts().requestTimeoutMs;
  return named !== undefined && Number.isFinite(named) && named > 0 ? named : REQUEST_TIMEOUT_MS;
}

function queryValueOf(value: unknown): string {
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}

const OCTET_STREAM = 'application/octet-stream';

// The supported Node runtime exposes raw JSON ahead of our TypeScript lib.
const { isRawJSON } = JSON as JSON & { isRawJSON: (value: unknown) => boolean };

// Buffer.toJSON expands every byte before a replacer can reject it. Take
// one snapshot so validation and encoding also see the same getter values.
function jsonSnapshot(
  value: unknown,
  key: string,
  seen: Map<object, unknown>,
  applyHook = true,
): unknown {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return value;
  // Copying a raw token into a plain object loses its native serialization.
  if (isRawJSON(value)) return value;
  if (ArrayBuffer.isView(value) || isAnyArrayBuffer(value)) {
    throw new CernantoError({
      kind: 'terminal',
      message: 'A JSON request body cannot contain raw bytes.',
    });
  }
  const fields = value as Record<string, unknown>;
  const hook = applyHook ? fields['toJSON'] : undefined;
  if (typeof hook === 'function') {
    // JSON.stringify calls the hook once at this position. Check the
    // returned value itself before visiting its children.
    const result: unknown = Reflect.apply(hook, value, [key]);
    if (result !== value) return jsonSnapshot(result, key, seen, false);
  }
  if (typeof value === 'function') return undefined;
  // JSON unboxes these before inspecting enumerable properties.
  if (isStringObject(value)) return String(value);
  if (isNumberObject(value)) return Number(value);
  if (isBooleanObject(value)) return Boolean.prototype.valueOf.call(value);
  if (isBigIntObject(value)) return BigInt.prototype.valueOf.call(value);
  if (seen.has(value)) return seen.get(value);
  if (Array.isArray(value)) {
    const items: unknown[] = new Array<unknown>(value.length);
    seen.set(value, items);
    for (let i = 0; i < items.length; i++) items[i] = jsonSnapshot(value[i], String(i), seen);
    return items;
  }
  const copy = Object.create(null) as Record<string, unknown>;
  seen.set(value, copy);
  for (const name of Object.keys(value)) {
    const item = applyHook && name === 'toJSON' ? hook : fields[name];
    copy[name] = jsonSnapshot(item, name, seen);
  }
  return copy;
}

// The materializer validates constant bindings once. The compiler's
// generated TypeScript and direct library users supply raw bindings.
export function prepareOpenApiBinding(raw: unknown) {
  const binding = openApiOperationBindingSchema.parse(raw);
  const mode: 'read' | 'write' = ['get', 'head', 'options'].includes(binding.method)
    ? 'read'
    : 'write';
  return { ...binding, prepared: { accept: acceptFor(binding), mode } };
}

export function bindingOf(grant: OpenApiOperationBinding) {
  return 'prepared' in grant ? grant : prepareOpenApiBinding(grant);
}

function acceptFor(binding: OpenApiOperationBinding): string {
  const text = [...new Set(Object.values(binding.textMedia ?? {}).flat())];
  const media = new Set(Object.values(binding.binaryMedia ?? {}).flat());
  if (binding.binaryResponses?.some((code) => !binding.binaryMedia?.[code])) {
    media.add(OCTET_STREAM);
  }
  if (text.length === 0) return media.size ? [...media].join(', ') : 'application/json';
  const json = text.filter(isJsonMedia);
  const other = text.filter((type) => !isJsonMedia(type));
  return [...json, ...other, ...Array.from(media, (type) => type + ';q=0.9')].join(', ');
}

// An exact response shadows the range as a whole. Without Content-Type
// every declared alternative must use the same decoder.
function responseFormat(
  request: OpenApiHttpRequest,
  status: number,
  type: string | null,
): 'empty' | 'bytes' | 'text' | 'json' | 'auto' | 'unsupported' {
  const binaryOnly = request.binaryResponses?.includes(status);
  const exact =
    binaryOnly ||
    request.binaryMedia?.[status] !== undefined ||
    request.textMedia?.[status] !== undefined;
  const key = exact ? status : '2XX';
  const bytes = request.binaryMedia?.[key] ?? (binaryOnly ? [OCTET_STREAM] : undefined);
  const text = request.textMedia?.[key];
  if (text?.length === 0 && !bytes?.length) return 'empty';
  if (type === null) {
    if (bytes?.length) return text?.length ? 'unsupported' : 'bytes';
    if (!text?.length) return 'auto';
    if (text.every(isJsonMedia)) return 'json';
    return text.some(isJsonMedia) ? 'unsupported' : 'text';
  }
  if (bytes?.some((name) => mediaName(name) === type)) return 'bytes';
  if (text?.some((name) => mediaName(name) === type)) return isJsonMedia(type) ? 'json' : 'text';
  if (bytes || text) return 'unsupported';
  // A status without media declarations uses the original text and JSON decoder.
  if (isJsonMedia(type)) return 'auto';
  if (
    type === 'application/yaml' ||
    type === 'application/x-yaml' ||
    type === 'application/x-ndjson' ||
    type === 'application/javascript'
  ) {
    return 'text';
  }
  if (!type || type.startsWith('text/') || type === 'application/xml' || type.endsWith('+xml')) {
    return 'auto';
  }
  return 'unsupported';
}

/** The bearer value of a stored secret: an oauth token payload yields
 * its access token, anything else is the token itself, so a static
 * bearer key and an oauth account the auth agent refreshes both just work. */
export function bearerOf(secret: string): string {
  try {
    const parsed = JSON.parse(secret) as { access_token?: string };
    if (typeof parsed.access_token === 'string' && parsed.access_token.length > 0) {
      return parsed.access_token;
    }
  } catch {
    // A plain string key is the common case.
  }
  return secret;
}

/**
 * Builds the request for one operation call: path template filled,
 * declared query and header parameters placed, the body encoded
 * according to the binding, and the resolved credential attached last. Only
 * parameters the binding declares ride the wire.
 */
export function openApiRequestOf(
  rawBinding: OpenApiOperationBinding,
  rawArgs: OpenApiCallArgs,
  auth: RequestAuth,
): OpenApiHttpRequest {
  const binding = bindingOf(rawBinding);
  const args = openApiCallArgsSchema.parse(rawArgs);
  let path = binding.path;
  for (const parameter of binding.parameters) {
    if (parameter.in !== 'path') continue;
    const value = args.path?.[parameter.name];
    if (value === undefined) {
      throw new CernantoError({
        kind: 'terminal',
        message: `the path parameter "${parameter.name}" of ${binding.module}.${binding.operation} has no value`,
      });
    }
    path = path.replaceAll(`{${parameter.name}}`, encodeURIComponent(queryValueOf(value)));
  }

  const query: string[] = [];
  const pair = (name: string, value: string) => new URLSearchParams([[name, value]]).toString();
  for (const parameter of binding.parameters) {
    if (parameter.in !== 'query') continue;
    const value = args.query?.[parameter.name];
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      const style = parameter.style ?? 'form';
      const explode = parameter.explode ?? style === 'form';
      if (explode) {
        for (const entry of value) query.push(pair(parameter.name, queryValueOf(entry)));
      } else {
        // Encode each element separately so a comma in the data is
        // distinguishable from a comma separating two elements.
        const separator =
          style === 'spaceDelimited' ? '%20' : style === 'pipeDelimited' ? '%7C' : ',';
        const items = value.map((entry) => {
          const encoded = encodeURIComponent(queryValueOf(entry));
          // A space or pipe in the data would have the same wire spelling
          // as the delimiter. Refuse before changing the array's meaning.
          if (encoded.includes(separator)) {
            throw new CernantoError({
              kind: 'terminal',
              message: `The query parameter "${parameter.name}" uses ${style}. An item contains its separator.`,
            });
          }
          return encoded;
        });
        query.push(pair(parameter.name, '') + items.join(separator));
      }
    } else {
      query.push(pair(parameter.name, queryValueOf(value)));
    }
  }
  if (auth.query !== undefined) query.push(pair(auth.query.name, auth.query.value));

  const headers: Record<string, string> = { accept: binding.prepared.accept };
  for (const parameter of binding.parameters) {
    if (parameter.in !== 'header') continue;
    // `headers` is the plural alias the generated operation types use.
    const value = args.header?.[parameter.name] ?? args.headers?.[parameter.name];
    if (value === undefined) continue;
    headers[parameter.name.toLowerCase()] = queryValueOf(value);
  }
  let body: OpenApiHttpRequest['body'];
  if (
    !binding.hasBody &&
    !binding.binaryBody &&
    (binding.bodyMediaType || args.body !== undefined)
  ) {
    throw new CernantoError({
      kind: 'terminal',
      message: `The operation ${binding.module}.${binding.operation} cannot send ${binding.bodyMediaType ?? 'this request body'}.`,
    });
  }
  if (args.body !== undefined) {
    if (binding.hasBody) {
      body = JSON.stringify(jsonSnapshot(args.body, '', new Map()));
    } else if (binding.binaryBody) {
      if (!(args.body instanceof Uint8Array)) {
        throw new CernantoError({
          kind: 'terminal',
          message: 'A binary request body must be a Uint8Array.',
        });
      }
      body = new Uint8Array(args.body);
    }
  }
  if (body !== undefined) {
    headers['content-type'] =
      binding.bodyMediaType ?? (typeof body === 'string' ? 'application/json' : OCTET_STREAM);
  }
  if (auth.header !== undefined) headers[auth.header.name.toLowerCase()] = auth.header.value;

  const base = binding.baseUrl.replace(/\/$/, '');
  const queryString = query.join('&');
  return {
    url: `${base}${path}${queryString.length === 0 ? '' : `?${queryString}`}`,
    method: binding.method.toUpperCase(),
    headers,
    ...(body === undefined ? {} : { body }),
    ...(binding.binaryResponses === undefined ? {} : { binaryResponses: binding.binaryResponses }),
    ...(binding.binaryMedia === undefined ? {} : { binaryMedia: binding.binaryMedia }),
    ...(binding.textMedia === undefined ? {} : { textMedia: binding.textMedia }),
    describe: `${binding.method.toUpperCase()} ${base}${path}`,
  };
}

// Stop at the first unexpected byte instead of buffering an entire reply.
async function hasPayload(stream: AsyncIterable<Uint8Array> | null): Promise<boolean> {
  if (stream === null) return false;
  for await (const part of stream) {
    if (part.byteLength > 0) return true;
  }
  return false;
}

/**
 * Runs one attempt: transient troubles (network failures, timeouts,
 * 408/425/429, every 5xx) throw retryable so the store retries;
 * everything else lands in the journal as a value, success and
 * terminal refusals alike.
 */
export async function attemptOpenApiRequest(
  request: OpenApiHttpRequest,
  fetchFn: typeof fetch = fetch,
): Promise<OutsideOutcome<unknown>> {
  // The answer is the status line and the body both: a connection that
  // fails while the body arrives never answered, as one that fails
  // before the headers did not.
  let response: Response | undefined;
  let text: string;
  let jsonRequired = false;
  let followed = false;
  try {
    const init = {
      method: request.method,
      headers: request.headers,
      ...(request.body === undefined ? {} : { body: request.body }),
      signal: AbortSignal.timeout(requestTimeoutMs()),
    };
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      response = await fetchFn(request.url, init);
    } else {
      ({ response, followed } = await fetchWrite(fetchFn, request.url, init));
    }
    if (response.ok) {
      if (request.method === 'HEAD' || response.status === 204 || response.status === 205) {
        await response.body?.cancel().catch(() => undefined);
        return { ok: undefined };
      }
      const type = response.headers.get('content-type');
      const format = responseFormat(
        request,
        response.status,
        type === null ? null : mediaName(type),
      );
      // An empty success overrides the range even when the server left a
      // default Content-Type on the response. A zero-byte file is still a file.
      if (format === 'empty') {
        if (!(await hasPayload(response.body))) return { ok: undefined };
        if (followed) throw redirectFailure();
        return {
          failed: {
            kind: 'terminal',
            status: response.status,
            message: `${request.describe} answered ${String(response.status)} with an unexpected response body.`,
          },
        };
      }
      if (format === 'bytes') {
        return { ok: new Uint8Array(await response.arrayBuffer()) };
      }
      if (format === 'text') return { ok: await response.text() };
      jsonRequired = format === 'json';
      // Retrying an unsupported response could repeat a completed write.
      if (format === 'unsupported') {
        await response.body?.cancel().catch(() => undefined);
        if (followed) throw redirectFailure();
        return {
          failed: {
            kind: 'terminal',
            status: response.status,
            message:
              type === null
                ? `${request.describe} answered ${String(response.status)} without Content-Type. The response format is ambiguous.`
                : `${request.describe} answered ${String(response.status)} with unsupported content type ${type}.`,
          },
        };
      }
    }
    text = await response.text();
  } catch (error) {
    const message = `${request.describe} failed: ${error instanceof Error ? error.message : String(error)}`;
    if (!response && neverConnected(error)) throw new DeclinedAttempt(message);
    throw new CernantoError({ kind: 'retryable', message });
  }
  let body: unknown;
  if (jsonRequired || text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      if (jsonRequired) {
        if (followed) throw redirectFailure();
        return {
          failed: {
            kind: 'terminal',
            status: response.status,
            message: `${request.describe} answered ${String(response.status)} with invalid JSON.`,
          },
        };
      }
      body = text;
    }
  }
  if (response.ok) {
    return { ok: body };
  }
  const snippet = text.slice(0, 300);
  if (statusMayPass(response.status)) {
    const retryAfterMs = retryAfterMsOf(response);
    const message = `${request.describe} answered ${String(response.status)}: ${snippet}`;
    if (!response.redirected && declined(response.status, retryAfterMs))
      throw new DeclinedAttempt(message, retryAfterMs);
    throw new CernantoError({
      kind: 'retryable',
      message,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    });
  }
  return {
    failed: {
      kind: 'terminal',
      message: `${request.describe} answered ${String(response.status)}: ${snippet}`,
      status: response.status,
    },
  };
}
