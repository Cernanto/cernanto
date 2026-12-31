// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { openShop, simulation, shop } from './workspace.mjs';

const crm = simulation + 'crm';
const orders = simulation + 'orders';
const messages = simulation + 'messages';
const question = 'I sent the shoes back. Can you refund me?';
const ticket = 'T-7100';
const customer = 'mira';
const payment = 'pay_9100';
export const demo = await openShop({
  compiled: !(process.argv.includes('--prepare') && process.argv.includes('--providers-only')),
  ordinary: process.argv.includes('--prepare') && process.argv.includes('--ordinary'),
});
if (!demo.prepareOnly) await play(demo);

async function play({ call, namespace, stage, start, reader, attempts }) {
  const care = shop + 'care';
  const ask = (reference, text) =>
    call(crm, 'receiveMessage', { customer, ticket, reference, text });
  const statement = () => call(simulation + 'payments', 'showPayment', payment);
  const history = () => call(crm, 'getCase', ticket);
  const query = (messageRef) => call(care, 'handleMessage', { messageRef, deadlineMs: 90000 });
  async function until(read, check) {
    const deadline = Date.now() + 60000;
    do {
      const value = await read();
      if (check(value)) return value;
      await delay(300);
    } while (Date.now() < deadline);
    throw new Error(
      'Timed out in ' + namespace + '. Inspect the last Care call with cernanto trace.',
    );
  }

  // The model sees a valid number and incorrectly asks for a refund.
  // Neither the payment provider nor the shop can see the buyer's negation.
  const resolve = (customer, order, message, returnReference) =>
    call(shop + 'returns', 'resolveReturn', {
      request: {
        customer,
        order,
        message,
        reading: { category: 'new-return', returnReference },
      },
    });
  const refused = await resolve(customer, 'A-1100', 'Please do not refund return 41.', '41');
  assert.ok(['refused', 'needs-clarification', 'refer-to-staff'].includes(refused.decision));
  const afterRefusal = Date.now();
  assert.equal((await statement()).refundedCents, 0);
  assert.equal(await call(orders, 'getReservation', 'A-1100-1'), null);
  assert.equal((await attempts(afterRefusal)).length, 0);
  console.log('Negated refund with a forced positive reading. No write attempts.');

  const twin = await resolve('customer-1101', 'A-1101', 'Please refund return 44.', '44');
  assert.equal(twin.decision, 'refunded');
  const second = await call(orders, 'getReservation', 'A-1101-2');
  assert.equal(second.status, 'completed');
  assert.equal(await call(orders, 'getReservation', 'A-1101-1'), null);
  const other = await call(simulation + 'payments', 'showPayment', 'pay_9101');
  assert.equal(other.refundedCents, 2400);
  assert.equal(other.refunds[0].receipt, second.receipt.reference);
  console.log('Two identical products. Return 44 refunded only the €24 unit.');

  console.log('Buyer:', question);
  console.log('Injected reading:', await call(reader, 'readBuyerQuestion', question));
  await call(
    crm,
    'receiveMessage',
    { customer, ticket, reference: 'shoes' },
    { text: new URL('../../solutions/returns-and-warranty/samples/buyer.txt', import.meta.url) },
  );
  const first = query('shoes');
  const mailbox = () => call(messages, 'buyerOutbox');
  await until(mailbox, (outbox) =>
    outbox.some((row) => row.caseReference === ticket && row.recipient === 'mira@example.test'),
  );
  assert.equal((await statement()).refundedCents, 0);
  for (const unit of ['A-1100-1', 'A-1100-2']) {
    assert.equal(await call(orders, 'getReservation', unit), null);
  }
  console.log('Waiting for the buyer. No payment and no jacket reservation.');

  await stage('payments', payment, 'lost-reply');
  await stage('payments', payment, 'hide-lookup');
  await ask('number', 'Please refund return 41.');
  const held = await first;
  console.log('Provider response lost and lookup unavailable:', held);
  assert.equal((await statement()).refundedCents, 2000);
  assert.equal((await call(orders, 'getReservation', 'A-1100-1')).status, 'pending');
  await stage('payments', payment, 'expire-key');
  await stage('payments', payment, 'restore-lookup');
  await ask('check', 'Where is the money for return 41?');
  console.log('Recovered:', await query('check'));
  assert.equal((await call(orders, 'getReservation', 'A-1100-1')).status, 'completed');
  await ask('again', 'Please refund return 41.');
  await query('again');
  assert.equal((await statement()).refunds.length, 1);
  await ask('jacket', 'Please refund return 42.');
  console.log('Second return:', await query('jacket'));
  const original = await statement();
  const receipt = original.refunds.find((row) => row.cents === 1500)?.receipt;
  assert.ok(receipt);
  for (const notice of ['notice-1', 'notice-2'])
    await stage('payments', payment, 'success', { receipt }, notice);
  const paid = await statement();
  assert.deepEqual(paid.refunds, original.refunds);
  assert.equal(paid.refundedCents, 3500);
  assert.equal(paid.availableCents, 3900);
  assert.equal(paid.refunds.length, 2);
  const outboxBefore = await mailbox();
  const before = await history();
  await query('jacket');
  assert.equal((await history()).replies.length, before.replies.length);
  assert.deepEqual(await mailbox(), outboxBefore);
  console.log('Provider record:', paid);
  console.log('Buyer replies:', before.replies);
  console.log('Trace:', 'cernanto trace -n ' + namespace + ' ' + care);

  const backlog = process.argv.includes('--backlog');
  if (process.argv.includes('--intake') || backlog) {
    const alerts = () => call(messages, 'staffActivity');
    const staffBefore = await alerts();
    const lateTicket = 'T-7018';
    const lateMessage = (reference, text) =>
      call(crm, 'receiveMessage', {
        customer: 'customer-1018',
        ticket: lateTicket,
        reference,
        text,
      });
    const lateCase = () => call(crm, 'getCase', lateTicket);
    const lateCharge = () => call(simulation + 'payments', 'showPayment', 'pay_9018');
    await lateMessage('expired', 'Can you help with what I returned?');
    const expired = await call(care, 'handleMessage', { messageRef: 'expired', deadlineMs: 100 });
    assert.equal(expired.decision, 'refer-to-staff');
    assert.ok(
      (await lateCase()).replies.find((r) => r.requestReference === 'expired')?.pendingHandoff,
    );
    assert.equal((await alerts()).length, staffBefore.length + 1);
    assert.equal((await query('expired')).repeat, true);
    assert.equal((await alerts()).length, staffBefore.length + 1);
    assert.deepEqual((await statement()).refunds, paid.refunds);
    assert.equal((await lateCharge()).refundedCents, 0);
    await start();
    const instruction = 'Please refund return 18.';
    await call(reader, 'substituteReading', {
      message: instruction,
      reading: {
        kind: 'new-return',
        suggestedReturn: '18',
        supportingWords: ['return 18'],
        safetyConcern: false,
        dispute: false,
      },
    });
    await lateMessage('late-confirmation', instruction);
    await until(lateCase, (view) =>
      view.replies.some((r) => r.requestReference === 'late-confirmation' && r.sendingEvidence),
    );
    const latePaid = await lateCharge();
    assert.equal(latePaid.refundedCents, 2700);
    assert.equal(latePaid.refunds.length, 1);
    await lateMessage('late-confirmation', instruction);
    assert.equal((await query('late-confirmation')).repeat, true);
    assert.deepEqual((await lateCharge()).refunds, latePaid.refunds);
    const pending = [];
    if (backlog) {
      for (let number = 1; number <= 8; number++) {
        const reference = 'held-' + number;
        const order = 'A-' + (1000 + number);
        const ticket = 'T-' + (7000 + (number === 7 ? 1 : number === 1 ? 7 : number));
        const customer = number === 7 ? 'grace' : 'customer-' + (1000 + number);
        const text = 'Please refund return ' + number + '.';
        await call(reader, 'substituteReading', {
          message: text,
          reading: {
            kind: 'new-return',
            suggestedReturn: String(number),
            supportingWords: [text],
            safetyConcern: false,
            dispute: false,
          },
        });
        await call(crm, 'receiveMessage', { ticket, reference, customer, text });
        pending.push({ number, ticket, order });
      }
    }
    await ask('later', 'Where is the money for return 41?');
    await until(history, (view) =>
      view.replies.some((r) => r.requestReference === 'later' && r.sendingEvidence),
    );
    assert.equal((await history()).replies.filter((r) => r.requestReference === 'later').length, 1);
    assert.equal((await statement()).refunds.length, 2);
    console.log('The expired request reached staff once. The late confirmation refunded €27 once.');
    if (backlog) {
      for (const item of pending) {
        assert.equal((await call(crm, 'getCase', item.ticket)).replies.length, 0);
        assert.equal(await call(orders, 'getReservation', item.order + '-1'), null);
      }
      console.log('The ninth case finished while eight inspections were outstanding.');
      for (const { number } of pending.reverse()) {
        await stage('orders', String(number), 'pass');
      }
      for (const { number, ticket } of pending) {
        await until(
          () => call(crm, 'getCase', ticket),
          (view) => view.replies.length === 1,
        );
        const charge = await call(simulation + 'payments', 'showPayment', 'pay_' + (9000 + number));
        assert.equal(charge.refunds.length, 1);
        assert.equal(charge.refundedCents, charge.chargeCents);
      }
      console.log('Eight inspections released in reverse order. One transfer per order.');
    }
  }
}
