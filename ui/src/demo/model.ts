// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type {
  CallSummary,
  CompileProgressResponse,
  HistoryEntry,
  Notebook,
  TraceRecord,
  WorkspaceFile,
  ShipEntryWire,
} from '../gateway/types.gen.js';
import { sha256Hex } from '../shared/sha256.js';

export type Fields = Record<string, unknown>;
export const fields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : {};
export function textOf(x: unknown) {
  return typeof x === 'string' ? x : '';
}
export function words(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
export const iso = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
export class Refusal extends Error {
  readonly status: number;
  readonly consumers?: string[];
  constructor(message: string, status = 400, consumers?: string[]) {
    super(message);
    this.status = status;
    if (consumers) this.consumers = consumers;
  }
}
export function unsupported(feature: string): never {
  throw new Refusal(
    'Demo mode does not support ' +
      feature +
      '. Try one of the supplied examples or run Cernanto locally.',
  );
}
export function checkName(name: string): string {
  if (
    !/^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)*$/.test(name) ||
    name.length > 255 ||
    name === 'constructor'
  )
    throw new Refusal('Invalid name: ' + name);
  return name;
}
export function bytes(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
}
export function base64(data: Uint8Array): string {
  let s = '';
  for (let i = 0; i < data.length; i += 16384)
    s += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(s);
}
export const encode = (s: string) => new TextEncoder().encode(s);
export const decode = (b: Uint8Array) => new TextDecoder().decode(b);
export const digest = (s: string) => sha256Hex(encode(s));
export const serial = (value: unknown) =>
  JSON.stringify(value, (_, v: unknown) => (v instanceof Uint8Array ? base64(v) : v));
export const wire = (x: unknown): unknown =>
  x === undefined ? undefined : (JSON.parse(serial(x)) as unknown);
export const appBase = new URL(
  import.meta.env.BASE_URL,
  typeof location === 'undefined' ? 'http://localhost' : location.origin,
).href;
export async function asset(url: string): Promise<Response> {
  const path = new URL(url, appBase);
  if (!path.href.startsWith(appBase) || !/^([a-z0-9-]+\/)*[a-z0-9-]+\.(bin|json)$/.test(url))
    throw new Refusal('Invalid demo resource');
  const data = await fetch(path, { credentials: 'omit', redirect: 'error' });
  if (!data.ok) throw new Refusal('The demo could not load ' + url + '. Reload this tab.', 503);
  return data;
}
export interface Package {
  id: string;
  contract?: string;
  digest: string;
  type: NonNullable<ShipEntryWire['type']>;
  description?: string;
  functions: string[];
  uses: string[];
  implements: NonNullable<ShipEntryWire['implements']>;
  contractHash?: string;
  sourceHash?: string;
  verified?: { at: string };
  sig: Record<string, string[]>;
  program?: string;
  loop: boolean;
  platform: boolean;
  version: string;
  size: number;
}
export interface Catalog {
  lessons: Record<string, string>;
  icons: Record<string, string>;
  templates: Record<string, string>;
  packages: Record<string, Package>;
  branches: Record<string, string[]>;
  core: string[];
  routes: [string, string, string][];
  samples: Record<string, string>;
  defaults: Record<string, string>;
}
export interface Books {
  docs: Notebook[];
  files: WorkspaceFile[];
}
export interface Variant {
  origin: string;
  id: string;
  source: string;
  digest: string;
  code: string;
  contract: string;
  tests: Record<string, string>;
  kind: 'task' | 'service' | 'worker';
  price?: number;
  step?: number;
  triage?: boolean;
  interval?: number;
}
export interface Deployment {
  origin: string;
  life: string;
  port: number;
  version: number;
  restarts: number;
  incarnation: number;
  digest: string;
  at: string;
  registry: boolean;
  traces: 'on' | 'off' | 'debug';
}
export interface Space {
  branch?: string;
  follow?: boolean;
  agents: Record<string, Deployment>;
  history: HistoryEntry[];
  docs: Record<string, Notebook | null>;
  files: Record<string, string | null>;
  config: Record<string, Fields>;
}
export type Observation = { kind: string; value: number | string };
export interface Run {
  call: CallSummary;
  incarnation: number;
  origin: string;
  digest: string;
  args: unknown[];
  input?: unknown;
  result?: unknown;
  error?: string;
  records: TraceRecord[];
  children: string[];
  observations: Observation[];
  trace: boolean;
  debug: boolean;
  kind: 'service' | 'task' | 'worker' | 'job' | 'module' | 'interface';
  start: number;
}
export interface CompileJob {
  variants: Variant[];
  namespace: string;
  deploy: boolean;
  started: number;
  phase: number;
  versions: Record<string, number>;
}
export interface Workspace {
  seq: number;
  port: number;
  epoch: number;
  workspaceVersion: number;
  since: string;
  spaces: Record<string, Space>;
  calls: Record<string, Run>;
  variants: Record<string, Variant>;
  compiles: Record<string, CompileProgressResponse>;
  jobs: Record<string, CompileJob>;
}
export function empty(): Space {
  return { agents: {}, history: [], docs: {}, files: {}, config: {} };
}
export function spaceOf(w: Workspace, name: string): Space {
  const s = Object.hasOwn(w.spaces, name) ? w.spaces[name] : undefined;
  if (!s) throw new Refusal('Unknown namespace ' + name, 404);
  return s;
}
export function identified(w: Workspace, cat: Catalog, entry: Deployment): Package {
  const p = cat.packages[entry.origin];
  if (!p) throw new Refusal('Missing demo package ' + entry.origin, 500);
  const variant = w.variants[entry.digest];
  return variant
    ? {
        ...p,
        id: variant.id,
        contract: variant.contract,
        contractHash: digest(variant.contract),
        digest: variant.digest,
        type: variant.kind,
        sourceHash: digest(variant.source),
        loop: p.loop,
      }
    : p;
}
export function install(
  w: Workspace,
  cat: Catalog,
  ns: string,
  id: string,
  source = id,
  registry = true,
  variant?: Variant,
): Deployment {
  const s = spaceOf(w, ns),
    pkg = cat.packages[source];
  if (!pkg) unsupported('installing ' + source);
  const old = s.agents[id];
  const port = ++w.port;
  const prior = s.history.find((row) => row.agentId === id);
  if (prior) prior.status = 'draining';
  const version = (prior?.version ?? 0) + 1;
  const d = {
    origin: source,
    life: old?.life ?? String(port),
    version,
    port,
    incarnation: 0,
    restarts: 0,
    digest: variant?.digest ?? pkg.digest,
    registry,
    at: iso(),
    traces: old?.traces ?? (pkg.platform ? 'off' : 'on'),
  };
  s.agents[id] = d;
  if (variant) w.variants[d.digest] = variant;
  s.history.unshift({
    namespace: ns,
    agentId: id,
    version,
    digest: d.digest,
    status: 'active',
    at: d.at,
  });
  return d;
}
export function initial(cat: Catalog): Workspace {
  const state: Workspace = {
    seq: 0,
    port: 20000,
    epoch: 0,
    workspaceVersion: 1,
    since: iso(),
    spaces: { default: empty(), cernanto: empty() },
    calls: {},
    variants: {},
    compiles: {},
    jobs: {},
  };
  for (const pkg of Object.values(cat.packages))
    if (pkg.platform) install(state, cat, 'cernanto', pkg.id, pkg.id, false);
  return state;
}
export function packageById(cat: Catalog, id: string): Package {
  const p = Object.hasOwn(cat.packages, id) ? cat.packages[id] : undefined;
  if (!p) throw new Refusal('Missing package ' + id, 404);
  return p;
}
const declarations = new Map<string, Promise<void>>();
export async function loadContracts(cat: Catalog, agents: Deployment[]) {
  const missing = new Set<string>();
  for (const agent of agents) {
    const pkg = packageById(cat, agent.origin);
    if (pkg.contract === undefined) missing.add(pkg.platform ? 'platform' : 'projects');
  }
  await Promise.all(
    [...missing].map(async (group) => {
      let data = declarations.get(group);
      if (!data) {
        data = asset('contracts-' + group + '.json').then(async (response) => {
          const contracts = (await response.json()) as Record<string, string>;
          for (const [id, contract] of Object.entries(contracts))
            packageById(cat, id).contract = contract;
        });
        declarations.set(group, data);
        void data.catch(() => declarations.delete(group));
      }
      await data;
    }),
  );
}
export function programOf(p: Package): string {
  if (!/^sha256:[0-9a-f]{64}$/.test(p.digest)) throw new Error('Invalid package digest');
  return 'packages/' + p.digest.slice(7);
}
const membersByDigest = new Map<string, Promise<Record<string, Uint8Array<ArrayBuffer>>>>();
export async function archive(p: Package) {
  return new Uint8Array(await (await asset(programOf(p) + '.bin')).arrayBuffer());
}
async function extract(p: Package) {
  const found: Record<string, Uint8Array<ArrayBuffer>> = {};
  if (p.platform) {
    const fs = (await (await asset(programOf(p) + '.json')).json()) as Record<string, string>;
    for (const [name, b] of Object.entries(fs)) found[name] = bytes(b);
  } else {
    const raw = await archive(p);
    // Only release archives pass here. Never unpack an upload in the browser.
    for (let i = 0; i + 512 <= raw.length;) {
      const part = (at: number, len: number) =>
        decode(raw.subarray(i + at, i + at + len)).split('\0')[0] ?? '';
      const name = [part(345, 155), part(0, 100)].filter(Boolean).join('/');
      if (!name) break;
      const n = parseInt(part(124, 12), 8);
      if (!Number.isSafeInteger(n) || n < 0 || i + 512 + n > raw.length)
        throw new Error('Invalid sample archive');
      found[name] = raw.slice(i + 512, i + 512 + n);
      i += 512 + Math.ceil(n / 512) * 512;
    }
  }
  return found;
}
export function members(p: Package) {
  let files = membersByDigest.get(p.digest);
  if (!files) {
    files = extract(p);
    membersByDigest.set(p.digest, files);
    void files.catch(() => membersByDigest.delete(p.digest));
  }
  return files;
}
export async function packageFile(p: Package, name: string, variant?: Variant) {
  const fs = await members(p);
  if (variant) {
    if (name === 'agent.cern.md') return encode(variant.source);
    if (name === 'contract.d.ts') return encode(variant.contract);
    if (name === 'code/index.ts') return encode(variant.code);
    if (name.startsWith('tests/') && Object.hasOwn(variant.tests, name))
      return encode(variant.tests[name] ?? '');
    if (name === 'cernanto.json') {
      const old = fields(JSON.parse(decode(fs[name] ?? new Uint8Array())));
      const record = { ...fields(old.record) };
      for (const key of Object.keys(record))
        if (key.startsWith('tests/')) Reflect.deleteProperty(record, key);
      for (const [key, txt] of Object.entries({
        'agent.cern.md': variant.source,
        'contract.d.ts': variant.contract,
        'code/index.ts': variant.code,
        ...variant.tests,
      }))
        record[key] = { size: encode(txt).length, sha256: digest(txt) };
      return encode(
        JSON.stringify({
          ...old,
          name: variant.id,
          sourceHash: digest(variant.source),
          contentDigest: variant.digest,
          contractHash: digest(variant.contract),
          record,
          provenance: undefined,
          type: variant.kind,
          target: { runtime: 'node', language: 'typescript' },
        }),
      );
    }
  }
  const content = Object.hasOwn(fs, name) ? fs[name] : undefined;
  if (!content) throw new Refusal('Missing package file ' + name, 404);
  return content;
}
export function argumentsOf(pkg: Package, fn: string, input: unknown): unknown[] {
  const names = pkg.sig[fn] ?? [];
  return names.length > 1 ? names.map((k) => fields(input)[k]) : names.length === 0 ? [] : [input];
}
export function inputOf(pkg: Package, fn: string, args: unknown[]): unknown {
  const names = pkg.sig[fn] ?? [];
  return names.length <= 1 ? args[0] : Object.fromEntries(names.map((n, i) => [n, args[i]]));
}
