// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Boot owns the store, journal grant, server, tracing and shutdown.
// The entry selects the copy's execution model. Recovery starts only
// after control and replies are available, before fresh intake opens.

import { wallNowMs } from './clock.js';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  closeInOrder,
  type Closer,
  installGracefulShutdown,
  isDraining,
  callsAtWork,
  onWorkBegins,
} from './admission.js';
import { installLeave, readGateAtBoot } from './leave.js';
import { trackRest } from './holds.js';
import {
  askingAgain,
  endWithProcess,
  rearmDueWaits,
  retireProcess,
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
import { within, PLANE_PATIENCE_MS } from '../host/waiting.js';
import { installCommandOwnership } from './commands.js';
import { agentCodeLiesUnder, installTransparentGlobals } from './globals.js';
import { closeBootCall, openBootCall } from '../traces/boot-call.js';
import { installConsoleCapture, installStreamCapture } from '../traces/observe.js';
import { traceSink } from '../traces/sink.js';
import type { TraceSink } from '../traces/trace.js';
import { HOST_AGENT, SEAM } from './seam.js';
import type { CopyNamed, CopyWord } from './seam.js';
import {
  onWord,
  openDesk,
  registerJournal,
  pausePosts,
  resumePosts,
  tellController,
  tellHostJob,
} from './transport.js';
import { processFacts, processIdentity, setProcessFacts, type PlatformMachine } from './facts.js';
import { writeTracePart } from '../traces/delivery.js';
import {
  ownLife,
  resolveTraceFacts,
  retentionMs,
  setOwnLog,
  tracesOf,
  writerNow,
} from './trace-facts.js';
import { entrySaid, forgetEntry, ownEntryKey, sayEntry } from './copy-entry.js';
import {
  arrivingCalls,
  closeCallServer,
  setDocument,
  setTraceFollow,
  setWorkload,
} from './call-server.js';
import type { ServeDocument } from './call-server.js';
import { processReport, workloadOf } from './workload.js';
import { CallLane, ServedUnit } from './units.js';
import { meetTaken, serveRequest } from './serve.js';
import { sweepDeadLogs } from './resume.js';
import { asksLifeWord, serveLifeWord } from './life-words.js';
import type { CallEnvelope } from './envelope.js';
import { CONTROL_FOLDER } from './control.js';
import { drainAdapter } from './drain.js';
import { drainRandomness, installPause, onPause } from './pause.js';
import { LoadMeter } from './load.js';
import { installSnapshotBound, refuseStartOverSnapshot } from './snapshot.js';
import { announceListeners, installListenerObserver } from './listeners.js';
import {
  takeGate,
  takeWord,
  exitFenced,
  installWords,
  readWordsAtBoot,
  watchOwnership,
} from './fence.js';
import { Journal, newerHolderOwns, onUnsureWrite } from './journal.js';
import { serviceOfLog } from './log.js';
import { callEnvelopeOf } from './envelope.js';
import type { Store } from './store.js';
import type { Holding } from './plane.js';
import type { ExecutionModel } from '../models.js';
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
        if (newerHolderOwns(error)) return exitFenced(failureForRecord(error).error);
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
        `${unit.agentId}: the request ${request} was answered in another life; its work here is stopped\n`,
        'info',
      );
      body.end();
    }
  }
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
  /** The private folder of this process. */
  workingDir?: string;
  /** The stable location of the host's control files. */
  versionDir?: string;
  /** The copy's holding, read anew after a pause: `cernanto-agent`'s read of
   * its record. None in a process the plane does not run. */
  holding?: () => Promise<Holding | undefined>;
  /** The host the process runs on, read from its machine at the ask:
   * a resume holds the record to it. None in a process the plane does
   * not run. */
  machineNow?: () => PlatformMachine | undefined;
  /** What answers a request of the world by the OpenAPI document the
   * agent implements, on the copy's own call server. None for an agent
   * that implements none. */
  document?: ServeDocument | undefined;
}

// A copy owns each resource only after acquiring it. Stop activity before
// removing the serving hooks. Finish traces while the store is still open.
// Only a copy that published an entry can announce its departure.
const closeOrder = [
  'children',
  'ownership',
  'words',
  'pause',
  'snapshot',
  'meter',
  'leave',
  'bootCall',
  'server',
  'callbacks',
  'journal',
  'traces',
  'entry',
  'notify',
  'store',
] as const;
type Cleanup = Partial<Record<(typeof closeOrder)[number], Closer>>;
type Source =
  ExecutionModel | (() => Promise<{ agent: ExecutionModel; document?: ServeDocument | undefined }>);

/**
 * Serves the one agent of this process on the store, the agent its
 * facts name. The returned promise resolves once the agent takes its
 * calls.
 */
export async function serveAgent(source: Source, options: ServeOptions): Promise<void> {
  const agentId = processFacts().agentId;
  if (agentId === undefined || agentId === '') {
    throw new CernantoError({
      kind: 'terminal',
      message: 'a served process names its agent in its facts before it serves',
    });
  }
  const end: Cleanup = {};
  const closers = closeOrder.map((name) => () => end[name]?.());
  try {
    await startServing(agentId, source, options, end, closers);
  } catch (error) {
    if (!isDraining()) await closeInOrder(closers);
    throw error;
  }
}

async function startServing(
  agentId: string,
  source: Source,
  options: ServeOptions,
  end: Cleanup,
  closers: Closer[],
): Promise<void> {
  installCommandOwnership(typeof source === 'function');
  end.children = endWithProcess;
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
  agentCodeLiesUnder(options.workingDir);
  const handles = await within('the plane', PLANE_PATIENCE_MS, openStore());
  end.store = closeStore;
  const { agent: definition, document } =
    typeof source === 'function' ? await source() : { agent: source, document: options.document };
  if (!Object.hasOwn(definition, 'mark'))
    throw new Error('the prepared entry has no execution model: ' + agentId);
  installConsoleCapture();
  installStreamCapture();
  for (const stream of [process.stdout, process.stderr]) stream.on('error', () => undefined);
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
      onOverflow: () => {
        kernelSay(agentId + ': trace queue full, dropping oldest records\n', 'stderr');
      },
      own: ownLife,
      writer: writerNow,
      retentionMs,
    });
    end.traces = async () => {
      try {
        await sink.close();
      } finally {
        setTraceFollow(undefined);
      }
    };
    // Before a snapshot is taken, what is counted is formed into numbered
    // saves: the snapshot keeps the number its first life gave each, so a
    // save counts once whichever life sends it.
    flushTraces = () => {
      sink.formSaves();
      return sink.flush();
    };
    setTraceFollow(
      (story, send, done) => sink.follow(story, send, done),
      async (id) => {
        // The first follower can arrive before the first batch. Only
        // the copy holding this call has anything to publish.
        if (tracesOf(agentId) === 'off' || !unit.journal?.takenOf(id)) return false;
        await sink.flush();
        return true;
      },
    );
    setTraceSink(keptBySetting(sink.sink));
  }
  drainRandomness();
  // The lives the traces and the journal are kept under, before the
  // journal opens: the launch's, else the names'.
  await resolveTraceFacts(handles);
  await openDesk();
  const detachServer = onPause({
    prepare: async () => {
      await pausePosts();
      await closeCallServer();
    },
    resume: async () => {
      try {
        await openDesk();
        resumePosts();
      } catch (error) {
        return exitFenced(
          'the call server could not reopen after resume: ' + failureForRecord(error).error,
        );
      }
    },
  });
  end.server = () => {
    detachServer();
    return closeCallServer();
  };
  const version = String(processFacts().versionPort ?? 0);
  const unit = new ServedUnit(agentId, definition);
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
    if (newerHolderOwns(error)) return exitFenced(failureForRecord(error).error);
    throw error;
  }
  unit.journal = journal;
  // The totals name this copy by its life and its log, and a save is
  // numbered by the grant this process owns the log by now.
  setOwnLog(journal.log, () => journal.launch);
  end.journal = registerJournal(journal);
  unit.lane = new CallLane(
    unit.agentId,
    (id) => unit.holdsRequest(id),
    (posted, handed) => {
      const envelope = callEnvelopeOf(handed.body);
      if (envelope === undefined || envelope.request !== handed.id) {
        posted.refuse({
          kind: 'contract-violation',
          message: 'the message ' + handed.id + ' is no call of ' + unit.agentId,
        });
        return;
      }
      if (agentId === HOST_AGENT && asksLifeWord(envelope.function))
        return serveLifeWord(posted, envelope);
      if (otherLife(envelope)) {
        refuseOtherLife(posted, envelope);
        return;
      }
      return unit.program === undefined
        ? serveRequest(unit, posted, envelope)
        : unit.program.arrive(posted, envelope);
    },
  );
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
    const owner = unit.bodies.get(callId);
    if (!owner) {
      word.answer({ done: false });
      return;
    }
    void owner.journal.cancel(callId).then(
      (done) => {
        word.answer({ done });
      },
      () => {
        word.answer({ done: false });
      },
    );
  });
  end.callbacks = () => {
    setDocument(undefined);
    setWorkload(undefined);
    onWord(undefined);
  };
  const load = new LoadMeter(() => callsAtWork() > 0);
  setWorkload((report) => (report ? processReport(unit, load) : workloadOf(unit)));
  setDocument(document);
  const address = await openDesk({ lane: unit.lane, takeGate, takeWord });
  end.entry = forgetEntry;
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
  end.notify = async () => {
    const named = copyNamed();
    if (ownEntryKey() === undefined || named === undefined) return;
    await tellController(SEAM.controller.copyExited, { ...wordOf(named), why: leaving }).catch(
      () => undefined,
    );
  };
  let leaving = 'signal';
  openBootCall(agentId, definition.kind, version);
  end.bootCall = () => {
    closeBootCall(leaving);
  };
  const stopIntake = drainAdapter(unit);
  const shutdown = installGracefulShutdown(stopIntake, closers, {
    signalCode: unit.run?.cutExit ?? 0,
    arriving: () => arrivingCalls() > 0 || unit.starting.size > 0,
  });
  setRetireHook(() => {
    leaving = 'retired';
    shutdown(1);
  });
  end.words = installWords({
    drain: (why, code) => {
      leaving = why;
      shutdown(code);
    },
    word: (word, why) => {
      leaving = `${word} word: ${why}`;
      shutdown(unit.run?.cutExit ?? 0);
    },
  });
  // The copy's own leave: closed, and holding nothing, it writes that
  // it has left and the process ends as on a drain.
  end.leave = installLeave(unit, (why) => {
    leaving = why;
    shutdown(0);
  });
  const endRest = trackRest(unit);
  const versionDir = options.versionDir ?? options.workingDir;
  onWorkBegins(() => {
    load.workBegins();
  });
  // A restored process can have different CPU counters. Never combine
  // readings across a snapshot or count time suspended as a cold step.
  const stopMeterHooks = onPause({
    prepare: () => {
      load.end();
      return Promise.resolve();
    },
    resume: () => {
      load.start();
    },
  });
  end.meter = () => {
    onWorkBegins(undefined);
    stopMeterHooks();
    load.end();
    endRest();
  };
  end.snapshot = installSnapshotBound(unit);
  end.pause = installPause({
    unit,
    holding: options.holding ?? (() => Promise.resolve(undefined)),
    ...(options.machineNow === undefined ? {} : { machineNow: options.machineNow }),
    ...(versionDir === undefined ? {} : { controlDir: join(versionDir, CONTROL_FOLDER) }),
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
    rearmDueWaits,
    markReady: () => {
      sayEntry({ ready: true, resumedAt: wallNowMs() });
    },
    announceListeners,
    identityChanged: (holder, attempt, launch) => {
      setProcessFacts({ ...processFacts(), holder, attempt, launch });
    },
  });
  await readWordsAtBoot();
  const standing = await readGateAtBoot();
  load.configure({
    ...(standing?.stepMs === undefined ? {} : { stepMs: standing.stepMs }),
    ...(standing?.addSteps === undefined ? {} : { addSteps: standing.addSteps }),
    ...(standing?.closeSteps === undefined ? {} : { closeSteps: standing.closeSteps }),
  });
  if (isDraining()) return;
  load.start();
  end.ownership = watchOwnership(journal);
  // The program's loop is the kernel's own, outside any execution. A
  // task, a job or a worker meets every request its log took and never
  // answered, once, at boot.
  if (unit.program !== undefined) void outsideExecution(() => unit.program?.run());
  else {
    outsideExecution(() => {
      for (const taken of journal.state.taken.values()) meetTaken(unit, journal, taken);
    });
    unit.run?.start(unit, journal, version, options.run, (code) => {
      leaving = `run over, exit ${String(code)}`;
      shutdown(code);
    });
  }
  if (!isDraining()) {
    unit.setServing(true);
    sayEntry({ ready: true, address });
  }
  // The dead logs of the service are swept once, when the copy serves:
  // no copy keeps a clock for them, and a dead log stays until a copy
  // of its service next starts.
  setTimeout(() => {
    void sweepDeadLogs(unit).catch((error: unknown) => {
      kernelSay(
        `the sweep of ${unit.agentId}'s dead logs failed: ${failureForRecord(error).error}\n`,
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
