// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The machine's gate: what boots and serves agents, for `cernanto-agent`, the
// fixtures, the emitted serve entry and the plane's agents.
export { serveAgent } from './kernel/boot.js';
export { DEFAULT_SEAM, LEASE_MS, processFacts, setProcessFacts } from './kernel/facts.js';
export { leftOutOn, planeFit, storeKindOfPlace } from './kernel/fit.js';
// The seam, what the runtime knows of the platform: what the process
// package takes of it.
export { deployedAgent, entryOfAgent } from './kernel/agents-record.js';
export {
  AGENTS_RECORD,
  DEFAULT_NAMESPACE,
  HOST_AGENT,
  HOST_PORT,
  PLATFORM_NAMESPACE,
  SEAM,
  compatiblePins,
} from './kernel/seam.js';
export type {
  AgentEntry,
  InterfaceStamp,
  LoopEntry,
  ReadsOf,
  SeamFunction,
  SendsOf,
} from './kernel/seam.js';
export {
  copiesOnHost,
  issueLaunch,
  lifeOnPlane,
  readHolding,
  updateRecord,
  withPlane,
} from './kernel/plane.js';
export { agentOfCopy } from './kernel/copy-record.js';
export type { CopyRead } from './kernel/copy-record.js';
export { COPY_ROADS } from './kernel/seam.js';
export type { Holding } from './kernel/plane.js';
export { ownEntry, ownEntryKey } from './kernel/copy-entry.js';
export type { CopyEntry } from './kernel/copy-entry.js';
export { readWords } from './kernel/fence.js';
export type { Watched, Word } from './kernel/fence.js';
export type { ProcessFacts, SeamFacts } from './kernel/facts.js';
export { hostCall, machineCall } from './language/serving.js';
// The words a hand-written agent of the proofs reaches by this road
// and never by the map an agent sees: the attempt and the cancel
// signal the emitted os module does not render.
export { attemptId, callSignal } from './language/core.js';
export { closeStore, openStore, putDownStore, planeStore } from './kernel/connection.js';
export type { ServeOptions } from './kernel/boot.js';
export { prepare, resume } from './kernel/pause.js';
export type { Served } from './kernel/served.js';
export { journalSince } from './kernel/served.js';
export type { Journal } from './kernel/journal.js';
export type { ServedUnit } from './kernel/units.js';

export { traceRecordSchema } from './traces/trace.js';
export { installCommandOwnership } from './kernel/commands.js';
export { installTransparentGlobals } from './kernel/globals.js';
export type { TraceRecord } from './traces/trace.js';
export { installListenerObserver, learnPortSharing, listenersSeen } from './kernel/listeners.js';
export type { ListenerFact } from './kernel/listeners.js';
export type { Logs, Records, Store } from './kernel/store.js';
export { openFilesStore } from './kernel/store/files/index.js';
export { copyKey } from './kernel/store.js';
export { logNameOf } from './kernel/log.js';
export {
  agentOfWholeId,
  boundedName,
  isWholeId,
  idInAFileName,
  nameInAFile,
  serviceNameOf,
  wholeIdOf,
} from './language/naming.js';
