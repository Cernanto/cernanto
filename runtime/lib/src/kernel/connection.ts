// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The process's store: one implementor per process, opened lazily
// by the facts the process was handed (the implementor's name and the
// plane's root), let go for a pause and taken back after it, closed at
// the end. Every name the runtime spells beside the records' keys (a
// call's handle, a process's own inbox) is minted here, so the naming
// lives in one place.

import { freshUUID } from './entropy.js';
import { fileURLToPath } from 'node:url';

import { CernantoError, isRoadAnswer, kindCarried, retriesAttempt } from '../language/errors.js';
import { declaredAnswerOf } from '../language/declared-answer.js';
import { serviceNameOf } from '../language/naming.js';
import { processFacts } from './facts.js';
import { subjectToken } from './subjects.js';
import {
  KERNEL_RECORD_PREFIXES,
  PLANE_FORMAT,
  PLANE_FORMAT_KEY,
  incompatiblePlane,
} from './store.js';
import type { Store, StoreName } from './store.js';
import { openFilesStore } from './store/files/index.js';

export { subjectToken };

/** The id a call is known by outside its called agent: the called agent's service
 * and the call id, one string, with the version that ran the call
 * once one has. A call's records are filed under it. */
export function callHandle(service: string, callId: string, version?: string): string {
  return `${service}:${version ?? ''}:${callId}`;
}

/** The parts of a handle; undefined for a string that is none. The
 * shape `<service>:<version>:<callId>` (the version empty when
 * unknown) keeps a handle safe in a url path, a header and an id
 * pattern: a service name, a version and a call id never carry a
 * colon themselves. */
export function parseHandle(
  handle: string,
): { service: string; callId: string; version?: string } | undefined {
  const first = handle.indexOf(':');
  if (first <= 0) return undefined;
  const second = handle.indexOf(':', first + 1);
  if (second === -1 || second === handle.length - 1) return undefined;
  const version = handle.slice(first + 1, second);
  return {
    service: handle.slice(0, first),
    callId: handle.slice(second + 1),
    ...(version === '' ? {} : { version }),
  };
}

/** The inbox of this process: the name its answers and its words are
 * posted to. A copy the plane runs takes the inbox spelled from its
 * service, its version and its copy number, which its record
 * resolves to its call server wherever it runs; a process without a
 * copy (a tool, a proof) takes a random inbox for its life, because
 * nothing else names it uniquely, and a call that outlives such a
 * process is asked again from the next one. Read when first needed:
 * the facts are set after this module loads. */
let ownInboxValue: string | undefined;
export function ownInbox(): string {
  // A copy's own inbox follows its facts whenever they name it:
  // `cernanto-agent` asks the plane before a copy's facts are set (the tar it
  // boots from), under a random inbox of the process's, and the copy
  // then serves under its own; the random one is kept for a process
  // whose facts never name a copy.
  const { copy, versionPort, agentId } = processFacts();
  if (copy !== undefined && versionPort !== undefined && agentId !== undefined)
    return `${serviceNameOf(agentId)}/${String(versionPort)}/${String(copy)}`;
  ownInboxValue ??= `~${freshUUID().replaceAll('-', '')}`;
  return ownInboxValue;
}

/** Whether an inbox is a copy's own, kept across its process's lives,
 * rather than one a process took at random for its life. */
export function stableInbox(name: string): boolean {
  return !name.startsWith('~');
}

/** The store implementor the facts name, and the root the files
 * one works under; nothing when the process was handed no store.
 * The plane's place, a `file:` url, names the folder the plane's files
 * live under when `cernanto-agent` hands one: several host jobs on one
 * machine (a proof's tier) share one plane there while each keeps the
 * agents' folders under a root of its own. */
export function storeNamed():
  { name: StoreName; root: string | undefined; cloud?: CloudPlace | undefined } | undefined {
  const facts = processFacts();
  const url = facts.storeUrl;
  const rootOfUrl =
    url !== undefined && url.startsWith('file:') ? fileURLToPath(new URL(url)) : undefined;
  const root = rootOfUrl ?? facts.root;
  const cloud = cloudPlaceOf(url) ?? cloudPlaceOfFacts();
  const place = cloud === undefined ? {} : { cloud };
  if (facts.store !== undefined) return { name: facts.store, root, ...place };
  if (cloud !== undefined) return { name: 'dynamodb-s3', root, cloud };
  if (root !== undefined) return { name: 'files-sqlite', root };
  return undefined;
}

/** Where a cloud plane keeps its store: the region, the table and the
 * bucket, which the plane's place names as
 * `dynamodb://<region>/<table>?bucket=<bucket>`, or the facts do. */
interface CloudPlace {
  region: string;
  table: string;
  bucket: string;
}

export function cloudPlaceOf(url: string | undefined): CloudPlace | undefined {
  if (url === undefined || !url.startsWith('dynamodb:')) return undefined;
  const parsed = new URL(url);
  const region = parsed.hostname;
  const table = parsed.pathname.replace(/^\/+/, '');
  const bucket = parsed.searchParams.get('bucket') ?? '';
  if (region === '' || table === '' || bucket === '') {
    throw new CernantoError({
      kind: 'terminal',
      message: `the plane's place ${url} names no region, table or bucket: dynamodb://<region>/<table>?bucket=<bucket>`,
    });
  }
  return { region, table, bucket };
}

function cloudPlaceOfFacts(): CloudPlace | undefined {
  const plane = processFacts().plane;
  if (plane?.table === undefined || plane.bucket === undefined || plane.region === undefined)
    return undefined;
  return { region: plane.region, table: plane.table, bucket: plane.bucket };
}

/** Whether this process was handed a store: a process the plane
 * runs, or a proof that stands in for one. */
export function storeConfigured(): boolean {
  return storeNamed() !== undefined;
}

/** The store's own trouble, as an implementor reports it: the
 * database locked past its patience, a file the system could not
 * write, the network away or slow (a request that timed out, a
 * connection reset, a name not resolved) and a cloud store's transient
 * answers. Such a failure says nothing of
 * what was asked: the write may stand, and an ask again finds out. */
export function storeTrouble(error: unknown): boolean {
  let current = error;
  for (let depth = 0; current instanceof Error && depth < 4; depth += 1) {
    const code = (current as { code?: unknown }).code;
    if (code === 'ERR_SQLITE_ERROR') {
      // Node uses this code for every SQLite failure. The low byte of
      // the extended result identifies lock contention, I/O or protocol
      // failures. FULL, corruption and invalid SQL need intervention.
      const result = (current as { errcode?: number }).errcode;
      if (result !== undefined) {
        // Restrict extended IOERR to read, write, sync and lock failures.
        // IOERR_DATA and IOERR_CORRUPTFS are never transient.
        if ((result & 255) === 10) return [0, 1, 3, 4, 5, 8, 9, 14, 15].includes(result >>> 8);
        return [5, 6, 15].includes(result & 255);
      }
    }
    if (typeof code === 'string' && TROUBLE_CODES.has(code)) return true;
    if (current.name === 'TimeoutError' || current.name === 'AbortError') return true;
    if (TROUBLE_NAMES.has(current.name)) return true;
    if (
      /database is locked|SQLITE_BUSY|fetch failed|socket hang up|throttl|service unavailable|internal server error/i.test(
        current.message,
      )
    )
      return true;
    current = current.cause;
  }
  return false;
}

/** The names of a cloud store's passing troubles, as its SDK throws
 * them: a table or a bucket throttled, a transaction that met another,
 * the service's own moment of trouble. */
const TROUBLE_NAMES: ReadonlySet<string> = new Set([
  'ProvisionedThroughputExceededException',
  'ThrottlingException',
  'RequestLimitExceeded',
  'TransactionConflictException',
  'LimitExceededException',
  'InternalServerError',
  'ServiceUnavailable',
  'SlowDown',
]);

/** The codes of the store's and the network's passing troubles: the
 * files' store busy, a connection reset, refused or
 * timed out, a name not resolved, a socket the client gave up on. */
const TROUBLE_CODES: ReadonlySet<string> = new Set([
  'SQLITE_BUSY',
  'EAGAIN',
  'EBUSY',
  'ENOSPC',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ERR_SOCKET_CLOSED',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/** Only an individual operation can retry here. A declared answer or a
 * transport response stands. A tagged failure takes precedence over the
 * heuristics for untagged network and store errors. */
export function repeatsAttempt(error: unknown): boolean {
  if (isRoadAnswer(error) || declaredAnswerOf(error) !== undefined) return false;
  const kind = kindCarried(error);
  if (kind !== undefined) return kind === 'retryable' || kind === 'target-unavailable';
  return retriesAttempt(error) || storeTrouble(error);
}

let opening: Promise<Store> | undefined;
let opened: Store | undefined;
let closed = false;

/** Whether this process closed its store: once closed, it stays
 * closed. */
export function storeClosed(): boolean {
  return closed;
}

/** The process's store, opened on first use. */
export function planeStore(): Promise<Store> {
  if (closed) {
    return Promise.reject(new CernantoError({ kind: 'terminal', message: 'the store is closed' }));
  }
  // A suspended process (paused by whoever runs it) holds every reach
  // until it resumes: nothing of it fails, nothing of it leaves while
  // the store is let go.
  if (suspended !== undefined) return suspended.then(() => planeStore());
  return openOnce();
}

/** The store, opened on first use, the gate of a pause not asked. */
function openOnce(): Promise<Store> {
  opening ??= open()
    .then((handles) => {
      opened = handles;
      return handles;
    })
    .catch((error: unknown) => {
      // An opening that failed is nobody's store: the next ask
      // opens anew.
      opening = undefined;
      opened = undefined;
      throw error;
    });
  return opening;
}

/** Puts the store down without closing it for good: a road opened
 * for one piece of work (the materialize's reads of the store) whose
 * store has no business in what the same process does next. The
 * next ask opens anew. */
export async function putDownStore(): Promise<void> {
  const current = opening;
  opening = undefined;
  opened = undefined;
  if (current === undefined) return;
  const handles = await current.catch(() => undefined);
  if (handles === undefined) return;
  await handles.close().catch(() => undefined);
}

/** Opens the store for this process, once: boot calls it before the
 * agent's code loads, so a module-scope call finds it open; a process
 * outside the plane, a tool or a test, opens it at its first use
 * through `planeStore`. */
export function openStore(): Promise<Store> {
  return planeStore();
}

/** The shape of the plane a store holds, read at its opening: a plane
 * that names the shape this release reads is opened; one that names
 * another, or one with records and no shape named, is not read, in
 * words that say how to start it afresh, since nothing of its calls is
 * carried over; a fresh plane is stamped with this release's shape.
 * EVERY OPENING OF A PLANE'S STORE PASSES HERE BEFORE ANYTHING IS
 * READ OR WRITTEN THROUGH IT: the store a process serves on, and the
 * store of one ask that the launcher and `cernanto-agent` open for
 * themselves, which is the first to write on a plane at a host's
 * start. THE ANSWER IS OF THE STORE THAT WAS OPENED, AND IS KEPT FOR
 * NO OTHER: one process may open the stores of two planes, and what
 * one of them answered says nothing of the other. */
export async function assertPlaneFormat(handles: Store): Promise<void> {
  const refuse = (found: unknown): never => {
    throw incompatiblePlane(
      `format ${String(found)}; this release reads format ${String(PLANE_FORMAT)}`,
    );
  };
  for (;;) {
    const read = await handles.records.read(PLANE_FORMAT_KEY);
    if (read.value !== null) {
      let found: unknown;
      try {
        found = (JSON.parse(read.value) as { format?: unknown }).format;
      } catch {
        found = read.value;
      }
      if (found !== PLANE_FORMAT) refuse(found);
      return;
    }
    // A STORE IS FRESH WHEN IT HOLDS NONE OF THE KERNEL'S OWN RECORDS,
    // whichever family: a start that was stopped before it served left a
    // life and a copy's place and no agent yet. Another process may
    // have stamped a fresh plane and written on it since the read
    // above, so what stands is held against the shape once more before
    // it is called an earlier release's.
    let stands = false;
    for (const prefix of KERNEL_RECORD_PREFIXES) {
      if ((await handles.records.list(prefix)).entries.length > 0) {
        stands = true;
        break;
      }
    }
    if (stands) {
      if ((await handles.records.read(PLANE_FORMAT_KEY)).value === null) {
        refuse('unnamed, an earlier release');
      }
      continue;
    }
    const written = await handles.records.write(
      PLANE_FORMAT_KEY,
      JSON.stringify({ format: PLANE_FORMAT, since: Date.now() }),
      null,
    );
    if (written.ok) return;
    // Another process of a fresh plane stamped it first: read again.
  }
}

async function open(): Promise<Store> {
  const handles = await openNamed();
  try {
    await assertPlaneFormat(handles);
  } catch (error) {
    await handles.close().catch(() => undefined);
    throw error;
  }
  return handles;
}

function openNamed(): Promise<Store> {
  const named = storeNamed();
  if (named === undefined) {
    return Promise.reject(
      new CernantoError({
        kind: 'terminal',
        message:
          'this process has no store: nobody handed it the implementor and the root of the plane it journals on',
      }),
    );
  }
  if (named.name === 'dynamodb-s3') {
    if (named.cloud === undefined) {
      return Promise.reject(
        new CernantoError({
          kind: 'terminal',
          message:
            'the cloud store needs the region, the table and the bucket of the plane, and the facts name none',
        }),
      );
    }
    // THE CLOUD STORE'S MODULE IS LOADED HERE, where the plane's place
    // is the cloud's, and by no import at the top of this module: it
    // brings the cloud's client with it, which a process on a plane of
    // files never opens and would hold for as long as it runs.
    const { cloud } = named;
    return import('./store/dynamodb/index.js').then(({ openDynamoStore }) =>
      openDynamoStore(cloud),
    );
  }
  if (named.root === undefined) {
    return Promise.reject(
      new CernantoError({
        kind: 'terminal',
        message: 'the files store needs the root of the plane, and the facts name none',
      }),
    );
  }
  return Promise.resolve(openFilesStore({ root: named.root }));
}

/** Resolves once the process resumes; undefined while it runs. */
let suspended: Promise<void> | undefined;
let resumeNow: () => void = () => undefined;

/** Lets go of the store for a pause of the process, and holds every
 * reach until `releaseStore`: a paused process holds nothing open,
 * and what it asks of the store meanwhile waits rather than fails. */
export async function suspendStore(): Promise<void> {
  if (closed || suspended !== undefined) return;
  suspended = new Promise<void>((resolve) => {
    resumeNow = resolve;
  });
  const current = opening;
  opening = undefined;
  opened = undefined;
  if (current === undefined) return;
  const handles = await current.catch(() => undefined);
  if (handles === undefined) return;
  await handles.close().catch(() => undefined);
}

/** Opens the store anew after a pause, on this or another machine,
 * for whoever resumes the process alone: every other reach stays held
 * until `releaseStore`, so what the journals gained meanwhile is
 * read before anything of the process writes again. */
export function reopenStore(): Promise<Store> {
  if (closed) {
    return Promise.reject(new CernantoError({ kind: 'terminal', message: 'the store is closed' }));
  }
  return openOnce();
}

/** The store a resume reopened and has not released yet: the
 * resume's own reads (where and as whom the process came back) ride
 * it, while every other reach stays held behind the accessor; nothing
 * while the process is not suspended, or nothing is reopened yet. */
export function reopenedStore(): Store | undefined {
  return suspended === undefined ? undefined : opened;
}

/** Lets every held reach go on, the store open. */
export function releaseStore(): void {
  if (suspended === undefined) return;
  const wake = resumeNow;
  suspended = undefined;
  resumeNow = () => undefined;
  wake();
}

/** Whether the process holds its reaches for a pause. */
export function storeSuspended(): boolean {
  return suspended !== undefined;
}

/** Closes the process's store for good. */
export async function closeStore(): Promise<void> {
  closed = true;
  if (opening === undefined) return;
  const handles = await opening.catch(() => undefined);
  opening = undefined;
  opened = undefined;
  if (handles === undefined) return;
  await handles.close().catch(() => undefined);
}
