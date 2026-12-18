// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A dead log taken over: a request for a gone sibling (its slot
// removed) reaches a live copy of the service, and that copy answers
// for the sibling from the sibling's log, which the plane keeps a day;
// the controller's hand-on of a retired version has the agent's
// newest copy take over every log of that version. The taker asks
// the dead log's head for a grant of its own and owns the log with it,
// so any process of the sibling still alive, or a launch of it delayed
// on its way, is refused at its next write; reads it from its mark;
// finishes every request acked there and not answered as its type says,
// writing its response into the dead log under the same request; and
// posts again every response there whose caller may still wait. A dead
// log a live sibling holds already is that sibling's: the request is
// handed to it. The cleanup retires a dead log's rows a day after its
// slot went, against the head it captured, the head staying.

import { planeStore } from './connection.js';
import { Journal, newerHolderOwns } from './journal.js';
import { failureForRecord } from '../language/errors.js';
import { processFacts, processIdentity } from './facts.js';
import type { Entry } from './log.js';
import {
  DEAD_LOG_RETENTION_MS,
  destinationOfLog,
  entryOf,
  versionLogsPrefix,
  serviceLogsPrefix,
  serviceOfLog,
  stateOf,
  unfinishedWork,
} from './log.js';
import { copyKey } from './store.js';
import {
  considerResend,
  liveCopyByAttempt,
  registerJournal,
  stopDisplacedCopy,
} from './transport.js';
import type { ServedUnit } from './units.js';
import type { PostedCall } from './units.js';
import type { CallEnvelope } from './envelope.js';
import { meetTaken } from './serve.js';
import { restoreOwed } from './snapshot.js';
import { kernelSay } from '../traces/observe.js';
import { HAND_ON_FUNCTION } from '../language/program.js';
import { handOnAsked } from './seam.js';

/** The life this process's agent runs under, whose logs a takeover and
 * a sweep reach: a sibling's log of another life is never this one's. */
function ownLifeId(): string {
  const life = processFacts().life;
  if (life === undefined) throw new Error('this process runs under no life yet');
  return life;
}

/** Takes over a dead sibling's log: owned by a grant of this process's
 * own, read, every request acked there and not answered met, every
 * response there posted again. Answers the journal, or the inbox of
 * the live sibling that holds the log already. */
export async function takeOverLog(
  unit: ServedUnit,
  log: string,
): Promise<Journal | { forward: string }> {
  const held = unit.taken.get(log);
  if (held !== undefined) return held;
  const handles = await planeStore();
  const life = ownLifeId();
  // Only the owner is needed before acquiring the log. The winner
  // reads its history once, after it holds the grant.
  const standing = await handles.logsOf(serviceOfLog(log), life).head(log);
  const owner = standing?.owner;
  if (owner !== undefined && owner !== '' && owner !== unit.journal?.attempt) {
    const holder = await liveCopyByAttempt(destinationOfLog(log)?.service ?? unit.service, owner);
    if (holder !== undefined && holder !== unit.inbox) return { forward: holder };
  }
  // A copy whose record names a snapshot is restored by the host job wherever
  // its process is gone, and its log is nobody's to take meanwhile: a
  // takeover would answer in words what the snapshot continues, and its
  // grant would fence the restore.
  const named = destinationOfLog(log);
  if (named !== undefined && (await restoreOwed(named.version, named.copy)))
    throw new Error(
      `the log ${log} is continued by the snapshot its record names: the host job restores the copy, and the log is taken over by nobody meanwhile`,
    );
  const attempt = unit.journal?.attempt ?? processFacts().attempt ?? processIdentity();
  const journal = await Journal.open(log, { attempt, life });
  // A second take of the same log while the first was on its way: the
  // first stands.
  const meanwhile = unit.taken.get(log);
  if (meanwhile !== undefined) return meanwhile;
  unit.taken.set(log, journal);
  if (named && owner && owner !== attempt) {
    // Read the displaced copy while its slot still stands. A failed
    // stop cannot undo ownership or delay recovery on a lost host.
    await stopDisplacedCopy(copyKey(Number(named.version), named.copy), owner).catch(
      () => undefined,
    );
  }
  const unregister = registerJournal(journal);
  journal.onEnd = unregister;
  kernelSay(
    `${unit.service}: the log ${log} is taken over (${String(journal.state.taken.size)} requests, ${String(journal.unacked().responses.length)} responses owed)\n`,
  );
  for (const taken of journal.state.taken.values()) meetTaken(unit, journal, taken);
  considerResend();
  return journal;
}

/** Lets a taken log go: another process owns it now, or this process
 * resumed under a new life. */
export function dropTakenLog(unit: ServedUnit, log: string): void {
  const journal = unit.taken.get(log);
  if (journal === undefined) return;
  unit.taken.delete(log);
  journal.end();
  journal.onEnd?.();
  for (const [request, body] of [...unit.bodies]) {
    if (body.journal !== journal) continue;
    unit.letGo(request);
  }
}

/** Answers the runtime's hand-on function: `{version}` names the
 * version, by its port, whose logs this process takes over, every
 * copy's, or with `owner` (`copy-<n>`) one dead copy's of this
 * process's own version; the answer is `{handedOn}`, how many logs
 * it took. The request is answered in the post's own answer: nothing of
 * it is recorded, and a hand-on asked again takes over nothing twice. */
export async function serveHandOn(
  unit: ServedUnit,
  posted: PostedCall,
  envelope: CallEnvelope,
): Promise<void> {
  const asked = handOnAsked(envelope.args);
  const version = asked?.version;
  const copy = asked?.copy;
  if (version !== undefined && copy !== undefined && version !== unit.version) {
    // One dead copy's log goes on to a sibling of its own version:
    // its unfinished calls run on under the code they began under.
    posted.confirm({
      outcome: {
        error: {
          kind: 'contract-violation',
          message: `${HAND_ON_FUNCTION} with an owner hands one dead copy's calls on to a copy of its own version: this copy is of version ${unit.version}, not ${version}`,
        },
      },
    });
    return;
  }
  if (version === undefined) {
    posted.confirm({
      outcome: {
        error: {
          kind: 'contract-violation',
          message: `${HAND_ON_FUNCTION} takes the version's port as {version}, and the dead copy as {owner} for one of this version's own`,
        },
      },
    });
    return;
  }
  try {
    const handedOn = await takeOverVersion(unit, version, copy);
    posted.confirm({ outcome: { result: { handedOn } } });
  } catch (error) {
    posted.confirm({
      outcome: {
        error: {
          kind: 'retryable',
          message: `the logs of version ${version} could not be taken over: ${failureForRecord(error).error}`,
        },
      },
    });
  }
}

/** Takes over the logs of a version of this agent (every copy's, or
 * one copy's of this process's own version). Answers how many. */
async function takeOverVersion(unit: ServedUnit, version: string, copy?: number): Promise<number> {
  const own = unit.journal?.log;
  const logs =
    copy === undefined
      ? (
          await (
            await planeStore()
          )
            .logsOf(unit.service, ownLifeId())
            .list(versionLogsPrefix(unit.service, version))
        ).map((entry) => entry.log)
      : [`${unit.service}/${version}/${String(copy)}`];
  let taken = 0;
  for (const log of logs) {
    if (log === own) continue;
    try {
      const result = await takeOverLog(unit, log);
      if (!('forward' in result)) taken += 1;
    } catch (error) {
      if (newerHolderOwns(error)) continue;
      throw error;
    }
  }
  return taken;
}

/** THE CLEANUP, asked once at a copy's boot: every dead log of this
 * service (its slot gone) whose last row is older than the retention is
 * retired against the head the sweep read; the head stays. The copy's
 * own log and the logs it took over are its to keep. Answers the logs
 * retired. */
export async function sweepDeadLogs(
  unit: Pick<ServedUnit, 'service' | 'journal' | 'taken'>,
): Promise<string[]> {
  const handles = await planeStore();
  const logs = handles.logsOf(unit.service, ownLifeId());
  const retired: string[] = [];
  const own = unit.journal?.log;
  const now = Date.now();
  for (const { log, head } of await logs.list(serviceLogsPrefix(unit.service))) {
    if (log === own || unit.taken.has(log) || head.last === 0) continue;
    const named = destinationOfLog(log);
    if (named === undefined) continue;
    const slot = await handles.records.read(copyKey(Number(named.version), named.copy));
    if (slot.value !== null) continue;
    const tail = await logs.read(log, head.last);
    const last = tail.rows.at(-1);
    if (last === undefined) {
      // Retired already: the head stays with nothing under it.
      continue;
    }
    let at = 0;
    try {
      at = (JSON.parse(last.text) as { at?: number }).at ?? 0;
    } catch {
      at = 0;
    }
    if (now - at < DEAD_LOG_RETENTION_MS) continue;
    // A log a live copy holds (a taker's, by its attempt) is that
    // copy's to keep; one with work unfinished (a request taken and not
    // answered, a request sent and not acked by a body still running)
    // is retired by nobody until the work is done.
    if (head.owner !== '' && (await liveCopyByAttempt(unit.service, head.owner)) !== undefined)
      continue;
    const entries: Entry[] = [];
    await logs.scan(log, 0, (row) => {
      // Only requests, their responses and the checkpoint determine
      // unfinished work. Observations can contain large provider results.
      if (row.type !== 'observed') entries.push(entryOf(row));
    });
    const state = stateOf(entries);
    if (unfinishedWork(state)) continue;
    if (await logs.retire(log, { launch: head.launch, last: head.last })) retired.push(log);
  }
  if (retired.length > 0)
    kernelSay(
      `${unit.service}: ${String(retired.length)} dead logs retired: ${retired.join(', ')}\n`,
    );
  return retired;
}
