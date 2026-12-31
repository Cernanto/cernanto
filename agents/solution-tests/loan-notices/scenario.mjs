// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { openDemo } from '../workspace.mjs';

const p = 'solutions/loan-notices/';
const desk = p + 'desk';
const lender = p + 'loans';
const register = p + 'notice-register';
const bank = p + 'bank';
const cash = p + 'cash';
const reader = p + 'scripted-reader';
const run = 'alder',
  facility = 'L-1';
export const demo = await openDemo('loans', [
  lender,
  desk,
  reader,
  cash,
  register,
  bank,
  p + 'mail',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, namespace }) {
  const due = () => new Date(Date.now() + 5000).toISOString();
  const read = (delivery) => call(desk, 'processDelivery', { delivery, deadline: due() });
  const stage = (system, record, action, reference, detail) =>
    call('solutions/shared/controls', 'stageEvent', {
      run,
      system,
      record,
      action,
      reference,
      detail,
    });
  const entries = () => call(lender, 'listLenderEntries', facility);
  const open = () => call(register, 'unresolved', facility);
  const net = (rows) => rows.reduce((sum, row) => sum + row.amount, 0);
  for (const id of ['EN-1', 'EN-2', 'EN-4']) {
    const result = await read(id);
    console.log(id, result);
  }
  const before = await entries();
  assert.equal(before.length, 2);
  assert.equal(net(before), 20000);
  assert.equal((await open()).length, 2);
  await stage('reader', 'C1', 'swap', 'wrong-original');
  const correction = await call(
    p + 'mail',
    'uploadNotice',
    { delivery: 'UPLOAD-C1' },
    { text: new URL('../../solutions/loan-notices/samples/correction.txt', import.meta.url) },
  );
  const wrong = await read(correction);
  console.log('Proposed R1 against an R2 original:', wrong);
  assert.ok(wrong.referrals.length);
  assert.deepEqual(await entries(), before);
  const ambiguous = await read('EN-5');
  assert.ok(ambiguous.referrals.length);
  assert.deepEqual(await entries(), before);
  await stage('loans', facility, 'lost-reply', 'lose-correction');
  const right = await read(correction);
  console.log('Original R2, reply lost:', right);
  assert.equal(right.bookings[0]?.action, 'reconciled');
  const corrected = await entries();
  const pending = await open();
  assert.deepEqual(pending.map((n) => n.reference).sort(), ['C1', 'R1']);
  assert.equal(pending.find((n) => n.reference === 'C1').corrects, 'R2');
  assert.equal(net(corrected), 18000);
  assert.equal(corrected.length, 4);
  assert.equal(
    corrected.filter((e) => e.reversesReference === 'R2' && e.amount === -10000).length,
    1,
  );
  assert.equal(
    corrected.filter((e) => e.replacesReference === 'R2' && e.amount === 8000).length,
    1,
  );
  assert.deepEqual(
    corrected.find((e) => e.transactionReference === 'R1'),
    before.find((e) => e.transactionReference === 'R1'),
  );
  await read(correction);
  assert.deepEqual(await entries(), corrected);
  assert.deepEqual(await open(), pending);
  console.table(
    corrected.map(({ transactionReference, amount, reversesReference, replacesReference }) => ({
      transactionReference,
      amount,
      reversesReference,
      replacesReference,
    })),
  );
  for (const [reference, cents] of [
    ['R2', 800000],
    ['R1', 1000000],
  ]) {
    const after = (await call(bank, 'cash', run)).movements.at(-1).sequence;
    await stage('bank', run, 'movement', 'cash-' + reference, {
      bankReference: reference,
      principalCents: cents,
      currency: 'USD',
      direction: 'credit',
    });
    const movement = await call(bank, 'waitForEntry', { account: run, after, deadline: due() });
    assert.equal(movement.bankReference, reference);
    const match = () =>
      call(cash, 'matchMovement', { account: run, facility, bankReference: reference });
    const matched = await match();
    console.log('Cash receipt:', matched);
    assert.equal(matched.status, 'matched');
    assert.equal((await match()).status, 'already-recorded');
    const remaining = await open();
    if (reference === 'R2')
      assert.deepEqual(
        remaining.map((item) => item.reference),
        ['R1'],
      );
    else assert.equal(remaining.length, 0);
  }
  assert.deepEqual(await entries(), corrected);
  console.log('Both cash items matched. Inspect the books in', namespace);
}
