// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { functionTable, type Exports } from './language/core.js';
import type { ExecutionModel } from './models.js';
import { ProgramUnit } from './kernel/program.js';

export function service(functions: Exports): ExecutionModel {
  return {
    kind: 'service',
    functions: functionTable(functions),
    commands: false,
    mark: 'snapshot',
    program: (unit) => new ProgramUnit(unit),
  };
}
