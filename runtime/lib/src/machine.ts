// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Machine operations used by the executable, materializer and tests.
// Host management stays inside the library.
export {
  answerOf,
  endRecorded,
  endRecordedAll,
  measured,
  present,
  sample,
} from './kernel/process-adapter.js';
export type { EndAsk, Recorded } from './kernel/process-adapter.js';
export { execute, npmCommand } from './kernel/programs.js';
export { CHILD_ENVIRONMENT_NAMES, setUnder } from './kernel/child-environment.js';
export { linkFile, linkFolder } from './kernel/links.js';
export { makeToolbox } from './kernel/toolbox.js';
export { wallElapsedMs } from './kernel/clock.js';
// `cernanto-agent`'s words about the machine, as the seam says them.
export { MACHINE_WORDS } from './kernel/seam.js';
export type { EndOfMany, EndOutcome, ToolboxAnswer } from './kernel/seam.js';
