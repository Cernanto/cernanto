// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
// Export only the three public practice inputs, their replies, Purchasing
// calls and billing fields. Do not publish entire traces or assistant logs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [namespace] = process.argv.slice(2);
assert(namespace, 'Supply the local namespace of a completed invoice notebook.');
const read = (...args) =>
  JSON.parse(
    execFileSync('cernanto', ['--context', 'local', ...args, '-n', namespace, '-o', 'json'], {
      encoding: 'utf8',
      maxBuffer: 8000000,
    }),
  );
const agent = 'practice/invoice-intake';
const calls = read('calls', agent, '--limit', '60').reverse();
const result = [];
for (const name of ['paper-207', 'paper-208', 'thames-820']) {
  const input = JSON.parse(
    readFileSync(
      join(import.meta.dirname, '../../../notebooks/data/bills', name + '.json'),
      'utf8',
    ),
  );
  const call = calls.find((c) => c.input?.invoiceNumber === input.invoiceNumber);
  assert(call, 'Run the loop first on ' + name);
  assert.deepEqual(call.input, input);
  const trace = read('trace', call.callId, '--raw');
  const raw = trace.filter((t) => t.kind === 'agent-call');
  const starts = new Map(
    trace.filter((t) => t.kind === 'begin' && t.of === 'call').map((t) => [t.seq, t]),
  );
  const response = raw.find(
    (t) => t.target === 'cernanto/loop' && t.result?.reply?.outcome === 'answer',
  )?.result;
  assert(response && response.sessions.length === 1, 'Expected one complete assistant session');
  const [{ model, inputTokens, outputTokens, costUsd }] = response.sessions;
  assert.equal(model, 'claude-sonnet-5-6');
  assert([inputTokens, outputTokens, costUsd].every(Number.isFinite));
  const { decision, ledgerEntryId } = response.reply.answer;
  assert.deepEqual({ decision, ledgerEntryId }, call.answer);
  const steps = raw
    .filter((t) => t.target === 'examples/sandbox/purchasing')
    .map((t) => {
      const params = {
        purchaseOrder: [input.purchaseOrderId],
        vendor: [input.supplierId],
        ledgerEntries: [],
        postInvoice: [
          input.supplierId,
          input.invoiceNumber,
          input.total,
          input.currency,
          input.purchaseOrderId,
        ],
      }[t.function];
      assert(params, 'Unexpected Purchasing action');
      assert.deepEqual(
        params,
        t.args === undefined ? [] : typeof t.args === 'string' ? [t.args] : Object.values(t.args),
      );
      if (t.function === 'postInvoice') assert.equal(t.result.entryId, ledgerEntryId);
      const begin = starts.get(t.seq);
      assert(begin && begin.target === t.target && begin.function === t.function);
      const offsetMs = Date.parse(begin.at) - Date.parse(call.at);
      assert(offsetMs >= 0 && offsetMs <= call.durationMs);
      return { fn: t.function, args: params, offsetMs };
    })
    .sort((a, b) => a.offsetMs - b.offsetMs);
  result.push({
    at: call.at,
    model,
    input,
    steps,
    answer: { decision, ledgerEntryId },
    durationMs: call.durationMs,
    inputTokens,
    outputTokens,
    costUsd,
  });
}
console.log(JSON.stringify(result, null, 2));
