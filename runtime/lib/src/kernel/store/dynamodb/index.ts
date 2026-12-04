// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The cloud store, `dynamodb-s3`: the journals, the records and the
// traces in one DynamoDB table, what is too large for an item in one S3
// bucket. Nothing above the seam knows which store it speaks.

import type { Logs, Store } from '../../store.js';
import { DynamoLogs } from './logs.js';
import { DynamoRecords } from './records.js';
import { PlaneTable } from './table.js';
import type { DynamoStoreOptions } from './table.js';
import { DynamoTraces } from './traces.js';

export type { DynamoStoreOptions } from './table.js';

/** How long one removal ask of a life's logs works. */
const REMOVAL_BUDGET_MS = 20_000;

/** Opens the cloud store on a table and a bucket. */
export function openDynamoStore(options: DynamoStoreOptions): Store {
  const table = new PlaneTable(options);
  const records = new DynamoRecords(table);
  const traces = new DynamoTraces(table);
  const logs = new Map<string, DynamoLogs>();
  const logsOf = (service: string, life: string): DynamoLogs => {
    let held = logs.get(life);
    if (held === undefined) {
      held = new DynamoLogs(table, service, life);
      logs.set(life, held);
    }
    return held;
  };
  return {
    logsOf: (service, life): Logs => logsOf(service, life),
    records,
    traces,
    // The record is the gate on the servers: a life keeps nothing before
    // it is named.
    beginLife: () => Promise.resolve(),
    removeLife: async (service, life) => {
      // The journal's logs first, each head before its rows, then the
      // traces once their wait has passed.
      if (!(await logsOf(service, life).removeAll(REMOVAL_BUDGET_MS))) return false;
      return traces.remove(life);
    },
    close: () => {
      table.close();
      return Promise.resolve();
    },
  };
}
