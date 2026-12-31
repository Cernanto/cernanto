// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import calls from '../../../agents/examples/comparison/invoice-intake/replay.json';
import type { Run } from './model.js';
import { fields, unsupported } from './model.js';

export const invoiceLoop = 'examples/workflows/invoice-intake';

// A matching number alone is not evidence of a recorded model answer.
// Never reuse the posting request if even one input has changed.
export function invoiceRecording(run: Run) {
  const input = fields(run.input);
  const recording = calls.find(
    ({ input: original }) =>
      Object.keys(original).length === Object.keys(input).length &&
      Object.entries(original).every(([name, value]) => input[name] === value),
  );
  if (!recording)
    unsupported(
      'replaying a different invoice. Use one of the three original bills or run the task',
    );
  return recording;
}

// Standard Sonnet 5.6 prices per million tokens. The provider-reported
// amount is kept separately, since it includes prompt cache effects.
export function invoiceCost(row: (typeof calls)[number]) {
  return (2 * row.inputTokens + 10 * row.outputTokens) / 1_000_000;
}
