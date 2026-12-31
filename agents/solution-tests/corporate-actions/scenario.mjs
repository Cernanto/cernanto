// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { openDemo } from '../workspace.mjs';

const p = 'solutions/corporate-actions/';
const positions = p + 'positions',
  notices = p + 'announcements',
  custody = p + 'custodian';
const election = p + 'election';
const control = 'solutions/shared/controls';
const run = 'alder',
  event = 'EV-1',
  account = 'AC-1',
  owner = 'owner-1';
const reader = p + 'scripted-reader',
  review = p + 'review';
export const demo = await openDemo('election', [
  positions,
  notices,
  custody,
  election,
  p + 'filings',
  p + 'rehearsal',
  reader,
  review,
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, namespace, start }) {
  const deadline = (ms) => new Date(Date.now() + ms).toISOString();
  const stage = (system, record, action, reference, detail) =>
    call(control, 'stageEvent', { run, system, record, action, reference, detail });
  const book = () => call(custody, 'timeline', { event, account });
  async function amend(revision, quantity) {
    await stage('notices', event, 'revise', 'offer-' + revision, { revision });
    const terms = await call(notices, 'applyStaged', { event, deadline: deadline(5000) });
    assert.equal(terms.revision, revision);
    await call(
      p + 'filings',
      'fileAmendment',
      { event, revision },
      {
        text: new URL(
          '../../solutions/corporate-actions/samples/offer-' + revision + '.txt',
          import.meta.url,
        ),
      },
    );
    const inspect = () => call(review, 'reviewOffer', { event, revision, accounts: [] });
    if (revision === 2) {
      await stage('reader', 'offer', 'swap', 'wrong-option');
      const wrong = await inspect();
      console.log('Cash and stock codes swapped:', wrong.discrepancies);
      assert.ok(wrong.held);
      assert.ok(wrong.discrepancies.some((reason) => /swap|cash|stock/i.test(reason)));
      assert.equal((await book()).cancellations.length, 0);
    }
    const approved = await inspect();
    assert.equal(approved.held, false, JSON.stringify(approved.discrepancies));
    assert.equal(approved.terms.revision, revision);
    const before = await call(positions, 'showPosition', { event, account });
    const choice = 'Offer ' + revision + ' ' + terms.cash + ' ' + quantity;
    await call(positions, 'submitChoice', {
      event,
      account,
      owner,
      revision: before.revision,
      choice,
    });
    console.log('Reviewed terms:', terms, 'Owner instruction:', choice);
  }
  async function act(revision) {
    const reviewResult = await call(review, 'reviewOffer', {
      event,
      revision,
      accounts: [account],
    });
    assert.equal(reviewResult.held, false, JSON.stringify(reviewResult.discrepancies));
    assert.deepEqual(reviewResult.accounts, [account]);
  }
  async function awaitBook(check) {
    const until = Date.now() + 65000;
    while (Date.now() < until) {
      const current = await book();
      if (check(current)) return current;
      await delay(300);
    }
    throw new Error('No matching custody status. Inspect the election trace in ' + namespace);
  }
  // A bank reply before a cancellation request cannot retire an instruction.
  const early = await call(p + 'rehearsal', 'bankReply', 'confirm');
  assert.equal(early.cancellation, 'none');
  const initial = await book();
  assert.equal(initial.activeShares, 1000);
  assert.equal(initial.holding, 2500);
  console.log('1000 shares active. A separate 600 would still fit.');
  await amend(2, 600);
  const refused = process.argv.includes('--refuse');
  if (refused) await start(p + 'intake');
  else await act(2);
  const pending = await awaitBook((history) => history.cancellations.length === 1);
  const cancellation = pending.cancellations[0].cancellationReference;
  assert.ok(cancellation);
  assert.equal(pending.cancellations[0].reference, 'ELECT-1');
  await stage('custody', 'ELECT-1', 'acknowledge', 'message-1', { cancellation });
  const receipt = await awaitBook((history) => history.cancellations[0]?.state === 'acknowledged');
  assert.equal(receipt.activeShares, 1000);
  assert.equal(receipt.instructions.length, 1);
  console.log('Eastbank received the request. The original 1000 are still live.');
  if (!refused) await amend(3, 400);
  await stage('custody', 'ELECT-1', refused ? 'refuse' : 'confirm', 'message-2', {
    cancellation,
  });
  const changed = await awaitBook(
    (h) => h.cancellations[0]?.state === (refused ? 'refused' : 'confirmed'),
  );
  if (!refused) {
    assert.equal(changed.activeShares, 0);
    await act(3);
    await awaitBook((h) => h.activeShares === 400);
  }
  const final = await book();
  console.table(
    final.instructions.map(({ reference, quantity, state }) => ({ reference, quantity, state })),
  );
  assert.equal(final.cancellations.length, 1);
  assert.equal(final.activeShares, refused ? 1000 : 400);
  const summary = await call(p + 'rehearsal', 'showPosition');
  assert.equal(summary.activeShares, final.activeShares);
  assert.equal(summary.availableShares, final.availableShares);
  assert.equal(summary.cancellation, final.cancellations[0].state);
  assert.equal(final.instructions.length, refused ? 1 : 2);
  assert.ok(!final.instructions.some((i) => i.quantity === 600));
  console.log('Trace: cernanto trace -n ' + namespace + ' ' + election);
}
