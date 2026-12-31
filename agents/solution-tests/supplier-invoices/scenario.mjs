// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDemo } from '../workspace.mjs';

const shared = 'solutions/shared/';
const local = 'solutions/supplier-invoices/';
const erp = shared + 'purchasing';
const inbox = shared + 'inbox';
export { inbox as mailProvider };
const chat = shared + 'chat';
const desk = local + 'desk';
const ordinary = process.argv.includes('--ordinary');
const reader = local + 'scripted-reader';
export const demo = await openDemo('invoice', [
  erp,
  shared + 'ledger',
  inbox,
  chat,
  desk,
  reader,
  shared + 'bank',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, namespace }) {
  const folder = new URL('../../solutions/supplier-invoices/samples/', import.meta.url);
  const messages = JSON.parse(readFileSync(new URL('messages.json', folder), 'utf8'));
  async function deliver(number, reference) {
    const msg = messages.find((m) => m.number === number && m.file);
    assert.ok(msg, 'Missing bill ' + number);
    const file = new URL(msg.file, folder);
    const received = await call(
      inbox,
      'receiveDocument',
      {
        mailbox: 'billing',
        reference,
        sender: msg.sender,
        subject: msg.subject,
        text: msg.body,
        filename: msg.file,
      },
      { file },
    );
    assert.equal(received, reference);
    const mail = await call(inbox, 'readMail', { mailbox: 'billing', messageRef: reference });
    assert.equal(mail.attachments[0].name, msg.file);
    assert.deepEqual(Buffer.from(mail.attachments[0].bytes, 'base64'), readFileSync(file));
    const result = await call(desk, 'handleBillingMessage', { messageRef: reference });
    const actual = await call(erp, 'getOrderEvidence', 'PO-1043');
    const left = actual.lines[0].remainingUnits;
    console.log({ number, result, left, allocations: actual.allocations.length });
    return { result, left };
  }

  const first = await deliver('A', 'bill-a');
  if (ordinary) {
    console.log('Ordinary reading. Compare the posted units to the original 60-bag PDF.');
    assert.equal(first.result.outcome, 'posted');
    assert.equal(first.left, 0);
  } else {
    assert.equal(first.result.computedTotalCents, 85500);
    assert.equal(first.result.printedTotalCents, 171000);
    assert.equal(first.left, 60);
    assert.equal(first.result.outcome, 'held');
    const partial = await deliver('H', 'bill-h');
    assert.equal(partial.result.outcome, 'posted');
    assert.equal(partial.left, 30);
    const repeat = await deliver('H', 'resend-h');
    assert.equal(repeat.result.outcome, 'duplicate');
    assert.equal(repeat.left, 30);
    const excess = await deliver('B', 'bill-b');
    assert.equal(excess.left, 30);
    assert.notEqual(excess.result.outcome, 'posted');
  }
  const original = await call(erp, 'getOrderEvidence', 'PO-1057');
  const credit = await deliver('C-4411', 'credit-in-letter');
  const corrected = await call(erp, 'getOrderEvidence', 'PO-1057');
  const reversed = (e) => e.reversals.reduce((n, r) => n + r.units, 0);
  assert.equal(reversed(corrected) - reversed(original), 20);
  assert.equal(credit.result.printedTotalCents, 57000);
  assert.equal(credit.result.outcome, 'posted');
  assert.ok(credit.result.postingReference);
  const repeatedCredit = await deliver('C-4411', 'credit-in-letter-again');
  assert.equal(repeatedCredit.result.outcome, 'duplicate');
  assert.equal(repeatedCredit.result.postingReference, credit.result.postingReference);
  const replay = await call(erp, 'getOrderEvidence', 'PO-1057');
  assert.deepEqual(replay.reversals, corrected.reversals);
  console.log('Original:', new URL('A.pdf', folder).pathname);
  console.log('Decisions: cernanto calls -n ' + namespace + ' ' + desk);
}
