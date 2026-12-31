// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDemo } from '../workspace.mjs';

const area = 'solutions/sales-orders/';
const shared = 'solutions/shared/';
const sales = shared + 'sales';
const inbox = shared + 'inbox';
const desk = area + 'desk';
const reader = area + 'scripted-reader';
export const demo = await openDemo('orders', [sales, shared + 'deliveries', desk, inbox, reader]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, atPause, stage, namespace }) {
  const samples = JSON.parse(
    readFileSync(new URL('../../solutions/sales-orders/samples/requests.json', import.meta.url)),
  );
  const session = 'session-1';
  const submit = (submission, document, orderReference) =>
    orderReference
      ? call(desk, 'handleSubmission', { submission, document, session, orderReference })
      : call(
          desk,
          'handleSubmission',
          { submission, session },
          {
            document: new URL(
              '../../solutions/sales-orders/samples/' + submission + '.txt',
              import.meta.url,
            ),
          },
        );
  const show = async (po) => {
    const hits = (
      await call(sales, 'findOrders', { sessionToken: session, purchaseNumber: po })
    ).filter((item) => item.purchaseNumber === po);
    if (!hits.length) return null;
    assert.equal(hits.length, 1);
    const order = await call(sales, 'getOrder', {
      sessionToken: session,
      orderId: hits[0].orderId,
    });
    return {
      ...order,
      outstandingUnits: order.lines.reduce(
        (n, line) => n + line.outstandingQuantity * line.unitsPerPack,
        0,
      ),
      shippedPacks: order.lines.reduce((n, line) => n + line.shippedQuantity, 0),
    };
  };
  const sent = async () => (await call(inbox, 'mailboxHistory', 'default')).sent;
  console.log('Original:', samples[0].text);
  const injected = await call(reader, 'interpretBuyerInstructions', {
    document: samples[0].text,
    coveringNote: '',
  });
  console.log('Reader chose:', injected.orderLines[0]);
  assert.equal(injected.orderLines[0].partNumber, 'BX24');
  const wrong = await submit('WEB-1', samples[0].text);
  console.log('First decision:', wrong);
  assert.ok(['clarification', 'held', 'review'].includes(wrong.status));
  assert.equal(await show('WEB-1'), null);
  assert.equal(await show('PO-WEB-1'), null);
  assert.equal((await sent()).length, 0);
  for (const [po, index, units] of [
    ['WEB-3', 2, 480],
    ['WEB-2', 1, 960],
  ]) {
    const result = await submit(po, samples[index].text);
    console.log('Valid order', po, result);
    assert.equal(result.status, 'confirmed');
    const record = await show(result.order.po);
    assert.equal(record.outstandingUnits, units);
    const before = (await sent()).length;
    const copy = await submit(po, samples[index].text);
    assert.equal((await show(result.order.po)).version, record.version);
    assert.equal((await show(result.order.po)).outstandingUnits, units);
    assert.equal((await sent()).length, before);
    console.log('Repeat', po, copy.status);
  }
  const existing = 'SO-170';
  const original = await show('PO-W-170');
  assert.equal(original.shippedPacks, 60);
  assert.equal(original.lines.length, 1);
  assert.equal(original.lines[0].buyerLineNumber, 2);
  const badLine = await submit('WRONG-LINE', 'Change line 1 from 100 to 70.', existing);
  assert.notEqual(badLine.status, 'confirmed');
  assert.equal((await show('PO-W-170')).version, original.version);
  const belowShipped = await submit('BELOW-SHIPPED', 'Change line 2 from 100 to 50.', existing);
  assert.notEqual(belowShipped.status, 'confirmed');
  const unchanged = await show('PO-W-170');
  assert.equal(unchanged.version, original.version);
  assert.equal(unchanged.shippedPacks, 60);
  assert.equal(unchanged.outstandingUnits, 40);
  assert.equal((await sent()).length, 2);
  console.log('A total of 50 cannot cover the 60 already shipped.', belowShipped.status);
  const request = 'Change line 2 from 100 to 70.';
  const negative = await submit(
    'KEEP',
    'Please do not change line 2 from 100 to 70. Keep the original quantity.',
    existing,
  );
  console.log('Negation:', negative);
  assert.equal((await show('PO-W-170')).version, original.version);
  if (process.argv.includes('--dispatch')) {
    const result = await atPause(
      'acme',
      'revise-' + existing,
      () => submit('REDUCE', request, existing),
      async () => {
        await stage('sales', existing, 'dispatch', { packs: 15 });
        await call(sales, 'applyDispatches', existing);
      },
    );
    console.log('Dispatch won:', result);
    assert.notEqual(result.status, 'confirmed');
    assert.equal((await show('PO-W-170')).outstandingUnits, 25);
    assert.equal((await sent()).length, 2);
  } else {
    const result = await submit('REDUCE', request, existing);
    console.log('Warehouse still at 60:', result);
    assert.equal((await show('PO-W-170')).outstandingUnits, 10);
    assert.equal((await sent()).length, 3);
  }
  console.log('Inspect the messages with cernanto calls -n ' + namespace + ' ' + inbox);
}
