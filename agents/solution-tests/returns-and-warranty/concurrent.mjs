// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { openShop, shop, simulation } from './workspace.mjs';

// Hold both calls immediately before the order system reserves the
// unit. Neither caller has yet seen the other's reservation.
const { namespace, call, stage, recent, attempts } = await openShop({
  label: 'concurrent',
  comparison: true,
  withReader: false,
});
const controls = simulation + 'controls';
const orders = simulation + 'orders';
const payments = simulation + 'payments';
const unit = 'A-1101-2';
const payment = 'pay_9101';
const gate = { run: 'acme', name: 'reserve-' + unit };
const charge = () => call(payments, 'showPayment', payment);
const reservation = () => call(orders, 'getReservation', unit);
const submit = () =>
  call(shop + 'returns', 'resolveReturn', {
    request: {
      customer: 'customer-1101',
      order: 'A-1101',
      message: 'Please refund return 44.',
      reading: { category: 'new-return', returnReference: '44' },
    },
  });

assert.equal((await charge()).refundedCents, 0);
assert.equal(await reservation(), null);
await stage('payments', payment, 'lost-reply');
await stage('payments', payment, 'hide-lookup');
await call(controls, 'armPause', gate);
const requests = Promise.allSettled([submit(), submit()]);
try {
  const deadline = Date.now() + 22000;
  for (;;) {
    const waiting = (await recent(controls)).filter(
      (row) =>
        row.callerAgentId === orders &&
        row.function === 'passPause' &&
        row.status === 'running' &&
        row.input.name === gate.name,
    );
    if (new Set(waiting.map((row) => row.parentCallId)).size === 2) break;
    if (Date.now() >= deadline) throw new Error('Both requests did not reach the reservation');
    await delay(200);
  }
  console.log('Both copies of the same request are waiting to reserve return 44.');
} finally {
  assert.equal(await call(controls, 'releasePause', gate), 2);
}
for (const result of await requests) {
  if (result.status === 'rejected') throw result.reason;
  assert.equal(result.value.decision, 'pending');
}
const paid = await charge();
assert.equal(paid.refunds.length, 1);
assert.equal(paid.refundedCents, 2400);
assert.equal((await reservation()).status, 'pending');
console.log('The payment service paid €24 once. The shop still lacks the receipt.');

// The payment service would allow a second €24 debit against this
// €54 charge once its temporary duplicate protection has expired.
await stage('payments', payment, 'expire-key');
await stage('payments', payment, 'restore-lookup');
const recovered = await submit();
const since = Date.now();
const final = await charge();
const saved = await reservation();
assert.equal(saved.status, 'completed');
assert.equal(recovered.receipt, paid.refunds[0].receipt);
assert.equal(saved.receipt.reference, recovered.receipt);
assert.deepEqual(final.refunds, paid.refunds);
assert.equal(await call(orders, 'getReservation', 'A-1101-1'), null);
const writes = await attempts(since);
assert.equal(writes.filter((row) => row.operation === 'reserveRemedy').length, 2);
assert.equal(writes.filter((row) => row.operation === 'refund').length, 1);
assert.equal(writes.filter((row) => row.operation === 'recordReceipt').length, 1);
console.log('Two reservation attempts, one refund attempt, one recovered receipt.', namespace);
