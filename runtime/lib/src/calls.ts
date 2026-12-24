// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The emission vocabulary: the wire and link family only
// compiler-emitted files (the generated modules under dist/agents,
// dist/mcp, dist/openapi) and the platform's hand-written module twins
// import. Coding assistant-written code reaches every dependency through its
// generated module, and the determinism gate refuses any runtime import
// in hand-written files.
export { boundImplementor, boundInterface, call, linkedCall, stub } from './language/core.js';
export { reviveWire } from './language/shapes.js';
export type { WireShape } from './language/shapes.js';
export { linkedFunction } from './language/linked.js';
// The body of a loop agent, for the module the materialize writes in
// place of an agent's own code where a package holds none.
export { loopBody } from './language/loop.js';
export type { LoopBodyInput, LoopHeld, LoopModule } from './language/loop.js';
// The two forms of an agent's name, for the emitted os module: the two
// values an agent's code holds and the whole id the store keeps.
export { agentOfWholeId, wholeIdOf } from './language/naming.js';
export { agentInput } from './kernel/globals.js';
