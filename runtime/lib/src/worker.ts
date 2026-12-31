// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import type { ExecutionModel } from './models.js';
import { functionTable, type AgentFunction } from './language/core.js';
import { WorkerRun } from './kernel/worker.js';

export function worker(run: AgentFunction): ExecutionModel {
  return {
    kind: 'worker',
    functions: functionTable({ run }),
    commands: false,
    mark: 'snapshot',
    run: () => new WorkerRun(),
  };
}
