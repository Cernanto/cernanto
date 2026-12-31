// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { openDemo } from '../workspace.mjs';

const erp = 'solutions/shared/purchasing';
const bank = 'solutions/shared/bank';
const review = 'solutions/supplier-invoices/settlement';
const { call, stage } = await openDemo('race', [erp, bank, 'solutions/shared/ledger', review]);
const purchaseOrder = 'PO-1043';
const supplier = 'V-101';
const order = () => call(erp, 'getOrderEvidence', purchaseOrder);
const before = await order();
const post = (number, quantity, receiptId = 'GR-2202') =>
  call(erp, 'postBill', {
    bill: { legalEntity: 'Acme', supplier, kind: 'invoice', number },
    purchaseOrder,
    revision: Number(before.revision),
    currency: 'EUR',
    lines: [{ lineNumber: 1, receiptId, quantity, unitPriceCents: 2850 }],
  });
assert.equal(before.lines[0].remainingUnits, 60);
assert.equal((await post('NO-RECEIPT', 10, 'OTHER')).outcome, 'refused');
assert.equal((await post('P', 40)).outcome, 'posted');
assert.equal((await order()).lines[0].remainingUnits, 20);
const race = await Promise.all([post('Q', 20), post('R', 20)]);
console.log('Two bills for the last 20 bags:', race);
assert.deepEqual(race.map((x) => x.outcome).sort(), ['posted', 'refused']);
assert.equal((await order()).lines[0].remainingUnits, 0);
assert.equal((await order()).allocations.length, 2);

const wire = {
  reference: 'wire-p',
  supplierId: supplier,
  currency: 'EUR',
  principal: 114000,
  allocations: [{ bill: 'P', cents: 114000 }],
  fee: 500,
  direction: 'debit',
};
await stage(
  'purchasing',
  purchaseOrder,
  'payment',
  {
    supplier,
    documentNumber: 'P',
    amountMinor: 114000,
    currency: 'EUR',
    reference: wire.reference,
  },
  'app-p',
);
const recent = await call(bank, 'listMovements', 'acme');
const movement = async (detail) => {
  const position = (await call(bank, 'listMovements', 'acme')).at(-1).sequence;
  await stage('bank', 'acme', 'movement', detail);
  const booked = await call(bank, 'waitForMovement', {
    account: 'acme',
    position,
    deadline: new Date(Date.now() + 5000).toISOString(),
  });
  assert.equal(booked.reference, detail.reference);
};
assert.equal(recent.length, 300);
await movement(wire);
const reconcile = () =>
  call(review, 'reviewSettlement', {
    account: 'acme',
    reference: wire.reference,
    entity: 'Acme',
    supplier,
    period: '2026-12',
  });
const settled = await reconcile();
assert.equal(settled.principals[0].billStatus, 'settled');
assert.equal(settled.fee.cents, 500);
assert.equal(settled.fee.action, 'posted');
const postedFee = await call('solutions/shared/ledger', 'findCharge', wire.reference);
assert.equal(postedFee.amountCents, 500);
assert.equal(postedFee.period, '2026-12');
const repeat = await reconcile();
assert.equal(repeat.fee.action, 'already-posted');
assert.deepEqual(await call('solutions/shared/ledger', 'findCharge', wire.reference), postedFee);
console.log('Bill P settled. Repeated statement:', repeat.fee);
await movement({
  reference: 'back-p',
  supplierId: supplier,
  currency: 'EUR',
  principal: 114000,
  allocations: wire.allocations,
  direction: 'credit',
  returnOf: wire.reference,
});
await stage('purchasing', purchaseOrder, 'reversal', { payment: 'app-p' }, 'reversal-p');
const status = await call('solutions/supplier-invoices/status', 'settlementStatus', {
  account: 'acme',
  bill: { entity: 'Acme', supplier, documentNumber: 'P' },
});
console.log('After bank return:', status);
assert.equal(status.outstandingMinor, 114000);
assert.equal((await order()).lines[0].remainingUnits, 0);
