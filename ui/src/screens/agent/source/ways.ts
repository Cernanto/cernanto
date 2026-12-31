// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { CompileKind, CompileSwitches } from '../../../state/compiles.js';

/** A deployment option and the compiler settings it enables. */
export interface DeployWay {
  word: string;
  hint: string;
  kind: CompileKind;
  switches: CompileSwitches;
}

/** Offer the same deployment options below a draft and in the menu for the deployed source. */
export const DEPLOY_WAYS: readonly DeployWay[] = [
  {
    word: 'Deploy without tests',
    hint: 'Skip live verification',
    kind: 'deploy',
    switches: { noVerify: true },
  },
  {
    word: 'Compile only',
    hint: 'Create the package without deploying it',
    kind: 'compile',
    switches: {},
  },
  {
    word: 'Recompile from source',
    hint: 'Ignore the previous compile',
    kind: 'deploy',
    switches: { recompile: true },
  },
  {
    word: 'Generate a new contract',
    hint: 'Recompile dependent agents if the new contract breaks compatibility',
    kind: 'deploy',
    switches: { newContract: true },
  },
  {
    word: 'Stop at the first failed test run',
    hint: 'Skip diagnosis and automatic fixes',
    kind: 'deploy',
    switches: { failFast: true },
  },
];
