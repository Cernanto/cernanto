// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { durableBackend, liveAttempt } from '../kernel/durable-backend.js';
import type { OperationAttempt, OperationMode } from '../kernel/durable-backend.js';
import {
  currentExecution,
  liveActive,
  runWithExecution,
  sameShapeOrEnd,
} from '../kernel/execution.js';
import { RECORDING_SHAPE } from '../kernel/facts.js';
import { encodeJson } from '../kernel/json.js';
import { CernantoError } from './errors.js';

export type OperationValue =
  | null
  | boolean
  | number
  | string
  | readonly OperationValue[]
  | { readonly [key: string]: OperationValue };

const resultSchema = z.json();

/** A module opts into recording its external work as one operation.
 * The caller owns the journal. The provider owns the result and the
 * recovery of an incomplete write. */
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- A successful write can return Promise<void>.
export async function operation<I, T extends OperationValue | void>(
  mode: OperationMode | 'local',
  input: I,
  run: (input: I, attempt: OperationAttempt) => Promise<T>,
): Promise<T> {
  const execution = currentExecution();
  execution?.owner?.assertActive();
  // The live backend used inside a recorded callback is not a live job.
  if (liveActive())
    throw new CernantoError({
      kind: 'terminal',
      message: 'a recorded operation cannot start a nested operation',
    });
  const execute = async (value: I, attempt: OperationAttempt): Promise<T> => {
    const result = await run(value, attempt);
    // Also guard JavaScript callers and values read from external systems.
    if (result === undefined) return result;
    const checked = resultSchema.safeParse(result);
    if (!checked.success)
      throw new CernantoError({
        kind: 'terminal',
        message: 'an operation must return a JSON value or void',
      });
    return checked.data as T;
  };
  if (!execution?.backend.journaled) return execute(structuredClone(input), liveAttempt);
  const { linked, context, owner, backend } = execution;
  if (!linked)
    throw new CernantoError({
      kind: 'terminal',
      message: 'an operation needs a linked module call',
    });
  if (mode === 'local')
    throw new CernantoError({
      kind: 'terminal',
      message: `${linked.name} uses a machine-local file. Use a live job for file transfers.`,
    });
  sameShapeOrEnd('a linked operation', RECORDING_SHAPE);
  // Snapshot before the first await. Give each attempt its own copy, so
  // neither the caller nor a failed attempt can change a later dispatch.
  const snapshot = structuredClone(input);
  const digest = createHash('sha256')
    .update(mode)
    .update(encodeJson([snapshot]))
    .digest('hex');
  const label = `${context.agentId}/${linked.name}#${digest}`;
  // Calls made by the provider (such as configuration lookups) and its
  // timers execute live. Only the outer operation belongs to this WAL.
  return backend.lane(
    label,
    (attempt) => {
      const live = durableBackend({ context: linked.host, signal: owner?.signal });
      return runWithExecution({ ...execution, backend: live }, () =>
        execute(structuredClone(snapshot), attempt),
      );
    },
    mode,
  );
}
