// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The materialized entry chooses how a copy runs. Only the models that
// own a program need the service or worker implementations.
import {
  functionTable,
  type Definition,
  type Exports,
  type FunctionTable,
} from './language/core.js';
import { deadJobWords } from './kernel/log.js';
import type { ServedUnit } from './kernel/units.js';
import type { ProgramUnit } from './kernel/program.js';
import type { WorkerRun } from './kernel/worker.js';

export interface ExecutionModel extends Definition<FunctionTable> {
  /** Without a snapshot, a mark is safe when the model permits it. */
  readonly mark: 'empty' | 'always' | 'snapshot';
  readonly commands: boolean;
  /** A live body cannot replay after interruption. */
  readonly interrupted?: (agent: string, fn: string, id: string) => string;
  readonly program?: (unit: ServedUnit) => ProgramUnit;
  readonly run?: () => WorkerRun;
}

export function task(functions: Exports): ExecutionModel {
  return { kind: 'task', functions: functionTable(functions), commands: true, mark: 'empty' };
}

export function job(functions: Exports): ExecutionModel {
  return {
    kind: 'job',
    functions: functionTable(functions),
    commands: true,
    mark: 'always',
    interrupted: deadJobWords,
  };
}

// Linked code inherits the calling execution. A module run by itself
// is materialized with a service entry instead.
export function linkedModule(functions: Exports): ExecutionModel {
  return { ...task(functions), kind: 'module' };
}
