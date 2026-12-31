// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDemo } from '../workspace.mjs';

const folder = 'solutions/contractor-acceptance/';
const owner = folder + 'work-orders';
const reader = folder + 'scripted-reader';
const desk = folder + 'desk';
const erp = 'solutions/shared/purchasing';
const inbox = 'solutions/shared/inbox';
export const demo = await openDemo('crew', [
  erp,
  folder + 'work-records',
  desk,
  reader,
  inbox,
  owner,
  folder + 'gate-log',
  folder + 'ticket-total',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, atPause, stage, namespace }) {
  const run = 'acme';
  const [first] = JSON.parse(
    readFileSync(
      new URL('../../solutions/contractor-acceptance/samples/submissions.json', import.meta.url),
    ),
  );
  const tickets = async () =>
    (await call(owner, 'showTickets', first.order)).filter((t) => t.active);
  const file = new URL('../../solutions/contractor-acceptance/samples/north.txt', import.meta.url);
  const review = (reference) =>
    call(desk, 'reviewCorrection', { reference }, { submission: file, originalText: file });
  console.log(first.text);
  const before = await tickets();
  assert.equal(
    before.reduce((n, t) => n + t.acceptedCents, 0),
    800000,
  );
  await stage('ticket-reader', 'North', 'swap');
  const other = await review('RB-wrong');
  console.log('Wrong crew:', other);
  assert.equal(other.status, 'referred');
  assert.deepEqual(await tickets(), before);
  if (process.argv.includes('--spend')) {
    const result = await atPause(
      run,
      'replace-' + first.order,
      () => review(first.reference),
      async () => {
        await stage('work-orders', first.order, 'spend', { cents: 200000 }, 'parallel-review');
      },
    );
    const order = (await call(owner, 'showOrders')).find((o) => o.order === first.order);
    console.log('After the separate $2,000 commitment:', result, order);
    assert.equal(result.status, 'referred');
    assert.equal(result.remainingCapacityCents, 100000);
    assert.deepEqual(result.acceptanceReferences, []);
    assert.match(result.reasons.join(' '), /administrator/i);
    assert.deepEqual(await tickets(), before);
    assert.equal(order.remainingCents, 100000);
  } else {
    await stage('work-orders', first.order, 'lost-reply', undefined, 'drop-after-commit');
    const result = await review(first.reference);
    console.log('Verified correction:', result);
    assert.equal(result.status, 'accepted');
    assert.equal(result.differenceCents, 300000);
    assert.equal(result.revisedTotalCents, 1100000);
    const after = await tickets();
    assert.equal(
      after.reduce((n, t) => n + t.acceptedCents, 0),
      1100000,
    );
    assert.equal(
      after.some((t) => ['WT-1', 'WT-2'].includes(t.ticket)),
      false,
    );
    await review(first.reference);
    await review('RB-renamed');
    assert.deepEqual(await tickets(), after);
    const summary = await call(folder + 'ticket-total', 'currentWork', first.order);
    assert.equal(summary.activeTotal, '$11,000.00');
    assert.deepEqual(summary.activeTickets.sort(), after.map((ticket) => ticket.ticket).sort());
    assert.deepEqual(summary.retiredTickets.sort(), ['WT-1', 'WT-2']);
    console.log('Active acceptances, including after a renamed repeat:', after);
  }
  console.log('Trace: cernanto trace -n ' + namespace + ' ' + desk);
}
