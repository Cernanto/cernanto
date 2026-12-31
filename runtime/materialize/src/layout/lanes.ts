// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The lane modules an agent imports for its openapi and mcp grants,
// written at materialize from the documents the package carries
// (`openapi/`, `mcp/`): one function per operation or tool over
// runtime-lib's lane wires, the call-through and the auth ladders
// beside them. The types the coding assistant saw are the compiler's twins and are
// erased here; the names are the document's own by one naming rule, so
// the twins and this glue agree without the type engine. An mcp grant
// names a remote server by its url or a local one by its command; a
// local server's module is named by the compiler alone, read here off
// the file its listing is filed under in the package.

import {
  MCP_URL_PATTERN,
  commandLabelOf,
  keptMcpToolOf,
  mcpSchemaHashOf,
  parseMcpCommand,
  prepareMcpCommand,
} from '@cernanto/runtime-lib/mcp';
import { isJsonMedia, mediaName, prepareOpenApiBinding } from '@cernanto/runtime-lib/openapi';
import type { ServedOperation } from '@cernanto/runtime-lib/openapi-server';
import { parse as parseYaml } from 'yaml';

import type { WireFunctions } from './declarations.js';
import { RESERVED, assertName, exportedFunction, imported, localsOf, pickedFrom } from './glue.js';
import type { Onboarding, ReadPackage } from './manifest.js';

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? (value as unknown[]) : [];
}

function cleanLabel(host: string, fallback: string): string {
  const label = host.split('.')[0] ?? '';
  const cleaned = label.replace(/[^A-Za-z0-9-]/g, '-').toLowerCase();
  return cleaned === '' ? fallback : cleaned;
}

/** The module name an mcp grant derives from its server url (the
 * host's first label: `mcp.stripe.com` reads `stripe`). */
export function mcpModuleName(url: string): string {
  const parsed = URL.parse(url);
  if (parsed === null) return 'server';
  const host = parsed.hostname.startsWith('mcp.') ? parsed.hostname.slice(4) : parsed.hostname;
  return cleanLabel(host, 'server');
}

/** The module name an openapi grant derives from its url and document:
 * by the first server of the document's own list, else by the
 * document's url. A package's code imports the module by this name, so
 * the name rests on what named it when the package was compiled, and a
 * server a path names moves no module's name. */
export function openApiModuleName(documentUrl: string, document: unknown): string {
  let hostname: string | undefined;
  if (isRecord(document)) {
    const first = listOf(document['servers'])[0];
    if (isRecord(first) && typeof first['url'] === 'string') {
      hostname = URL.parse(first['url'])?.hostname;
    }
  }
  hostname ??= URL.parse(documentUrl)?.hostname;
  if (hostname === undefined) return 'api';
  const host = hostname.startsWith('api.')
    ? hostname.slice(4)
    : hostname.startsWith('www.')
      ? hostname.slice(4)
      : hostname;
  return cleanLabel(host, 'api');
}

function splitWords(text: string): string[] {
  return text.split(/[^A-Za-z0-9]+/).filter((part) => part !== '');
}

/** A name's words camel-cased. */
export function camelCase(text: string): string {
  return splitWords(text)
    .map((part, index) =>
      index === 0 ? part.toLowerCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase(),
    )
    .join('');
}

/** A tool's function name: its name's words camel-cased, `tool` when
 * nothing remains. */
function toolFunctionName(name: string): string {
  const joined = camelCase(name);
  return joined === '' ? 'tool' : joined;
}

function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** An operation's function name from the document alone: its
 * operationId's words when it has one, else the method and path's, the
 * first word lower-cased at its first letter and the rest upper-cased
 * at theirs; `operation` when nothing remains, `op` prefixed when it
 * starts with a digit. */
export function operationIdentifier(
  operationId: string | undefined,
  method: string,
  path: string,
): string {
  const source = operationId ?? `${method} ${path}`;
  const joined = splitWords(source)
    .map((part, index) =>
      index === 0
        ? part.charAt(0).toLowerCase() + part.slice(1)
        : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join('');
  if (joined === '') return 'operation';
  return /^[0-9]/.test(joined) ? `op${joined}` : joined;
}

function originOf(url: string): string | undefined {
  const parsed = URL.parse(url);
  return parsed === null ? undefined : parsed.origin;
}

function resolvePointer(document: Json, ref: string): unknown {
  let current: unknown = document;
  for (const rawSegment of ref.slice(2).split('/')) {
    const segment = rawSegment.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(current)) current = (current as unknown[])[Number(segment)];
    else if (isRecord(current)) current = current[segment];
    else return undefined;
  }
  return current;
}

function deref(document: Json, schema: unknown): Json | undefined {
  let current = schema;
  const seen = new Set<string>();
  while (isRecord(current) && typeof current['$ref'] === 'string') {
    const ref = current['$ref'];
    if (!ref.startsWith('#/') || seen.has(ref)) return undefined;
    seen.add(ref);
    const target = resolvePointer(document, ref);
    if (!isRecord(target)) return undefined;
    current = target;
  }
  return isRecord(current) ? current : undefined;
}

const METHOD_ORDER = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];

interface WalkedOperation {
  path: string;
  method: string;
  operation: Json;
  pathItem: Json;
}

/** The compiler names each method at each path in sorted order. Two
 * paths can share a definition through a reference and still call
 * different URLs. */
function walkOperations(document: Json, paths: Json, serving = false): WalkedOperation[] {
  const walked: WalkedOperation[] = [];
  for (const path of Object.keys(paths).sort((a, b) => a.localeCompare(b))) {
    const pathItem = deref(document, paths[path]);
    if (pathItem === undefined) continue;
    for (const method of serving ? [...METHOD_ORDER, 'trace'] : METHOD_ORDER) {
      const operation = pathItem[method];
      if (!isRecord(operation)) continue;
      walked.push({ path, method, operation, pathItem });
    }
  }
  return walked;
}

/** The one server a document's operations are called at: the first of
 * its own list, and, for a document that names none of its own, the
 * first server its paths name, the first operation's in walk order that
 * names one, its own list before its path item's. One document is one
 * server and one account, so no operation carries the account's
 * credential to another host. */
function documentServerOf(document: Json): Json | undefined {
  // A list names a server by its first entry, when that entry carries a
  // url; one that carries none names nothing, and the next list is read.
  const named = (servers: unknown): Json | undefined => {
    const first = listOf(servers)[0];
    return isRecord(first) && typeof first['url'] === 'string' ? first : undefined;
  };
  const own = named(document['servers']);
  if (own !== undefined) return own;
  const paths = document['paths'];
  if (!isRecord(paths)) return undefined;
  for (const walked of walkOperations(document, paths)) {
    const first = named(walked.operation['servers']) ?? named(walked.pathItem['servers']);
    if (first !== undefined) return first;
  }
  return undefined;
}

interface BindingParameter {
  name: string;
  in: 'path' | 'query' | 'header';
  required: boolean;
  style?: string;
  explode?: boolean;
}

function collectParameters(document: Json, walked: WalkedOperation): BindingParameter[] {
  const shared = listOf(walked.pathItem['parameters']);
  const own = listOf(walked.operation['parameters']);
  const byKey = new Map<string, BindingParameter>();
  for (const entry of [...shared, ...own]) {
    const parameter = deref(document, entry);
    if (parameter === undefined) continue;
    const name = parameter['name'];
    const where = parameter['in'];
    if (typeof name !== 'string' || typeof where !== 'string') continue;
    if (where !== 'path' && where !== 'query' && where !== 'header') continue;
    byKey.set(`${where}:${name}`, {
      name,
      in: where,
      required: where === 'path' ? true : parameter['required'] === true,
      ...(where === 'query' && typeof parameter['style'] === 'string'
        ? { style: parameter['style'] }
        : {}),
      ...(where === 'query' && typeof parameter['explode'] === 'boolean'
        ? { explode: parameter['explode'] }
        : {}),
    });
  }
  return [...byKey.values()];
}

const OCTET_STREAM = 'application/octet-stream';

// Match the compiler's rule at the media entry. A file part in a form
// does not make the entire form a stream of bytes.
function contentMedia(document: Json, content: Json) {
  const keys = Object.keys(content);
  const json = keys.find((key) => mediaName(key) === 'application/json') ?? keys.find(isJsonMedia);
  const raw: string[] = [];
  const text: string[] = [];
  for (const key of keys) {
    const type = mediaName(key);
    if (type.includes('*')) continue;
    if (isJsonMedia(type)) {
      text.push(key);
      continue;
    }
    const entry = content[key];
    const schema = isRecord(entry) ? deref(document, entry['schema']) : undefined;
    const string = schema?.['type'] === 'string';
    const binary = string && schema['format'] === 'binary';
    if (
      type === OCTET_STREAM ||
      (binary &&
        !type.startsWith('multipart/') &&
        type !== 'application/x-www-form-urlencoded' &&
        type !== 'text/event-stream')
    ) {
      raw.push(key);
    } else if (string && !binary) {
      text.push(key);
    }
  }
  return { json, raw, text };
}

function requestMedia(document: Json, operation: Json) {
  const body = deref(document, operation['requestBody']);
  const content = body?.['content'];
  if (!isRecord(content)) return { hasBody: false };
  const { json, raw } = contentMedia(document, content);
  if (json)
    return { hasBody: true, ...(json === 'application/json' ? {} : { bodyMediaType: json }) };
  const selected = raw.find((type) => mediaName(type) === OCTET_STREAM) ?? raw[0];
  if (selected)
    return {
      hasBody: false,
      binaryBody: true,
      ...(selected === OCTET_STREAM ? {} : { bodyMediaType: selected }),
    };
  const first = Object.keys(content)[0];
  return {
    hasBody: false,
    ...(body?.['required'] === true && first ? { bodyMediaType: first } : {}),
  };
}

function responseMedia(document: Json, entry: WalkedOperation) {
  const responses = entry.operation['responses'];
  if (!isRecord(responses)) return {};
  const binaryResponses: number[] = [];
  const binaryMedia: Record<string, string[]> = {};
  const textMedia: Record<string, string[]> = {};
  const hasRange = Object.hasOwn(responses, '2XX');
  for (const [code, value] of Object.entries(responses)) {
    const range = code === '2XX';
    if (!range && !/^2[0-9]{2}$/.test(code)) continue;
    const content = deref(document, value)?.['content'];
    if (
      entry.method === 'head' ||
      code === '204' ||
      code === '205' ||
      !isRecord(content) ||
      !Object.keys(content).length
    ) {
      textMedia[code] = [];
      continue;
    }
    const { raw, text } = contentMedia(document, content);
    if (text.length || (hasRange && !range && !raw.length)) textMedia[code] = text;
    if (!raw.length) continue;
    if (!range && !text.length) binaryResponses.push(Number(code));
    if (range || text.length || raw.some((type) => type !== OCTET_STREAM)) binaryMedia[code] = raw;
  }
  return {
    ...(binaryResponses.length ? { binaryResponses } : {}),
    ...(Object.keys(binaryMedia).length ? { binaryMedia } : {}),
    ...(Object.keys(textMedia).length ? { textMedia } : {}),
  };
}

/** An oauth2 scheme's authorization-code flow, as the document
 * declares it: the module runs it on the plane. */
interface Oauth2Flow {
  authorizationUrl: string;
  tokenUrl: string;
}

interface Security {
  scheme: 'bearer' | 'apiKeyHeader' | 'apiKeyQuery';
  name?: string;
  description?: string;
  oauth2?: Oauth2Flow;
  /** The scopes an oauth2 requirement names, else the flow's own. */
  scopes?: string[];
}

/** The first security requirement with any key: its first key in
 * sorted order, and the scopes it names for that key. */
function securityRequirement(requirements: unknown): { key: string; scopes: string[] } | undefined {
  for (const requirement of listOf(requirements)) {
    if (!isRecord(requirement)) continue;
    const key = Object.keys(requirement).sort()[0];
    if (key === undefined) continue;
    const scopes = listOf(requirement[key]).filter(
      (scope): scope is string => typeof scope === 'string',
    );
    return { key, scopes };
  }
  return undefined;
}

function readScheme(scheme: unknown): Security | undefined {
  if (!isRecord(scheme)) return undefined;
  const type = scheme['type'];
  const description =
    typeof scheme['description'] === 'string'
      ? scheme['description'].trim().slice(0, 500)
      : undefined;
  const carry = (resolved: Security): Security =>
    description !== undefined && description !== '' ? { ...resolved, description } : resolved;
  if (type === 'oauth2') {
    const flows = scheme['flows'];
    const code = isRecord(flows) ? flows['authorizationCode'] : undefined;
    if (
      isRecord(code) &&
      typeof code['authorizationUrl'] === 'string' &&
      typeof code['tokenUrl'] === 'string'
    ) {
      return carry({
        scheme: 'bearer',
        oauth2: { authorizationUrl: code['authorizationUrl'], tokenUrl: code['tokenUrl'] },
        scopes: Object.keys(isRecord(code['scopes']) ? code['scopes'] : {}),
      });
    }
    return carry({ scheme: 'bearer' });
  }
  if (
    (type === 'http' && String(scheme['scheme']).toLowerCase() === 'bearer') ||
    type === 'openIdConnect'
  ) {
    return carry({ scheme: 'bearer' });
  }
  if (type === 'apiKey' && typeof scheme['name'] === 'string') {
    if (scheme['in'] === 'header') return carry({ scheme: 'apiKeyHeader', name: scheme['name'] });
    if (scheme['in'] === 'query') return carry({ scheme: 'apiKeyQuery', name: scheme['name'] });
  }
  return undefined;
}

function operationSecurity(document: Json, operation: Json): Security | undefined {
  const requirements = Array.isArray(operation['security'])
    ? operation['security']
    : document['security'];
  const requirement = securityRequirement(requirements);
  if (requirement === undefined) return undefined;
  const components = document['components'];
  const schemes = isRecord(components) ? components['securitySchemes'] : undefined;
  const security = readScheme(
    isRecord(schemes) ? deref(document, schemes[requirement.key]) : undefined,
  );
  if (security?.oauth2 !== undefined && requirement.scopes.length > 0) {
    return { ...security, scopes: requirement.scopes };
  }
  return security;
}

/** The security a binding carries on the wire: the scheme and its
 * carrier; the flow and the scopes stay at the module's level. */
function wireSecurity(security: Security): Record<string, unknown> {
  return {
    scheme: security.scheme,
    ...(security.name === undefined ? {} : { name: security.name }),
    ...(security.description === undefined ? {} : { description: security.description }),
  };
}

/** The url a document's operations are called under: its one server,
 * the variables at their defaults, resolved against the document's
 * url; the document's own origin when it names no server anywhere. */
function baseUrlOf(documentUrl: string, document: Json): string {
  const first = documentServerOf(document);
  if (isRecord(first) && typeof first['url'] === 'string') {
    const variables = isRecord(first['variables']) ? first['variables'] : undefined;
    const filled = first['url'].replace(/\{([^}]+)\}/g, (whole: string, variable: string) => {
      const declared = variables?.[variable];
      const fallback = isRecord(declared) ? declared['default'] : undefined;
      return typeof fallback === 'string' ? fallback : whole;
    });
    const resolved = URL.parse(filled, documentUrl);
    if (resolved !== null) return resolved.href.replace(/\/$/, '');
  }
  return originOf(documentUrl) ?? '';
}

export interface OpenApiLane {
  module: string;
  url: string;
  document: Json;
  secured: boolean;
  /** The words the account is asked with, pinned at the compile. */
  onboarding?: Onboarding | undefined;
}

export interface McpLane {
  module: string;
  /** The server as the grant names it: its url, or the command that
   * runs it. */
  server: string;
  tools: { name: string }[];
  readOnlyTools?: string[];
  /** The schema hash of the listing the package carries, which a local
   * server's own listing is held to at its start; a remote server's
   * lane carries none. */
  listingHash?: string | undefined;
}

/** Whether an mcp grant names a local server: anything that is not a
 * remote server's url is the command that runs one. */
export function isLocalMcpServer(server: string): boolean {
  return !MCP_URL_PATTERN.test(server);
}

/** A server as words and headers may name it: a url as it is, a
 * command by its program and arguments alone, so the values its
 * environment words carry are written nowhere else. */
function shownServer(server: string): string {
  if (!isLocalMcpServer(server)) return server;
  try {
    return commandLabelOf(parseMcpCommand(server));
  } catch {
    return 'a local server';
  }
}

/** The module an mcp listing is filed under in its package
 * (`mcp/<module>.listing.json`): the compiler's name for the grant. */
function listingModuleOf(file: string): string | undefined {
  const match = /(?:^|\/)([^/]+)\.listing\.json$/.exec(file);
  return match?.[1];
}

function parseDocument(text: string, where: string): Json {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = parseYaml(text);
  }
  if (!isRecord(parsed)) throw new Error(`the openapi document ${where} is not an object`);
  return parsed;
}

/** A document's path inside its package folder: the manifest names it
 * with the folder (`openapi/<name>`), the reader keys the folder's
 * files by the name alone. */
function insideFolder(file: string, folder: string): string {
  return file.startsWith(`${folder}/`) ? file.slice(folder.length + 1) : file;
}

/** Refuses a package whose grants of one lane name one module twice:
 * the module of the second would be written over the first's. */
function refuseSharedModules(
  agent: string,
  lane: 'openapi' | 'mcp',
  lanes: readonly { module: string; url: string }[],
): void {
  const byModule = new Map<string, string>();
  for (const { module, url } of lanes) {
    const other = byModule.get(module);
    if (other !== undefined) {
      throw new Error(
        `${agent}: the ${lane} grants ${other} and ${url} both name the module ${lane}/${module}.js: one package cannot grant both`,
      );
    }
    byModule.set(module, url);
  }
}

/** The granted lanes and the documents pinned by the package. */
export function lanesOf(pkg: ReadPackage): { openapi: OpenApiLane[]; mcp: McpLane[] } {
  const openapi: OpenApiLane[] = [];
  const openapiEntries = Object.entries(pkg.manifest.openapi).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [url, entry] of openapiEntries) {
    const bytes = pkg.openapi[insideFolder(entry.file, 'openapi')];
    if (bytes === undefined) {
      throw new Error(
        `${pkg.manifest.name}: the openapi document ${entry.file} for ${url} is not in the package`,
      );
    }
    const document = parseDocument(bytes.toString('utf8'), `at ${url}`);
    const paths = document['paths'];
    const secured = isRecord(paths)
      ? walkOperations(document, paths).some(
          (walked) => operationSecurity(document, walked.operation) !== undefined,
        )
      : false;
    openapi.push({
      module: openApiModuleName(url, document),
      url,
      document,
      secured,
      ...(entry.onboarding === undefined ? {} : { onboarding: entry.onboarding }),
    });
  }
  const mcp: McpLane[] = [];
  const mcpEntries = Object.entries(pkg.manifest.mcp).sort(([a], [b]) => a.localeCompare(b));
  for (const [server, entry] of mcpEntries) {
    const bytes = pkg.mcp[insideFolder(entry.file, 'mcp')];
    if (bytes === undefined) {
      throw new Error(
        `${pkg.manifest.name}: the mcp listing ${entry.file} for ${shownServer(server)} is not in the package`,
      );
    }
    const listing: unknown = JSON.parse(bytes.toString('utf8'));
    const tools = isRecord(listing) ? listOf(listing['tools']) : [];
    const pinned = tools.map((tool) => keptMcpToolOf(tool, `the listing ${entry.file}`));
    const named = pinned.map(({ name }) => ({ name }));
    const readOnlyTools = pinned
      .filter((tool) => tool.annotations?.readOnlyHint === true)
      .map((tool) => tool.name);
    if (!isLocalMcpServer(server)) {
      mcp.push({ module: mcpModuleName(server), server, tools: named, readOnlyTools });
      continue;
    }
    // A local server's module is the compiler's name for its command,
    // read off the file its listing is filed under.
    const module = listingModuleOf(entry.file);
    if (module === undefined) {
      throw new Error(
        `${pkg.manifest.name}: the mcp listing ${entry.file} for ${shownServer(server)} is not filed as mcp/<module>.listing.json`,
      );
    }
    mcp.push({
      module,
      server,
      tools: named,
      readOnlyTools,
      listingHash: mcpSchemaHashOf(pinned),
    });
  }
  refuseSharedModules(pkg.manifest.name, 'openapi', openapi);
  refuseSharedModules(
    pkg.manifest.name,
    'mcp',
    mcp.map((lane) => ({ module: lane.module, url: shownServer(lane.server) })),
  );
  return { openapi, mcp };
}

/** Keep the generated name with its route. An empty operationId uses
 * the method and path, just as in the compiler's client module. */
function clientOperations(document: Json, paths: Json) {
  const taken = new Set<string>();
  return walkOperations(document, paths).map((entry) => {
    const operationId = entry.operation['operationId'];
    const base = operationIdentifier(
      typeof operationId === 'string' && operationId !== '' ? operationId : undefined,
      entry.method,
      entry.path,
    );
    let fn = base;
    if (taken.has(fn)) {
      fn = `${base}${upperFirst(entry.method)}`;
      let suffix = 2;
      while (taken.has(fn)) {
        fn = `${base}${upperFirst(entry.method)}${String(suffix)}`;
        suffix += 1;
      }
    }
    taken.add(fn);
    return { entry, fn };
  });
}

export function openApiFunctionNames(document: Json): string[] {
  const paths = document['paths'];
  return isRecord(paths) ? clientOperations(document, paths).map(({ fn }) => fn) : [];
}

/** The auth agent as a lane module reaches it. */
interface LaneAuth {
  /** The file of the auth agent's stub under `agents/`, named for
   * the agent the deployer's seam names. */
  stub: string;
  /** What the auth agent's contract declares, each function's parameter
   * names in order: the stub beside the module is written from the
   * same list. Absent where the contract is not known, and the stub
   * then takes the record as it is. */
  declared?: WireFunctions | undefined;
  /** Whether the auth agent the plane serves takes the word that an account
   * was accepted, which the module then hands in with the rest. */
  accepts?: boolean | undefined;
}

/** The openapi module of one grant: the grant's constants and one
 * function per operation over the runtime's call-through, secured
 * operations through the runtime's secret ladder with the auth agent's
 * functions handed in by name and shaped by the runtime into the
 * members the ladder takes. */
export function openApiModuleSource(lane: OpenApiLane, authAgent: LaneAuth): string {
  const { document, url, module, onboarding } = lane;
  const paths = document['paths'];
  if (!isRecord(paths)) throw new Error(`the openapi document at ${url} declares no paths`);
  const walked = clientOperations(document, paths);
  if (walked.length === 0) throw new Error(`the openapi document at ${url} declares no operations`);
  const baseUrl = baseUrlOf(url, document);
  const operations = walked.map(({ entry, fn }) => {
    const security = operationSecurity(document, entry.operation);
    const binding: Record<string, unknown> = {
      module,
      operation: fn,
      baseUrl,
      method: entry.method,
      path: entry.path,
      parameters: collectParameters(document, entry),
      ...requestMedia(document, entry.operation),
      ...responseMedia(document, entry),
    };
    if (security !== undefined) binding['security'] = wireSecurity(security);
    return { fn, binding: prepareOpenApiBinding(binding), security };
  });
  const moduleSecurity = operations.find((entry) => entry.security !== undefined)?.security;
  const oauth2 = moduleSecurity?.oauth2;
  const scopes = [...new Set(operations.flatMap((entry) => entry.security?.scopes ?? []))].sort(
    (a, b) => a.localeCompare(b),
  );
  const authNames = [
    ...(authAgent.accepts === true ? ['accepted'] : []),
    ...(oauth2 === undefined ? ['login'] : ['authorize', 'login', 'pin', 'saveState', 'state']),
  ];
  // The operations' names are the document's: what the module imports
  // and holds for itself goes under names none of them takes.
  const local = localsOf([...operations.map((entry) => entry.fn), 'args', 'account']);
  const callThrough = local('callThroughOpenApi');
  const securedCall = local('securedOpenApiCall');
  const secured = local('SECURED');
  const auth = local('AUTH');
  const lines = [`// Generated by the platform from ${url}. Do not edit.`];
  if (moduleSecurity === undefined) {
    lines.push(
      `import { ${imported('callThroughOpenApi', callThrough)}, ${imported('securedOpenApiCall', securedCall)} } from '@cernanto/runtime-lib/openapi';`,
    );
  } else {
    const authOf = local('openApiAuthAgentOf');
    const members = authNames.map((name) => ({ name, own: local(name) }));
    lines.push(
      `import { ${imported('callThroughOpenApi', callThrough)}, ${imported('openApiAuthAgentOf', authOf)}, ${imported('securedOpenApiCall', securedCall)} } from '@cernanto/runtime-lib/openapi';`,
      `import { ${members.map((entry) => imported(entry.name, entry.own)).join(', ')} } from '../agents/${authAgent.stub}.js';`,
      '',
      `const ${secured} = ${JSON.stringify({
        module,
        provider: URL.parse(baseUrl)?.host ?? '',
        ...(onboarding === undefined ? {} : { onboarding }),
        ...(oauth2 === undefined ? {} : { oauth2: { ...oauth2, scopes } }),
      })};`,
      `const ${auth} = ${authOf}({ ${members.map((entry) => authMember(entry.name, entry.own, authAgent.declared)).join(', ')} });`,
    );
  }
  lines.push('');
  for (const entry of operations) {
    const literal = local('operation');
    lines.push(`const ${literal} = ${JSON.stringify(entry.binding)};`);
    const fn = assertName(entry.fn, `an operation of ${url}`);
    lines.push(
      ...(entry.security === undefined
        ? exportedFunction(fn, local, 'args', [`  return await ${callThrough}(${literal}, args);`])
        : exportedFunction(fn, local, 'args, account', [
            `  return await ${securedCall}(${secured}, ${auth}, ${literal}, args, account);`,
          ])),
      '',
    );
  }
  return lines.join('\n');
}

/** An object literal's member: the name itself, or the name with the
 * local that holds it. */
function member(name: string, local: string): string {
  return name === local ? name : `${name}: ${local}`;
}

/** One member of the auth agent by name, which the runtime's shaping calls
 * with one record keyed by the contract's parameter names: the function
 * of the auth agent's stub, handed each of its parameters the
 * record's field of its name, in the order the contract declares them.
 * So the one call by position is written from the list the stub beside
 * it is written from. A function of one parameter, and one whose
 * contract is not known, is handed what it is given as it is, as its
 * stub sends it. */
function authMember(name: string, local: string, declared: WireFunctions | undefined): string {
  const known = declared?.[name];
  const rest = known?.rest === true;
  if (known === undefined || (known.parameters.length <= 1 && !rest)) return member(name, local);
  return `${name}: (a) => ${local}(${pickedFrom('a', known.parameters, rest)})`;
}

/** The tools of an mcp grant as the module exports them, in name
 * order: each under its function's name, refused in words before a
 * module is written when two read as one function or one reads as no
 * function. */
export function mcpToolsOf(lane: McpLane): { name: string; fn: string }[] {
  const shown = shownServer(lane.server);
  const tools = [...lane.tools]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((tool) => ({ name: tool.name, fn: toolFunctionName(tool.name) }));
  // Two tools that read as one function would be one name declared
  // twice: the module is refused in words before it is written.
  const byFunction = new Map<string, string>();
  for (const tool of tools) {
    assertName(tool.fn, `the tool ${JSON.stringify(tool.name)} of ${shown}`);
    const other = byFunction.get(tool.fn);
    if (other !== undefined) {
      throw new Error(
        `the tools ${JSON.stringify(other)} and ${JSON.stringify(tool.name)} of ${shown} both read as the function ${tool.fn}`,
      );
    }
    byFunction.set(tool.fn, tool.name);
  }
  return tools;
}

/** The mcp module of one grant: the grant's constants and a function
 * per tool over the runtime's ladder; a remote server's has the auth agent's
 * functions handed in by name through the auth agent's stub and
 * shaped by the runtime into the members the ladder takes, a local
 * server's needs none. */
export function mcpModuleSource(lane: McpLane, authAgent: LaneAuth): string {
  if (isLocalMcpServer(lane.server)) return localMcpModuleSource(lane);
  const parsed = URL.parse(lane.server);
  const tools = mcpToolsOf(lane);
  // The tools' names are the server's: what the module imports and
  // holds for itself goes under names none of them takes.
  const local = localsOf([...tools.map((tool) => tool.fn), 'args', 'account']);
  const callThrough = local('mcpCallThrough');
  const authOf = local('mcpAuthAgentOf');
  const members = [
    ...(authAgent.accepts === true ? ['accepted'] : []),
    'authorize',
    'login',
    'pin',
    'read',
    'store',
  ].map((name) => ({ name, own: local(name) }));
  const laneConstant = local('LANE');
  const auth = local('AUTH');
  const lines = [
    `// Generated by the platform from ${lane.server}. Do not edit.`,
    `import { ${imported('mcpCallThrough', callThrough)}, ${imported('mcpAuthAgentOf', authOf)} } from '@cernanto/runtime-lib/mcp';`,
    `import { ${members.map((entry) => imported(entry.name, entry.own)).join(', ')} } from '../agents/${authAgent.stub}.js';`,
    '',
    `const ${laneConstant} = ${JSON.stringify({ server: lane.server, module: lane.module, host: parsed?.host ?? '', readOnlyTools: lane.readOnlyTools && Object.fromEntries(lane.readOnlyTools.map((tool) => [tool, true])) })};`,
    `const ${auth} = ${authOf}({ ${members.map((entry) => authMember(entry.name, entry.own, authAgent.declared)).join(', ')} });`,
    '',
  ];
  for (const tool of tools) {
    lines.push(
      ...exportedFunction(tool.fn, local, 'args, account', [
        `  return await ${callThrough}(${laneConstant}, ${auth}, ${JSON.stringify(tool.name)}, args, account);`,
      ]),
      '',
    );
  }
  return lines.join('\n');
}

/** The mcp module of a local server's grant: its command, its module's
 * name and the schema hash of the listing the package carries, and a
 * function per tool over the runtime's local road, which keeps the
 * server as a child of the agent's own process with the environment
 * its command carries. */
function localMcpModuleSource(lane: McpLane): string {
  const tools = mcpToolsOf(lane);
  const local = localsOf([...tools.map((tool) => tool.fn), 'args']);
  const callThrough = local('localMcpCallThrough');
  const laneConstant = local('LANE');
  const lines = [
    `// Generated by the platform from the local MCP server ${shownServer(lane.server)}. Do not edit.`,
    `import { ${imported('localMcpCallThrough', callThrough)} } from '@cernanto/runtime-lib/mcp';`,
    '',
    `const ${laneConstant} = ${JSON.stringify({
      command: prepareMcpCommand(lane.server),
      module: lane.module,
      readOnlyTools:
        lane.readOnlyTools && Object.fromEntries(lane.readOnlyTools.map((tool) => [tool, true])),
      ...(lane.listingHash === undefined ? {} : { listingHash: lane.listingHash }),
    })};`,
    '',
  ];
  for (const tool of tools) {
    lines.push(
      ...exportedFunction(tool.fn, local, 'args', [
        `  return await ${callThrough}(${laneConstant}, ${JSON.stringify(tool.name)}, args);`,
      ]),
      '',
    );
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// The server module of an implemented document.

/** An implemented document a package carries: the module the server
 * lane generates for it binds the document to the agent's own
 * operations and serves it on the agent's listener. */
interface OpenApiServerLane {
  module: string;
  target: string;
  document: Json;
}

/** The module name of an implemented document: the base name of the
 * target's file without its extension, or a url's host, cleaned to a
 * module name; `api` when nothing remains. */
export function openApiServerModuleName(target: string): string {
  const rest = target.startsWith('openapi:') ? target.slice('openapi:'.length) : target;
  const parsed = /^[a-z]+:\/\//i.test(rest) ? URL.parse(rest) : undefined;
  const [firstLabel = ''] = parsed?.hostname === undefined ? [] : parsed.hostname.split('.');
  const base =
    parsed?.hostname !== undefined
      ? firstLabel
      : (rest.split('/').pop() ?? '').replace(/\.[^.]*$/, '');
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned === '' ? 'api' : cleaned;
}

/** The implemented documents a package carries, with their documents
 * read off it (`files/<name>`, as the manifest's implements entries name
 * them). */
export function openApiServerLanesOf(pkg: ReadPackage): OpenApiServerLane[] {
  const lanes: OpenApiServerLane[] = [];
  for (const entry of pkg.manifest.implements) {
    if (!('file' in entry) || typeof entry.file !== 'string') continue;
    const bytes = pkg.files[insideFolder(entry.file, 'files')];
    if (bytes === undefined) {
      throw new Error(
        `${pkg.manifest.name}: the implemented document ${entry.file} is not in the package`,
      );
    }
    const document = parseDocument(bytes.toString('utf8'), `${entry.id} of ${pkg.manifest.name}`);
    lanes.push({ module: openApiServerModuleName(entry.id), target: entry.id, document });
  }
  return lanes;
}

/** The function an agent exports for an operation it implements: the
 * operation's identifier, which is not always its operationId as the
 * document writes it (`get-order`, `get_order` and `GetOrder` are all
 * `getOrder`), with `op` before it, its first letter upper-cased, where
 * the identifier is a word no function is declared under (`delete` is
 * `opDelete`). */
export function servedFunctionName(operationId: string, method: string, path: string): string {
  const identifier = operationIdentifier(operationId, method, path);
  return RESERVED.has(identifier) ? `op${upperFirst(identifier)}` : identifier;
}

/** Each operation an implemented document serves, by its id as the
 * document writes it, with the function the agent exports for it, in
 * document order. An operation with no id is none: a served operation
 * is addressed by its id. */
export function servedFunctions(document: Json): [operationId: string, name: string][] {
  const paths = document['paths'];
  if (!isRecord(paths)) return [];
  return walkOperations(document, paths).flatMap((entry) => {
    const operationId = entry.operation['operationId'];
    return typeof operationId === 'string'
      ? [
          [operationId, servedFunctionName(operationId, entry.method, entry.path)] as [
            string,
            string,
          ],
        ]
      : [];
  });
}

function securityOf(definition: Json, op: Json): Json[] {
  const security = Array.isArray(op['security'])
    ? op['security']
    : Array.isArray(definition['security'])
      ? definition['security']
      : [];
  return security.filter(isRecord);
}

function schemeOf(definition: Json, schemeName: string): Json | undefined {
  const components = isRecord(definition['components']) ? definition['components'] : {};
  const schemes = isRecord(components['securitySchemes']) ? components['securitySchemes'] : {};
  return deref(definition, schemes[schemeName]);
}

function isBearerLike(scheme: Json): boolean {
  const type = scheme['type'];
  return (
    (type === 'http' && String(scheme['scheme']).toLowerCase() === 'bearer') ||
    type === 'oauth2' ||
    type === 'openIdConnect'
  );
}

// Share the same path parameters, local references and overrides as
// the generated client. Only credential locations belong in the layout.
function inputOf(definition: Json, entry: WalkedOperation) {
  const op = entry.operation;
  const parameters = collectParameters(definition, entry);
  const names = (place: string) => parameters.filter((p) => p.in === place).map((p) => p.name);
  const pathNames = names('path');
  const headerNames = names('header');
  const queryNames = names('query');
  const named = new Set<string>();
  for (const requirement of securityOf(definition, op)) {
    for (const key of Object.keys(requirement)) {
      const scheme = schemeOf(definition, key);
      if (!scheme) continue;
      if (isBearerLike(scheme)) {
        if (!headerNames.includes('authorization')) headerNames.push('authorization');
        named.add('header.authorization');
      } else if (scheme['type'] === 'apiKey' && typeof scheme['name'] === 'string') {
        const place = scheme['in'];
        if (place !== 'query' && place !== 'header') continue;
        const list = place === 'query' ? queryNames : headerNames;
        if (!list.includes(scheme['name'])) list.push(scheme['name']);
        named.add(place + '.' + scheme['name']);
      }
    }
  }
  return {
    pathNames,
    queryNames,
    headerNames,
    credentials: [...named],
    body: op['requestBody'] !== undefined,
    openQuery: op['x-cernanto-open-query'] === true,
  };
}

function pathTemplate(path: string): string {
  const pattern = path
    .split(/(\{[^}]+\})/)
    .map((part) =>
      /^\{([^}]+)\}$/.test(part) ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('');
  return `^${pattern}$`;
}

// A served operation has one binding for the version. Its method and
// path still select a request at run time. Its input and output rules,
// function name and credential locations never change under a request.
export function prepareDocument(
  document: Json,
  exports?: readonly string[],
): {
  document: Json;
  operations: Map<string, ServedOperation>;
  routes: { pattern: string; method: string }[];
} {
  const operations = new Map<string, ServedOperation>();
  const routes: { pattern: string; method: string }[] = [];
  const paths = document['paths'];
  const available = exports && new Set(exports);
  for (const item of walkOperations(document, isRecord(paths) ? paths : {}, true)) {
    const { operation, method, path } = item;
    routes.push({ pattern: pathTemplate(path), method: method.toUpperCase() });
    const id = operation['operationId'];
    if (typeof id !== 'string' || operations.has(id)) continue;
    const name = available?.has(id) ? id : servedFunctionName(id, method, path);
    if (available && !available.has(name))
      throw new Error('no exported function for operation ' + id);
    const body = deref(document, operation['requestBody'])?.['content'];
    const types = isRecord(body) ? Object.keys(body) : [];
    const replies = operation['responses'];
    const responses: ServedOperation['responses'] = {};
    for (const [status, reply] of Object.entries(isRecord(replies) ? replies : {})) {
      if (!/^\d{3}$/.test(status)) continue;
      const content = deref(document, reply)?.['content'];
      const names = isRecord(content) ? Object.keys(content) : [];
      const bytes = names.filter((name) => {
        const schema = deref(
          document,
          deref(document, isRecord(content) ? content[name] : undefined)?.['schema'],
        );
        return schema?.['type'] === 'string' && schema['format'] === 'binary';
      });
      const octets = names.includes('application/octet-stream');
      responses[Number(status)] = {
        empty: names.length === 0,
        json: names.includes('application/json'),
        text: names.find((name) => name.startsWith('text/')),
        bytes: octets ? 'application/octet-stream' : bytes[0],
        direct: octets || (bytes.length > 0 && names.length === bytes.length),
        stream: names.includes('text/event-stream'),
      };
    }
    const success =
      Object.keys(responses)
        .map(Number)
        .find((status) => status >= 200 && status < 300) ?? 200;
    operations.set(id, {
      name,
      ...inputOf(document, item),
      request: types,
      raw: types.some((type) => type !== 'application/json'),
      responses,
      success,
    });
  }
  return { document, operations, routes };
}

export function openApiServerModuleSource(
  lane: OpenApiServerLane,
  functions: readonly string[],
): string {
  const { operations, routes } = prepareDocument(lane.document, functions);
  return [
    `// Generated from ${lane.target}. Do not edit.`,
    "import * as functions from '../index.js';",
    `export const document = JSON.parse(${JSON.stringify(JSON.stringify(lane.document))});`,
    'export const served = {',
    '  document, functions,',
    `  operations: new Map(${JSON.stringify([...operations])}),`,
    `  routes: ${JSON.stringify(routes)},`,
    '};',
    '',
  ].join('\n');
}
