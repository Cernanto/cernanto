// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The package's root is the agent language: the words the emitted os
// module re-exports and an agent's code writes. The wire and link
// family lives behind ./calls (emitted files and module twins); the
// machine behind ./serve (`cernanto-agent`, the fixtures, the plane); ./tests,
// ./mcp and ./openapi carry their own surfaces. The root exports what
// an agent may use, and nothing an agent cannot.

export {
  agentId,
  digest,
  composition,
  storeUrl,
  caller,
  callId,
  callNamed as call,
  cancel,
  usage,
  secretFunction,
} from './language/core.js';
export type { AgentFunction, Definition, CallAnswer } from './language/core.js';
export { reviveWire, wiredFunction } from './language/shapes.js';
export type { WireShape } from './language/shapes.js';
// A transient operation may retry. An exception that escapes a
// function is the final answer to that call, whatever kind it carries.
export { CernantoError, isCernantoError } from './language/errors.js';
export type { ErrorKind, ErrorEnvelope } from './language/errors.js';

export { operation } from './language/operation.js';
export type { OperationValue } from './language/operation.js';
