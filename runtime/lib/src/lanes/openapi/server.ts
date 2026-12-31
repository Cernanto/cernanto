// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
// The openapi lane's server half: what answers a request by a document
// an agent implements, on the copy's own road. A request to one of a
// document's paths is matched to its operation, validated against the
// document, composed into the typed input the operation's contract
// declares, handed to the operation, and answered by the declared
// responses; a request to any other path is left untouched, and the
// road answers that no operation stands there.
import type { IncomingMessage, ServerResponse } from 'node:http';

import { OpenAPIBackend } from 'openapi-backend';

import type { Document, Operation, Request as RouterRequest } from 'openapi-backend';

import { agentId, callOperation } from '../../language/core.js';
import { CernantoError } from '../../language/errors.js';
import { isDraining } from '../../kernel/admission.js';
import { encodeJson } from '../../kernel/json.js';

export type Json = Record<string, unknown>;

/** The arguments an operation takes, grouped as its contract declares them. */
interface OpenApiOperationArgs {
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  header?: Record<string, string>;
  body?: unknown;
  /** The request's bytes as base64, beside the parsed body, for an
   * operation whose request content declares a type besides json: the
   * bytes a webhook's signature is over, as the provider sent them. */
  rawBody?: string;
  /** Aborted when the client goes: an operation served in process (a
   * stream, bytes) reads it to stop what it does for the request, a
   * poller with nothing to say among them, since a generator that never
   * yields cannot be returned. Absent on an operation served by a call,
   * which answers once and crosses the wire. */
  signal?: AbortSignal;
}

/** A request the document refuses before any operation runs. */
interface OpenApiRefusal {
  status: number;
  message: string;
  headers?: Record<string, string>;
}

/** A request read off the socket: its method, its path without the
 * query, the query text, the headers and the body as the operation's
 * declared content reads it (parsed json, text, or bytes). */
interface OpenApiServerRequest {
  method: string;
  path: string;
  query: string;
  headers: Record<string, string | string[]>;
  body?: unknown;
  /** The body's bytes as read, handed on to the operation beside the
   * parsed body when the operation takes them. */
  rawBody?: Buffer;
}

/** A request the document takes: the operation, its typed input, and
 * the paths of that input the security schemes name as credentials. */
type OpenApiMatch =
  | { operationId: string; args: OpenApiOperationArgs; credentials: string[] }
  | { refused: OpenApiRefusal };

/** What an operation came to: a value with the success status it names
 * when the document declares several, or a failure classified by its
 * kind and, for a declared answer, carrying its status and body. */
interface OpenApiCallFailure {
  kind: string;
  message: string;
  status?: number;
  body?: unknown;
}
type OpenApiOutcome = { result: unknown; status?: number } | { error: OpenApiCallFailure };

interface OpenApiAnswer {
  status: number;
  contentType: string;
  body: string | Uint8Array;
}

const STATUS_OF_KIND: Readonly<Record<string, number>> = {
  terminal: 400,
  'contract-violation': 400,
  'judgment-inconclusive': 422,
  retryable: 503,
  'target-unavailable': 503,
};

/** The ping that keeps a server-sent stream open between events. */
const OPENAPI_STREAM_PING_MS = 15_000;

/** The cap a body is read under when the function names none. */
const OPENAPI_DEFAULT_BODY_CAP = 16 * 1024 * 1024;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The document's router, prepared once per document: the routing
 * package over a copy of the document (its `init` dereferences in
 * place), request validation on with the values coerced to their
 * declared types, unknown formats and keywords allowed, a slash at a
 * path's end counted as the document writes it (`/orders` and
 * `/orders/` are two paths), and the package's own definition check
 * disarmed (it refuses OpenAPI 3.1 constructs a valid document uses;
 * the compiler validated the document when it held the agent to it).
 *
 * @param document - The document, parsed.
 * @returns The initialized router.
 * @example const api = await openApiRouter(document);
 */
export async function openApiRouter({
  document,
  routes,
  operations,
}: DocumentLayout): Promise<PreparedRouter> {
  const copy = JSON.parse(JSON.stringify(document)) as Document;
  const api = new OpenAPIBackend({
    definition: copy,
    validate: true,
    coerceTypes: true,
    ignoreTrailingSlashes: false,
    ajvOpts: { strict: false, strictSchema: false, validateFormats: false },
  });
  api.validateDefinition = () => api.document;
  await api.init();
  return {
    api,
    operations,
    routes: routes.map(({ pattern, method }) => ({ template: new RegExp(pattern), method })),
  };
}

interface PreparedRouter {
  api: OpenAPIBackend;
  operations: ReadonlyMap<string, ServedOperation>;
  routes: { template: RegExp; method: string }[];
}

function headerValue(headers: Record<string, string | string[]>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return Array.isArray(value) ? value.join(', ') : value;
  }
  return undefined;
}

function composeArgs(
  input: ServedOperation,
  pathValues: Record<string, unknown>,
  queryValues: Record<string, unknown>,
  headers: Record<string, string | string[]>,
  body: unknown,
  rawBody?: Buffer,
): { args: OpenApiOperationArgs; credentials: string[] } {
  const { pathNames, queryNames, headerNames } = input;
  const args: OpenApiOperationArgs = {};
  if (pathNames.length > 0) {
    const path: Record<string, unknown> = {};
    for (const name of pathNames) if (pathValues[name] !== undefined) path[name] = pathValues[name];
    args.path = path;
  }
  if (queryNames.length > 0) {
    const query: Record<string, unknown> = {};
    for (const name of queryNames)
      if (queryValues[name] !== undefined) query[name] = queryValues[name];
    args.query = query;
  }
  if (headerNames.length > 0) {
    const header: Record<string, string> = {};
    for (const name of headerNames) {
      const value = headerValue(headers, name);
      if (value !== undefined) header[name] = value;
    }
    args.header = header;
  }
  if (input.body && body !== undefined) args.body = body;
  // A body of bytes is its own raw form: it is handed once, as the body.
  if (rawBody !== undefined && args.body !== undefined && !(args.body instanceof Uint8Array))
    args.rawBody = rawBody.toString('base64');
  const carried = (path: string): boolean => {
    const dot = path.indexOf('.');
    const values = args[path.slice(0, dot) as 'header' | 'query'] as
      Record<string, unknown> | undefined;
    return values !== undefined && values[path.slice(dot + 1)] !== undefined;
  };
  return { args, credentials: input.credentials.filter(carried) };
}

/** The refusal of a request no operation of the document takes: `405`
 * with the methods the document declares when the path is the
 * document's, `404` when no path fits. */
function noOperationAt(router: PreparedRouter, method: string, path: string): OpenApiRefusal {
  const allowed = router.routes
    .filter((route) => route.template.test(path))
    .map((route) => route.method);
  if (allowed.length > 0) {
    return {
      status: 405,
      message: `no operation at ${method.toUpperCase()} ${path}; the document declares ${allowed.join(', ')}`,
      headers: { allow: allowed.join(', ') },
    };
  }
  return { status: 404, message: `no operation at ${method.toUpperCase()} ${path}` };
}

/**
 * Decides which operation of the document a request is and composes
 * the operation's arguments as the document's rendered contract
 * declares them: the operation is matched by the document's router,
 * which validates the request before its arguments are composed. An
 * operation its document marks
 * `x-cernanto-open-query: true` is validated with the request's query
 * left aside: a provider's query parameters are the provider's,
 * whatever the operation declares.
 *
 * @param api - The document's router.
 * @param request - The request's method, path, query, headers and body.
 * @returns The operation and its composed arguments, or the refusal:
 *   `405` when the path is the document's and the method is not, `400`
 *   with the validator's words when the request does not validate.
 * @example
 * const match = matchOpenApiRequest(api, { method: 'GET', path: '/orders/7', query: '', headers: {} });
 * // => { operationId: 'getOrder', args: { path: { id: '7' } } }
 */
export function matchOpenApiRequest(
  router: PreparedRouter,
  request: OpenApiServerRequest,
  selected?: Operation,
): OpenApiMatch {
  const { api, operations } = router;
  const method = request.method.toLowerCase();
  const path = request.path.startsWith('/') ? request.path : `/${request.path}`;
  const headers = request.headers;
  const apiRequest: RouterRequest = {
    method,
    path,
    headers,
    query: request.query,
    ...(request.body === undefined ? {} : { body: request.body }),
  };

  const operation = selected ?? api.matchOperation(apiRequest);
  if (operation === undefined || typeof operation.operationId !== 'string') {
    return { refused: noOperationAt(router, request.method, path) };
  }
  const operationId = operation.operationId;
  const input = operations.get(operationId);
  if (!input) return { refused: noOperationAt(router, request.method, path) };
  const { openQuery } = input;
  const validated: RouterRequest = openQuery ? { ...apiRequest, query: '' } : apiRequest;
  const validation = api.validateRequest(validated, operation);
  const errors = (validation.errors ?? []).filter((error) => {
    if (openQuery && (error.instancePath === '/query' || error.instancePath.startsWith('/query/')))
      return false;
    const extra = (error.params as unknown as Json | undefined)?.['additionalProperty'];
    return !(
      error.instancePath === '/query' &&
      typeof extra === 'string' &&
      input.credentials.includes('query.' + extra)
    );
  });
  if (errors.length > 0) {
    const message = errors
      .map((error) => `${error.instancePath} ${error.message ?? ''}`)
      .join('; ');
    return { refused: { status: 400, message } };
  }

  const parsed = api.router.parseRequest(apiRequest, operation);
  const coerced: unknown = validation.coerced;
  const coercedParams =
    isRecord(coerced) && isRecord(coerced['params']) ? coerced['params'] : undefined;
  const coercedQuery =
    isRecord(coerced) && isRecord(coerced['query']) ? coerced['query'] : undefined;
  const pathValues = coercedParams ?? (isRecord(parsed.params) ? parsed.params : {});
  const queryValues =
    (openQuery ? undefined : coercedQuery) ?? (isRecord(parsed.query) ? parsed.query : {});
  const composed = composeArgs(
    input,
    pathValues,
    queryValues,
    headers,
    parsed.requestBody,
    request.rawBody,
  );
  return { operationId, ...composed };
}

export interface ServedOperation {
  name: string;
  pathNames: string[];
  queryNames: string[];
  headerNames: string[];
  credentials: string[];
  body: boolean;
  openQuery: boolean;
  request: string[];
  raw: boolean;
  success: number;
  responses: Record<
    number,
    {
      empty: boolean;
      json: boolean;
      text?: string | undefined;
      bytes?: string | undefined;
      direct: boolean;
      stream: boolean;
    }
  >;
}

function json(value: unknown): string {
  return JSON.stringify(value === undefined ? null : value);
}

export function answerOfOpenApi(media: ServedOperation, outcome: OpenApiOutcome): OpenApiAnswer {
  const { responses, success } = media;
  if ('error' in outcome) {
    const { kind, message, status, body } = outcome.error;
    const text = status === undefined ? undefined : responses[status]?.text;
    if (status !== undefined && text !== undefined && typeof body === 'string')
      return { status, contentType: text, body };
    return {
      status: status ?? STATUS_OF_KIND[kind] ?? 500,
      contentType: 'application/json',
      body: json(status !== undefined && body !== undefined ? body : { error: { kind, message } }),
    };
  }
  const named = outcome.status;
  const status =
    named !== undefined && named >= 200 && named < 300 && responses[named] !== undefined
      ? named
      : success;
  const reply = responses[status];
  if (status === 204 || !reply || reply.empty)
    return { status, contentType: 'application/json', body: '' };
  if (reply.bytes && outcome.result instanceof Uint8Array)
    return { status, contentType: reply.bytes, body: outcome.result };
  if (!reply.json && reply.text && typeof outcome.result === 'string')
    return { status, contentType: reply.text, body: outcome.result };
  return { status, contentType: 'application/json', body: json(outcome.result) };
}

/**
 * Reads a request's body whole, under the cap.
 *
 * @throws An Error carrying `status: 413` when the body runs past the cap.
 */
async function readOpenApiBody(req: IncomingMessage, cap: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const piece = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    size += piece.byteLength;
    if (size > cap) {
      throw Object.assign(new Error(`the body is over the cap of ${cap} bytes`), { status: 413 });
    }
    chunks.push(piece);
  }
  return Buffer.concat(chunks);
}

/** The body as the operation's declared request content reads it:
 * parsed json for `application/json`, text for `text/*`, the bytes
 * for anything else; undefined for an empty body. */
function openApiBodyOf(
  declared: readonly string[],
  bytes: Buffer,
  contentType: string | undefined,
): { body?: unknown; refused?: OpenApiRefusal } {
  if (bytes.byteLength === 0) return {};
  const type = (contentType ?? '').toLowerCase().split(';')[0]?.trim() ?? '';
  const wantsJson =
    declared.includes('application/json') && (type === '' || type === 'application/json');
  if (wantsJson) {
    try {
      return { body: JSON.parse(bytes.toString('utf8')) as unknown };
    } catch {
      return { refused: { status: 400, message: 'the body is not json' } };
    }
  }
  if (declared.some((entry) => entry.startsWith('text/')) || type.startsWith('text/')) {
    return { body: bytes.toString('utf8') };
  }
  return { body: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
}

/** Writes an answer to the response. */
function writeOpenApiAnswer(
  res: ServerResponse,
  answer: OpenApiAnswer,
  headers?: Record<string, string>,
): void {
  res.statusCode = answer.status;
  for (const [name, value] of Object.entries(headers ?? {})) res.setHeader(name, value);
  if (answer.body !== '' || answer.status === 200) {
    if (answer.body !== '') res.setHeader('content-type', answer.contentType);
  }
  res.end(answer.body);
}

/**
 * Writes an operation's stream as server-sent events: the stream opened
 * by a `: stream open` comment line, one `data: <the item as JSON>`
 * event per item, a `: ping` comment every fifteen seconds, and the
 * stream ended when the items end or the client goes, the iterable
 * returned when the client goes first.
 */
async function writeOpenApiStream(
  res: ServerResponse,
  items: AsyncIterable<unknown>,
  pingMs: number = OPENAPI_STREAM_PING_MS,
): Promise<void> {
  res.statusCode = 200;
  res.setHeader('content-type', 'text/event-stream');
  res.setHeader('cache-control', 'no-cache');
  res.setHeader('connection', 'keep-alive');
  res.flushHeaders();
  const state = { gone: false };
  const iterator = items[Symbol.asyncIterator]();
  const send = (text: string): void => {
    if (state.gone) return;
    try {
      res.write(text);
    } catch {
      state.gone = true;
    }
  };
  res.once('close', () => {
    state.gone = true;
    void iterator.return?.();
  });
  send(': stream open\n\n');
  const ping = setInterval(() => {
    send(': ping\n\n');
  }, pingMs);
  try {
    for (;;) {
      const next = await iterator.next();
      if (next.done === true || state.gone) break;
      send(`data: ${JSON.stringify(next.value)}\n\n`);
    }
  } catch (error) {
    send(
      `data: ${JSON.stringify({ error: error instanceof Error ? error.message : String(error) })}\n\n`,
    );
  } finally {
    clearInterval(ping);
    try {
      res.end();
    } catch {
      // The client is gone; nothing to end.
    }
  }
}

/** A failure as an operation's outcome: an Error carrying a declared
 * `status` (and `body`) answers that status; a classified error its
 * kind's; anything else is unexpected. */
function openApiFailureOf(error: unknown): OpenApiCallFailure {
  const record = isRecord(error) ? error : {};
  const message = error instanceof Error ? error.message : String(error);
  const kind = typeof record['kind'] === 'string' ? record['kind'] : 'unexpected';
  const status = typeof record['status'] === 'number' ? record['status'] : undefined;
  return {
    kind,
    message,
    ...(status === undefined ? {} : { status }),
    ...(record['body'] === undefined ? {} : { body: record['body'] }),
  };
}

interface OpenApiHandlerOptions extends ServedDocument {
  /** The road for an operation that answers a value: a call of the
   * agent's own function, journaled and traced like any call, handed
   * the paths of its input that are credentials. */
  call: (
    operationId: string,
    args: OpenApiOperationArgs,
    credentials: string[],
  ) => Promise<unknown>;
  /** The cap a body is read under. */
  bodyCap?: number;
  /** The most the arguments of an operation's call may weigh as the
   * road between copies spells them, bytes as base64: a request past it
   * is refused before anything is called. Absent, no call is weighed. */
  callCap?: number;
}

/** What is told of one request as it is served. */
interface OpenApiServing {
  /** The answer is a stream, about to begin. */
  stream?: () => void;
  /** The failure of a server that began to leave and runs nothing
   * more, else nothing: asked before an operation that is no call runs
   * here, where no admission of a call would refuse it. */
  leaving?: (operationId: string) => Error | undefined;
}

/** How far a body may grow in its call's arguments: read as text it
 * rides twice, parsed and as its bytes, and JSON spells a control
 * character in six. A body under the cap divided by this is weighed by
 * nobody. */
const CALL_GROWTH = 8;

/** What the rest of a call's arguments may weigh beside the body: the
 * path, the query and the headers, which the server caps. */
const CALL_REST_BYTES = 1024 * 1024;

/** Whether the arguments of an operation's call weigh more than the
 * cap, as the road between copies spells them. */
function overCallCap(args: OpenApiOperationArgs, read: number, cap: number): boolean {
  if (read * CALL_GROWTH + CALL_REST_BYTES <= cap) return false;
  try {
    return Buffer.byteLength(encodeJson(args)) > cap;
  } catch {
    // What cannot be spelled as one text is past any cap.
    return true;
  }
}

/** Claims a document's paths and routes values through the copy's
 * call path. Streams and bytes stay on the incoming connection. */
export function createOpenApiHandler(
  options: OpenApiHandlerOptions,
): (req: IncomingMessage, res: ServerResponse, serving?: OpenApiServing) => Promise<boolean> {
  const cap = options.bodyCap ?? OPENAPI_DEFAULT_BODY_CAP;
  let pending: Promise<PreparedRouter> | undefined;
  const prepared = () =>
    (pending ??= openApiRouter(options).catch((error: unknown) => {
      pending = undefined;
      throw error;
    }));
  const refuse = (res: ServerResponse, refusal: OpenApiRefusal): void => {
    const kind = refusal.status === 400 ? { kind: 'contract-violation' } : {};
    writeOpenApiAnswer(
      res,
      {
        status: refusal.status,
        contentType: 'application/json',
        body: json({ error: { ...kind, message: refusal.message } }),
      },
      refusal.headers,
    );
  };

  return async (req, res, serving) => {
    const router = await prepared();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;

    const headers: Record<string, string | string[]> = {};
    for (const [name, value] of Object.entries(req.headers))
      if (value !== undefined) headers[name] = value;
    const method = (req.method ?? 'GET').toUpperCase();
    const query = url.search.startsWith('?') ? url.search.slice(1) : url.search;

    // The operation first, by method and path alone and with nothing
    // validated, so the body is read as its declared content and a
    // request to no operation is refused before any body is read.
    const operation = router.api.matchOperation({ method: method.toLowerCase(), path, headers });
    if (!operation?.operationId) {
      const refusal = noOperationAt(router, method, path);
      if (refusal.status === 404) return false;
      refuse(res, refusal);
      return true;
    }
    const media = options.operations.get(operation.operationId);
    if (!media) throw new Error('missing operation ' + operation.operationId);
    const response = media.responses[media.success];
    let body: unknown;
    let bytes: Buffer | undefined;
    try {
      bytes = await readOpenApiBody(req, cap);
      const read = openApiBodyOf(media.request, bytes, headerValue(headers, 'content-type'));
      if (read.refused !== undefined) {
        refuse(res, read.refused);
        return true;
      }
      body = read.body;
    } catch (error) {
      const status = isRecord(error) && typeof error['status'] === 'number' ? error['status'] : 400;
      refuse(res, { status, message: error instanceof Error ? error.message : String(error) });
      return true;
    }
    const match = matchOpenApiRequest(
      router,
      {
        method,
        path,
        query,
        headers,
        ...(body === undefined ? {} : { body }),
        ...(media.raw ? { rawBody: bytes } : {}),
      },
      operation,
    );
    if ('refused' in match) {
      refuse(res, match.refused);
      return true;
    }
    // The router has authenticated the operator. The operation owns
    // its document's credentials. Their paths stay redacted on the call.
    const call = options.call;
    const byCall = !response?.stream && !response?.direct;
    if (
      byCall &&
      options.callCap !== undefined &&
      overCallCap(match.args, bytes.length, options.callCap)
    ) {
      refuse(res, {
        status: 413,
        message: `the request is larger than a call carries (${String(options.callCap)} bytes, its bytes as base64)`,
      });
      return true;
    }
    let outcome: OpenApiOutcome;
    try {
      let result: unknown;
      if (byCall) {
        result = await call(media.name, match.args, match.credentials);
      } else {
        // An operation that answers a stream or bytes is no call and
        // passes no admission: a server that began to leave while the
        // request came in runs nothing of it, as it takes no call.
        const leaving = serving?.leaving?.(match.operationId);
        if (leaving !== undefined) throw leaving;
        const fn = options.functions[media.name];
        if (typeof fn !== 'function') {
          throw Object.assign(new Error(`the operation ${match.operationId} is not exported`), {
            kind: 'terminal',
          });
        }
        // The client's going reaches the operation as its signal: the
        // response closes when the connection does, and an aborted
        // signal after a finished answer changes nothing.
        const control = new AbortController();
        res.once('close', () => {
          control.abort();
        });
        result = await (fn as (args: OpenApiOperationArgs) => Promise<unknown>)({
          ...match.args,
          signal: control.signal,
        });
      }
      outcome = { result };
    } catch (error) {
      outcome = { error: openApiFailureOf(error) };
    }
    if ('result' in outcome && response?.stream && isAsyncIterable(outcome.result)) {
      serving?.stream?.();
      await writeOpenApiStream(res, outcome.result);
      return true;
    }
    writeOpenApiAnswer(res, answerOfOpenApi(media, outcome));
    return true;
  };
}

// The API library initializes the validator. The materializer supplies
// everything specific to the contract and the chosen implementation.
interface DocumentLayout {
  document: Json;
  operations: ReadonlyMap<string, ServedOperation>;
  routes: { pattern: string; method: string }[];
}
export interface ServedDocument extends DocumentLayout {
  functions: Record<string, unknown>;
}

/** The most a request of the world may weigh on the copy's own road:
 * what a call between copies carries. */
const ROAD_BODY_CAP = 256 * 1024 * 1024;

/** The most the arguments of an operation's call may weigh there: the
 * same, less the room the call's own envelope takes. */
const ROAD_CALL_CAP = ROAD_BODY_CAP - 64 * 1024;

/**
 * What answers a request of the world on a copy's own road, by the
 * documents its agent implements: the first document that owns the
 * path answers, and no document's path answers false. An operation
 * that answers a value is a call of the agent's own function kept in
 * this copy, so the copy that read a request by its document runs it,
 * under its own version; `streaming` is told once an answer is a
 * stream.
 */
export function createOpenApiRoad(
  served: ServedDocument[],
): (req: IncomingMessage, res: ServerResponse, streaming: () => void) => Promise<boolean> {
  const answerers = served.map((one) =>
    createOpenApiHandler({
      ...one,
      call: async (operationId, args, credentials) =>
        (
          await callOperation(agentId(), operationId, args, credentials, {
            own: true,
          })
        ).result,
      bodyCap: ROAD_BODY_CAP,
      callCap: ROAD_CALL_CAP,
    }),
  );
  return async (req, res, streaming) => {
    for (const answers of answerers) {
      if (await answers(req, res, { stream: streaming, leaving: leavingCopy })) return true;
    }
    return false;
  };
}

/** The failure a copy that is leaving answers an operation it will not
 * run, in the words its admission refuses a call by. */
function leavingCopy(operationId: string): CernantoError | undefined {
  if (!isDraining()) return undefined;
  return new CernantoError({
    kind: 'retryable',
    message: `this copy of agent "${agentId()}" is leaving and takes no new call of ${operationId}`,
  });
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return typeof value === 'object' && value !== null && Symbol.asyncIterator in value;
}
