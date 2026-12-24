// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The copy's own record on the plane, `copies/<version>/<n>`: what
// a process says of itself to whoever runs it. Whether it serves, its
// listeners, its call server's address, a worker's exit, when it
// resumed, and the attempt it was launched under, written when one of
// them changes and never on a clock. Written by compare-and-set over
// what stands (the host job's fields stay), asked again while the
// store refuses; a record whose epoch moved past this copy's is
// left alone. At the process's clean exit the record says the copy
// stopped.

import { processFacts } from './facts.js';
import type { ListenerFact } from './listeners.js';
import { planeStore } from './connection.js';
import { copyRecordOf, recordFieldsOf } from './copy-record.js';
import { CLOSED_FOR } from './seam.js';
import { copyKey } from './store.js';
import { isDraining } from './admission.js';
import { kernelSay } from '../traces/observe.js';

/** The entry as the record holds it, among the record's other fields. */
export interface CopyEntry {
  agentId: string;
  contractHash?: string;
  version: number;
  copy: number;
  attempt?: string | undefined;
  /** The life the copy runs under: a request names it, and a copy takes
   * a request for its own life alone. */
  life?: string | undefined;
  ready: boolean;
  listens: ListenerFact[];
  /** Where the copy's call server listens; absent while the copy has
   * none (paused, or no port free). */
  address?: CallAddress | undefined;
  exitCode?: number | undefined;
  resumedAt?: number | undefined;
  /** The gate as the copy knows it, once it was told one: `open`, or
   * why it is closed, as its record's `closed` says it. The host job
   * tells a copy its gate until the record shows that it knows, a new
   * reason for a copy that is closed already among it. */
  gate?: string | undefined;
  at: number;
}

/** A call server's address: the host and the port it listens on. */
export interface CallAddress {
  host: string;
  port: number;
}

let ready = false;
let listens: ListenerFact[] = [];
let address: CallAddress | undefined;
let exitCode: number | undefined;
let resumedAt: number | undefined;
let gate: string | undefined;
let writing: Promise<void> | undefined;
let again = false;
let forgotten = false;
/** Whether this process wrote that it has left: nothing of its entry is
 * written after that, the stop of its clean exit included. */
let left = false;
/** Whether the leave's second act is under way: from its beginning no
 * write of the entry lands, since one that read the record before the
 * leave's write and wrote after it would say the copy lives again. It
 * ends when the record says the copy was opened again. */
let leaving = false;
/** The leave's write on its way, for whoever has to know what it came
 * to before writing anything of the copy's end. */
let leavingWrite: Promise<unknown> | undefined;

/** Whether the copy has left, or is writing that it has, read anew at
 * each look: a look that follows a wait may find what the look before
 * the wait did not. */
function leftNow(): boolean {
  return left;
}
function leavingNow(): boolean {
  return leaving;
}

/** The key this process's record lives under, when the process is a
 * copy of a version; nothing in a process the plane does not run. */
export function ownEntryKey(): string | undefined {
  const { agentId, versionPort, copy } = processFacts();
  if (agentId === undefined || versionPort === undefined || versionPort === 0 || copy === undefined)
    return undefined;
  return copyKey(versionPort, copy);
}

function entryNow(): CopyEntry | undefined {
  const { agentId, versionPort, copy, attempt, life, contractHash } = processFacts();
  if (agentId === undefined || versionPort === undefined || copy === undefined) return undefined;
  return {
    agentId,
    ...(contractHash === undefined ? {} : { contractHash }),
    version: versionPort,
    copy,
    ...(attempt === undefined ? {} : { attempt }),
    ...(life === undefined ? {} : { life }),
    ready,
    listens: listens.map((fact) => ({ ...fact })),
    ...(address === undefined ? {} : { address: { ...address } }),
    ...(exitCode === undefined ? {} : { exitCode }),
    ...(resumedAt === undefined ? {} : { resumedAt }),
    ...(gate === undefined ? {} : { gate }),
    at: Date.now(),
  };
}

/** How many times a write refused for a moved record is asked again. */
const WRITE_ROUNDS = 5;

/** Writes the entry over the record as it stands: the record's other
 * fields kept, the state live. A record held at a newer epoch is not
 * written, and neither is a record that is gone when the plane placed
 * this copy by it: the controller removed the copy's slot (a park, a
 * retirement), and the copy writes nothing back where the slot stood.
 * A copy no slot placed (a proof's own) writes its record itself. */
async function writeNow(): Promise<void> {
  const key = ownEntryKey();
  const entry = entryNow();
  if (key === undefined || entry === undefined || forgotten || left || leaving) return;
  const { records } = await planeStore();
  const holder = processFacts().holder;
  const epoch = holder?.epoch;
  for (let round = 1; round <= WRITE_ROUNDS; round += 1) {
    const read = await records.read(key);
    // The leave began, or landed, while this write read: it says
    // nothing more, so the record's last word of the copy is the
    // leave's own.
    if (leftNow() || leavingNow()) return;
    if (read.value === null && holder !== undefined) return;
    const standing = recordFieldsOf(read.value) ?? {};
    const held = copyRecordOf(standing).epoch;
    if (epoch !== undefined && held !== undefined && held > epoch) return;
    const next = {
      ...standing,
      ...entry,
      state: 'live',
      ...(epoch === undefined ? {} : { epoch }),
    };
    const written = await records.write(key, JSON.stringify(next), read.value);
    if (written.ok) return;
  }
  throw new Error(`the record ${key} moved ${String(WRITE_ROUNDS)} times under the entry`);
}

/** Writes the entry once the write before it ended, asking again on a
 * failure with a pause that doubles to thirty seconds, until it lands
 * or the process drains. */
function schedule(): void {
  if (writing !== undefined) {
    again = true;
    return;
  }
  writing = (async () => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        again = false;
        await writeNow();
        break;
      } catch (error) {
        if (isDraining() && attempt > 1) break;
        kernelSay(
          `the copy's record could not be written: ${error instanceof Error ? error.message : String(error)}; asking again\n`,
        );
        await new Promise<void>((done) => {
          setTimeout(done, Math.min(1000 * 2 ** (attempt - 1), 30_000)).unref();
        });
      }
    }
  })().finally(() => {
    writing = undefined;
    if (again) schedule();
  });
}

/** Says a change of the copy's own facts: what is given replaces what
 * stood, the rest stays. A process the plane does not run says
 * nothing. */
export function sayEntry(
  patch: Partial<
    Pick<CopyEntry, 'ready' | 'listens' | 'address' | 'exitCode' | 'resumedAt' | 'gate'>
  >,
): void {
  if (ownEntryKey() === undefined) return;
  if (patch.gate !== undefined) gate = patch.gate;
  if (patch.ready !== undefined) ready = patch.ready;
  if (patch.listens !== undefined) listens = patch.listens;
  // The address is said as given, gone when given as none: a copy that
  // closed its server (a pause) has no call server until it opens one anew.
  if ('address' in patch) address = patch.address;
  if (patch.exitCode !== undefined) exitCode = patch.exitCode;
  if (patch.resumedAt !== undefined) resumedAt = patch.resumedAt;
  schedule();
}

/** Resolves once the writes asked so far have landed or were let go. */
export async function entrySaid(): Promise<void> {
  while (writing !== undefined) await writing;
}

/** Says the copy stopped at the process's clean end, when the record is
 * still this process's own (a replacement under another attempt writes
 * its own meanwhile, and that one stays). */
export async function forgetEntry(): Promise<void> {
  const key = ownEntryKey();
  // A copy that wrote that it has left says nothing after it: `left` is
  // its last word, and a stop written over it would read as a copy to
  // start again.
  if (key === undefined || left) return;
  // A leave that is writing decides the record's last word first: once
  // it has landed, the copy has left and did not stop.
  if (leavingWrite !== undefined) await leavingWrite.catch(() => undefined);
  if (leftNow()) return;
  await entrySaid();
  forgotten = true;
  try {
    const { records } = await planeStore();
    const read = await records.read(key);
    if (leftNow()) return;
    const standing = recordFieldsOf(read.value);
    if (standing === undefined) return;
    const own = processFacts().attempt;
    const theirs = copyRecordOf(standing).attempt;
    if (own !== undefined && theirs !== undefined && theirs !== own) return;
    await records.write(
      key,
      JSON.stringify({ ...standing, state: 'stopped', ready: false, at: Date.now() }),
      read.value,
    );
  } catch (error) {
    kernelSay(
      `the copy's record could not be written at its end: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
}

/** What the write that a copy has left came to: it landed (`left`, or
 * `parked` for a copy closed to park), the record says the copy is
 * open again (`open`), or the record is no longer this process's own,
 * removed or held by another launch, host or tenure (`gone`). */
export type LeftWrite = 'left' | 'parked' | 'open' | 'gone';

/** THE LEAVE'S SECOND ACT: writes on the copy's record that it has
 * left for good, by a write that rests on the record as it stands. It
 * lands only while the record says closed and is still this process's
 * own: the launch the launcher named, on this host, at this tenure. A
 * record that moved under the write is read again and decided again,
 * so of a leaving and an opening of the same copy one lands and the
 * other sees it. A COPY CLOSED TO PARK WRITES THAT IT IS PARKED: its
 * record stays, with its number and its log, for the same copy to be
 * woken under, where a copy that left is gone for good. A store that
 * cannot be reached throws, and the caller asks again. */
export function sayLeft(): Promise<LeftWrite> {
  const write = writeLeft();
  leavingWrite = write;
  return write;
}

async function writeLeft(): Promise<LeftWrite> {
  const key = ownEntryKey();
  if (key === undefined) return 'left';
  leaving = true;
  await entrySaid();
  const { records } = await planeStore();
  const { attempt: own, holder } = processFacts();
  for (;;) {
    const read = await records.read(key);
    const standing = recordFieldsOf(read.value);
    if (standing === undefined) return 'gone';
    const record = copyRecordOf(standing);
    const launched = record.process;
    if (
      own !== undefined &&
      launched?.attempt !== undefined &&
      launched.attempt !== own &&
      launched.restores !== own
    )
      return 'gone';
    if (own !== undefined && record.attempt !== undefined && record.attempt !== own) return 'gone';
    if (holder !== undefined && record.host !== undefined && record.host !== holder.host)
      return 'gone';
    if (holder !== undefined && record.epoch !== undefined && record.epoch > holder.epoch)
      return 'gone';
    if (record.closed === undefined) {
      leaving = false;
      return 'open';
    }
    const state = record.closed === CLOSED_FOR.park ? 'parked' : 'left';
    const written = await records.write(
      key,
      JSON.stringify({ ...standing, state, ready: false, at: Date.now() }),
      read.value,
    );
    if (written.ok) {
      left = true;
      return state;
    }
  }
}

/** The entry as this process would write it now; a proof's read. */
export function ownEntry(): CopyEntry | undefined {
  return entryNow();
}
