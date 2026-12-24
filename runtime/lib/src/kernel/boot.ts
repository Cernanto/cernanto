// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Booting a served process: the commands owned, the console captured,
// the store opened before the agent's code loads, the copy's log
// owned by its grant (the launcher's, or one issued here when none was
// handed), the agent named in the directory, the one served agent of
// the process on its call server, the words to it taken, every request
// the log took and never answered met by its type, a worker's own run
// started, the copy's record said on the plane, the idle file written,
// the drain armed, the dead logs of the service swept.

import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { callsAtWork, installGracefulShutdown, isDraining, onWorkBegins } from './admission.js';
import { installLeave, readGateAtBoot } from './leave.js';
import { holdingOf, restNow, trackRest } from './holds.js';
import { LoadMeter } from './load.js';
import {
  askingAgain,
  dueWaitMoments,
  endWithProcess,
  rearmDueWaits,
  retireProcess,
  sleepMs,
  setRetireHook,
} from './lifetime.js';
import { CernantoError, failureForRecord } from '../language/errors.js';
import { setTraceSink } from '../traces/trace.js';
import { getCallContext, outsideExecution } from './execution.js';
import { agentOfWholeId, idInAFileName } from '../language/naming.js';
import { isLinkedStory } from '../traces/story.js';
import {
  closeStore,
  openStore,
  releaseStore,
  reopenStore,
  planeStore,
  storeSuspended,
  suspendStore,
} from './connection.js';
import { installCommandOwnership } from './commands.js';
import { agentCodeLiesUnder, installTransparentGlobals } from './globals.js';
import { closeBootCall, openBootCall } from '../traces/boot-call.js';
import { installConsoleCapture, installStreamCapture } from '../traces/observe.js';
import { traceSink } from '../traces/sink.js';
import type { TraceSink } from '../traces/trace.js';
import { PROGRAM_FUNCTION } from '../language/program.js';
import { callIdOfKey } from './durable-backend.js';
import { HOST_AGENT, SEAM } from './seam.js';
import type { CopyNamed, CopyWord } from './seam.js';
import {
  onWord,
  openDesk,
  registerJournal,
  resendNow,
  tellController,
  tellHostJob,
} from './transport.js';
import {
  RECORDING_SHAPE,
  RUN_CUT_EXIT,
  processFacts,
  processIdentity,
  setProcessFacts,
} from './facts.js';
import { writeTracePart } from '../traces/delivery.js';
import {
  ownLife,
  resolveTraceFacts,
  retentionMs,
  setOwnLog,
  tracesOf,
  writerNow,
} from './trace-facts.js';
import { workerRunKey } from './status.js';
import { entrySaid, forgetEntry, ownEntryKey, sayEntry } from './copy-entry.js';
import {
  arrivingCalls,
  closeCallServer,
  openCallServer,
  setDocument,
  setTraceFollow,
  setWorkload,
} from './call-server.js';
import type { ServeDocument } from './call-server.js';
import { workloadOf } from './workload.js';
import { closeListeners } from './listeners.js';
import { CallLane, ServedUnit } from './units.js';
import { meetTaken, serveRequest } from './serve.js';
import { ProgramUnit } from './program.js';
import { sweepDeadLogs } from './resume.js';
import { asksLifeWord, serveLifeWord } from './life-words.js';
import type { CallEnvelope } from './envelope.js';
import { CONTROL_FOLDER } from './control.js';
import { drainAdapter } from './drain.js';
import { drainRandomness, installPause } from './pause.js';
import { installIdleFile, writeReportNow } from './idle.js';
import { installSnapshotBound, refuseStartOverSnapshot } from './snapshot.js';
import { announceListeners, installListenerObserver, learnPortSharing } from './listeners.js';
import { fence, installWords, readWordsAtBoot, watchOwnership } from './fence.js';
import { Journal, newerHolderOwns, onUnsureWrite } from './journal.js';
import { callIdOfRequest, serviceOfLog } from './log.js';
import { callEnvelopeOf } from './envelope.js';
import { nameInDirectory } from './lives.js';
import type { Store } from './store.js';
import type { Holding } from './plane.js';
import type { Definition } from '../language/core.js';
import { kernelSay } from '../traces/observe.js';

/** The sink the process's traces go through, each agent's kept by what
 * its traces stand at here: what the code of an agent that is off
 * would write is left out before the write (its records, its facts and
 * the links from its calls to the calls they made), and a link to a
 * linked call of an agent that is off goes with it, the call having
 * left nothing to lead to. A link to a call over the wire is kept
 * whatever its called agent stands at, which this process cannot know. The
 * totals are counted all the same. */
function keptBySetting(sink: TraceSink): TraceSink {
  const off = (agentId: string): boolean => tracesOf(agentId) === 'off';
  return {
    record: (record) => {
      if (!off(record.agentId)) sink.record(record);
    },
    fact: (fact, under) => {
      if (!off(fact.agentId)) sink.fact?.(fact, under);
    },
    pointer: (pointer) => {
      // The link is stated by the code that made the call, in its own
      // context: the caller is the agent that runs there.
      const caller = getCallContext()?.agentId;
      if (caller !== undefined && off(caller)) return;
      if (isLinkedStory(pointer.child) && off(pointer.agentId)) return;
      sink.pointer?.(pointer);
    },
    count: (delta, under) => {
      sink.count?.(delta, under);
    },
  };
}

/** Whether a request names a life other than this copy's: a request on
 * its way to a copy of a life that ended is taken by no copy of a new
 * life, whatever address it reached. A request that names no life is
 * anyone's. */
function otherLife(envelope: CallEnvelope): boolean {
  const named = envelope.to.life;
  const own = processFacts().life;
  return named !== undefined && own !== undefined && named !== own;
}

/** Answers a request named to another life as a deleted agent's call is
 * answered: the life it was sent to has ended, for good, so no caller
 * asks it again of the life that took the name since. */
function refuseOtherLife(
  posted: { refuse: (error: { kind: string; message: string }) => void },
  envelope: CallEnvelope,
): void {
  posted.refuse({
    kind: 'terminal',
    message: `the life ${envelope.to.life ?? ''} of ${envelope.to.service} this call was sent to has ended: the agent was deleted, and the call that waited for it is over`,
  });
}

/** The journal of a resume, run with every reach held and the
 * identity installed: the copy's own log is owned anew under the new
 * grant when the life changed (a restore), and the rows it gained past
 * what this process knows are taken in (a restored life reads what the
 * first life wrote after the freeze). A copy holds its own log alone.
 * Answers how many records came in. */
async function resumeJournals(
  unit: ServedUnit,
  handles: Store,
  attemptChanged: boolean,
): Promise<number> {
  let records = 0;
  const own = unit.journal;
  if (own !== undefined) {
    own.useHandles(handles);
    if (attemptChanged) {
      const facts = processFacts();
      const attempt = facts.attempt ?? processIdentity();
      const launch =
        facts.launch ?? (await handles.logsOf(serviceOfLog(own.log), own.life).issue(own.log));
      try {
        await askingAgain(`the ownership of ${own.log}`, () => own.reown(handles, attempt, launch));
      } catch (error) {
        if (newerHolderOwns(error)) {
          closeListeners();
          kernelSay(`fenced: ${failureForRecord(error).error}; the process exits\n`);
          process.exit(2);
        }
        throw error;
      }
    }
    records += await askingAgain(`the tail of ${own.log}`, () => own.takeInTail(handles));
    own.useHandles(undefined);
    // A request the tail shows answered (by the first life after the
    // freeze) whose body runs here still: the body ends, its work
    // stopped, and the standing answer is the call's.
    for (const taken of own.state.taken.values()) {
      const request = taken.ack?.request;
      if (request === undefined || taken.response === undefined) continue;
      const body = unit.bodies.get(request);
      if (body === undefined) continue;
      kernelSay(
        `${unit.service}: the request ${request} was answered in another life; its work here is stopped\n`,
      );
      body.end();
    }
  }
  // What the tail left owed (a response the first life recorded and
  // never posted, a request it never heard the ack of) is posted now,
  // not at the loop's next tick.
  resendNow();
  return records;
}

export interface ServeOptions {
  /** A proof's own sink: one file of records per served agent. */
  traceDir?: string;
  /** Where traces go when no file is named: `store` writes them
   * into the plane's store under the agent's life, the road of a process
   * the plane runs; absent, nothing is kept. */
  traces?: 'store';
  /** A worker's run number: the process starts that run itself once it
   * serves. */
  run?: number;
  /** The working folder: the pause's words land under its control
   * folder, the idle file beside them. */
  workingDir?: string;
  /** The copy's holding, read anew after a pause: `cernanto-agent`'s read of
   * its record. None in a process the plane does not run. */
  holding?: () => Promise<Holding | undefined>;
  /** The host the process runs on, read from its machine at the ask:
   * a resume holds the record to it. None in a process the plane does
   * not run. */
  hostNow?: () => string | undefined;
  /** What answers a request of the world by the OpenAPI document the
   * agent implements, on the copy's own call server. None for an agent
   * that implements none. */
  document?: ServeDocument | undefined;
}

/**
 * Serves the one agent of this process on the store, the agent its
 * facts name. The returned promise resolves once the agent takes its
 * calls.
 */
export async function serveAgent(definition: Definition, options: ServeOptions): Promise<void> {
  const agentId = processFacts().agentId;
  if (agentId === undefined || agentId === '') {
    throw new CernantoError({
      kind: 'terminal',
      message: 'a served process names its agent in its facts before it serves',
    });
  }
  installCommandOwnership();
  // A write of unknown outcome on any log of this process (a take, an
  // answer, a caller's ack, an observation) retires it: the next life
  // reads the log as it stands, where this one can neither read nor
  // write it and a landed answer would otherwise reach nobody.
  onUnsureWrite((log, cause) => {
    retireProcess(
      `the log ${log} has a write of unknown outcome (${cause}); the next life reads it as it stands`,
    );
  });
  installTransparentGlobals();
  installListenerObserver();
  await learnPortSharing();
  installConsoleCapture();
  installStreamCapture();
  for (const stream of [process.stdout, process.stderr]) stream.on('error', () => undefined);
  const closers: (() => Promise<void>)[] = [];
  let flushTraces: (() => Promise<void>) | undefined;
  if (options.traceDir !== undefined) {
    const traceDir = options.traceDir;
    mkdirSync(traceDir, { recursive: true });
    setTraceSink({
      record(record) {
        appendFileSync(
          join(traceDir, `${idInAFileName(record.agentId)}.jsonl`),
          `${JSON.stringify(record)}\n`,
          { mode: 0o600 },
        );
      },
    });
  } else if (options.traces === 'store') {
    const sink = traceSink({
      write: writeTracePart,
      own: ownLife,
      writer: writerNow,
      retentionMs,
    });
    closers.push(() => sink.close());
    // Before a snapshot is taken, what is counted is formed into numbered
    // saves: the snapshot keeps the number its first life gave each, so a
    // save counts once whichever life sends it.
    flushTraces = () => {
      sink.formSaves();
      return sink.flush();
    };
    setTraceFollow((story, send, done) => sink.follow(story, send, done));
    closers.push(() => {
      setTraceFollow(undefined);
      return Promise.resolve();
    });
    setTraceSink(keptBySetting(sink.sink));
  }
  drainRandomness();
  const handles = await openStore();
  // The lives the traces and the journal are kept under, before the
  // journal opens: the launch's, else the names'.
  await resolveTraceFacts(handles);
  await openDesk();
  const version = String(processFacts().versionPort ?? 0);
  const unit = new ServedUnit(agentId, definition, version, {
    workingDir: options.workingDir,
  });
  // The folder the process boots from is where the agent's own code
  // lies: its timers and draws are named by their place in it.
  agentCodeLiesUnder(options.workingDir);
  // The copy's log, owned by its grant: a record that names a snapshot is
  // restored by the host job, never booted afresh over the log.
  await refuseStartOverSnapshot();
  const facts = processFacts();
  const life = facts.life;
  if (life === undefined)
    throw new Error(`${agentId} runs under no life: its name's record was not read`);
  let journal: Journal;
  try {
    journal = await Journal.open(unit.inbox, {
      attempt: facts.attempt ?? processIdentity(),
      life,
      launch: facts.launch,
    });
  } catch (error) {
    if (newerHolderOwns(error)) {
      fence(failureForRecord(error).error);
      await sleepMs(60_000);
      process.exit(2);
    }
    throw error;
  }
  unit.journal = journal;
  // The totals name this copy by its life and its log, and a save is
  // numbered by the grant this process owns the log by now.
  setOwnLog(journal.log, () => journal.launch);
  const unregisterJournal = registerJournal(journal);
  closers.unshift(() => {
    unregisterJournal();
    return Promise.resolve();
  });
  // The directory names the agent from here, under the life this copy
  // runs.
  await nameInDirectory(
    handles,
    { service: unit.service, agentId, type: definition.kind },
    life,
  ).catch(() => undefined);
  const lanes = (
    room: ConstructorParameters<typeof CallLane>[1],
    handle: ConstructorParameters<typeof CallLane>[2],
  ): void => {
    unit.lane = new CallLane(unit.service, room, handle);
  };
  const notACall = (
    posted: { refuse: (error: { kind: string; message: string }) => void },
    id: string,
  ): void => {
    posted.refuse({
      kind: 'contract-violation',
      message: `the message ${id} is no call of ${unit.service}`,
    });
  };
  if (definition.kind === 'service') {
    const program = new ProgramUnit(unit, unit.functions);
    unit.program = program;
    lanes({ has: () => true, holds: (id) => unit.holdsRequest(id) }, (posted, handed) => {
      const envelope = callEnvelopeOf(handed.body);
      if (envelope === undefined) {
        notACall(posted, handed.id);
        return;
      }
      if (asksLifeWord(envelope.function)) return serveLifeWord(posted, envelope);
      if (otherLife(envelope)) {
        refuseOtherLife(posted, envelope);
        return;
      }
      return program.arrive(posted, envelope);
    });
  } else {
    lanes(
      { has: (pending) => unit.hasRoom(pending), holds: (id) => unit.holdsRequest(id) },
      (posted, handed) => {
        const envelope = callEnvelopeOf(handed.body);
        if (envelope === undefined) {
          notACall(posted, handed.id);
          return;
        }
        if (asksLifeWord(envelope.function)) return serveLifeWord(posted, envelope);
        if (otherLife(envelope)) {
          refuseOtherLife(posted, envelope);
          return;
        }
        return serveRequest(unit, posted, envelope);
      },
    );
  }
  // Cancellation keeps its road: a word posted to this copy; the copy
  // that holds a call ends its attempt and answers the cancellation.
  onWord((word) => {
    const request = word.body as { operation?: unknown; callId?: string } | undefined;
    const callId = request?.callId ?? '';
    if (request?.operation !== 'cancel') {
      word.answer({ done: false });
      return;
    }
    if (unit.program !== undefined) {
      unit.program.cancel(callId, (done) => {
        word.answer({ done });
      });
      return;
    }
    const writes: Promise<boolean>[] = [];
    for (const [held, body] of unit.bodies) {
      if (callIdOfRequest(held) !== callId) continue;
      writes.push(body.journal.cancel(held));
    }
    void Promise.all(writes).then(
      (results) => {
        word.answer({ done: results.some(Boolean) });
      },
      () => {
        word.answer({ done: false });
      },
    );
  });
  closers.unshift(() => {
    onWord(undefined);
    return Promise.resolve();
  });
  // A worker's own run: a process whose launch names its run starts it
  // here at boot; a process that came back continues the same run, or
  // finds it answered and leaves it so.
  const ownRun = options.run;
  const startOwnRun = (): void => {
    if (ownRun === undefined || unit.definition.kind !== 'worker') return;
    const callId = callIdOfKey(workerRunKey(unit.agentId, version, ownRun));
    const request = `${callId}:run`;
    const functionName =
      PROGRAM_FUNCTION in unit.definition.functions
        ? PROGRAM_FUNCTION
        : Object.keys(unit.definition.functions)[0];
    if (functionName === undefined) return;
    unit.runRequest = request;
    void untilServed(`the run of ${unit.service}`, async () => {
      const taken = journal.takenOf(request);
      if (taken?.response !== undefined) {
        // Answered in an earlier life: the process ends with the run's
        // code, as the first life's did.
        if (!unit.runsEnded.has(request)) {
          const outcome = taken.response.outcome;
          const code = unit.runEnded(
            request,
            'error' in outcome
              ? { error: { kind: 'terminal', message: 'the run failed' } }
              : { result: outcome.result },
          );
          unit.endProcess?.(code);
        }
        return;
      }
      if (taken !== undefined || unit.bodies.has(request)) return;
      const written = await journal.take({
        request,
        from: '',
        function: functionName,
        args: {},
        shape: RECORDING_SHAPE,
        at: Date.now(),
      });
      if (!written) return;
      meetTaken(
        unit,
        journal,
        journal.takenOf(request) as NonNullable<ReturnType<Journal['takenOf']>>,
      );
    });
  };
  // The copy answers for its own workload: the calls its logs hold now.
  setWorkload(() => workloadOf(unit));
  closers.unshift(() => {
    setWorkload(undefined);
    return Promise.resolve();
  });
  setDocument(options.document);
  closers.unshift(() => {
    setDocument(undefined);
    return Promise.resolve();
  });
  const address = await openCallServer({
    lanes: () => (unit.lane === undefined ? [] : [unit.lane]),
  });
  closers.unshift(() => closeCallServer());
  unit.setServing(true);
  sayEntry({ ready: true, ...(address === undefined ? {} : { address }) });
  /** This copy as the controller and the host job are told of it;
   * nothing for a process the plane placed nowhere. */
  const copyNamed = (): CopyNamed | undefined => {
    const now = processFacts();
    const host = now.holder?.host ?? now.host;
    if (now.versionPort === undefined || now.copy === undefined || host === undefined)
      return undefined;
    return { agentId, port: now.versionPort, copy: now.copy, host };
  };
  /** This copy as the controller is told of it: its agent by its two
   * values, read off the whole id. */
  const wordOf = (named: CopyNamed): CopyWord => ({ ...named, ...agentOfWholeId(named.agentId) });
  closers.push(() => forgetEntry());
  closers.push(async () => {
    const named = copyNamed();
    if (ownEntryKey() === undefined || named === undefined) return;
    await tellController(SEAM.controller.copyExited, { ...wordOf(named), why: leaving }).catch(
      () => undefined,
    );
  });
  closers.push(closeStore);
  let leaving = 'signal';
  openBootCall(agentId, definition.kind, version);
  closers.unshift(() => {
    closeBootCall(leaving);
    return Promise.resolve();
  });
  const stopIntake = drainAdapter(unit);
  const shutdown = installGracefulShutdown(stopIntake, closers, {
    signalCode: definition.kind === 'worker' ? RUN_CUT_EXIT : 0,
    arriving: () => arrivingCalls() > 0 || unit.starting.size > 0,
  });
  setRetireHook(() => {
    leaving = 'retired';
    shutdown(1);
  });
  const endWords = installWords({
    drain: (why, code) => {
      leaving = why;
      shutdown(code);
    },
    word: (word, why) => {
      leaving = `${word} word: ${why}`;
      shutdown(definition.kind === 'worker' ? RUN_CUT_EXIT : 0);
    },
  });
  // The copy's own leave: closed, and holding nothing, it writes that
  // it has left and the process ends as on a drain.
  const endLeave = installLeave(unit, (why) => {
    leaving = why;
    shutdown(0);
  });
  closers.unshift(() => {
    endLeave();
    return Promise.resolve();
  });
  const endRest = trackRest(unit);
  // The copy's load: measured from the moment it serves, and said with
  // its rest in the one report it writes.
  const load = new LoadMeter(() => callsAtWork() > 0, writeReportNow);
  onWorkBegins(() => {
    load.workBegins();
  });
  const endIdleFile = installIdleFile(unit, options.workingDir, undefined, () => ({
    ...restNow(),
    load: load.report(),
    calls: holdingOf(unit).taken,
  }));
  closers.unshift(() => {
    onWorkBegins(undefined);
    load.end();
    endIdleFile();
    endRest();
    return Promise.resolve();
  });
  const endSnapshotBound = installSnapshotBound(unit);
  closers.unshift(() => {
    endSnapshotBound();
    return Promise.resolve();
  });
  const copy = processFacts().copy;
  const unpause = installPause({
    unit,
    holding: options.holding ?? (() => Promise.resolve(undefined)),
    ...(options.hostNow === undefined ? {} : { hostNow: options.hostNow }),
    ...(unit.workingDir === undefined
      ? {}
      : { workingDir: unit.workingDir, controlDir: join(unit.workingDir, CONTROL_FOLDER) }),
    ...(copy === undefined ? {} : { copy }),
    flushTraces: () => flushTraces?.() ?? Promise.resolve(),
    resumeUnfinished: () => {
      for (const taken of journal.state.taken.values()) meetTaken(unit, journal, taken);
      return Promise.resolve();
    },
    suspendStore: () => suspendStore(),
    reopenStore: () => reopenStore(),
    resumeJournals: (reopened, attemptChanged) => resumeJournals(unit, reopened, attemptChanged),
    releaseStore: () => {
      releaseStore();
      void openDesk().catch(() => undefined);
    },
    storeSuspended,
    dueWaitMoments,
    rearmDueWaits,
    markReady: () => {
      sayEntry({ ready: true, resumedAt: Date.now() });
    },
    announceListeners,
    identityChanged: (holder, attempt, launch) => {
      setProcessFacts({ ...processFacts(), holder, attempt, launch });
    },
  });
  closers.unshift(() => {
    unpause();
    return Promise.resolve();
  });
  await readWordsAtBoot();
  const standing = await readGateAtBoot();
  load.configure({
    ...(standing?.stepMs === undefined ? {} : { stepMs: standing.stepMs }),
    ...(standing?.addSteps === undefined ? {} : { addSteps: standing.addSteps }),
    ...(standing?.closeSteps === undefined ? {} : { closeSteps: standing.closeSteps }),
  });
  load.start();
  const endOwnership = watchOwnership(journal);
  closers.unshift(() => {
    endOwnership();
    endWords();
    return Promise.resolve();
  });
  closers.unshift(endWithProcess);
  unit.endProcess = (code) => {
    leaving = `run over, exit ${String(code)}`;
    shutdown(code);
  };
  // The program's loop is the kernel's own, outside any execution. A
  // task, a job or a worker meets every request its log took and never
  // answered, once, at boot.
  if (unit.program !== undefined) void outsideExecution(() => unit.program?.run());
  else {
    outsideExecution(() => {
      for (const taken of journal.state.taken.values()) meetTaken(unit, journal, taken);
    });
    startOwnRun();
  }
  // The dead logs of the service are swept once, when the copy serves:
  // no copy keeps a clock for them, and a dead log stays until a copy
  // of its service next starts.
  setTimeout(() => {
    void sweepDeadLogs(unit).catch((error: unknown) => {
      kernelSay(
        `the sweep of ${unit.service}'s dead logs failed: ${failureForRecord(error).error}\n`,
      );
    });
  }, 5000).unref();
  await entrySaid();
  const ready = copyNamed();
  if (ownEntryKey() !== undefined && ready !== undefined) {
    void tellController(SEAM.controller.copyReady, wordOf(ready)).catch(() => undefined);
    if (agentId !== HOST_AGENT)
      void tellHostJob(ready.host, SEAM.host.start, { port: ready.port, copy: ready.copy }).catch(
        () => undefined,
      );
  }
  await planeStore();
}

/** Runs a boot-time ask until it settles: a store away at boot only
 * delays it, and a draining process lets it go. */
async function untilServed(what: string, ask: () => Promise<void>): Promise<void> {
  for (let attempt = 1; !isDraining(); attempt += 1) {
    try {
      await ask();
      return;
    } catch (error) {
      kernelSay(
        `${what}: ${error instanceof Error ? error.message : String(error)}; asking again\n`,
      );
    }
    await sleepMs(Math.min(1000 * 2 ** (attempt - 1), 30_000));
  }
}
