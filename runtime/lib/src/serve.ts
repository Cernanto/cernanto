// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Entry points for the materializer, platform code and test fixtures.
// A prepared version starts through its own linked runtime-lib/start.
export { serveAgent } from './kernel/boot.js';
export { DEFAULT_SEAM, processFacts, setProcessFacts } from './kernel/facts.js';
export { leftOutOn, planeFit, storeKindOfPlace } from './kernel/fit.js';
export { deployedAgent, entryOfAgent } from './kernel/agents-record.js';
export { DEFAULT_NAMESPACE, PLATFORM_NAMESPACE, SEAM, compatiblePins } from './kernel/seam.js';
export type { AgentEntry, InterfaceStamp, LoopEntry, SeamFunction } from './kernel/seam.js';
export { machineCall } from './language/serving.js';
export { openStore, putDownStore } from './kernel/connection.js';

export { agentOfWholeId, boundedName, wholeIdOf } from './language/naming.js';
