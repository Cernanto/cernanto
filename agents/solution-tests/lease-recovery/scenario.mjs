// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDemo } from '../workspace.mjs';

const p = 'solutions/lease-recovery/';
const reader = p + 'scripted-reader',
  desk = p + 'desk',
  leases = p + 'leases';
const controls = 'solutions/shared/controls',
  ledger = 'solutions/shared/purchasing';
export const demo = await openDemo('rent', [
  reader,
  ledger,
  leases,
  p + 'carrier',
  desk,
  p + 'recovery',
  p + 'cases',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, stage, namespace, atPause }) {
  const year = 2025,
    run = 'acme';
  const deadline = (ms) => new Date(Date.now() + ms).toISOString();
  const letter = (lease) => call(leases, 'findLetter', { lease, year });
  const check = (statementReference) =>
    call(desk, 'reviewStatement', {
      statementReference,
      lease: statementReference === 'ST-03' ? 'L-02' : 'L-01',
      tenant: 'Acme',
      year,
      proofDeadline: deadline(6500),
      authorized: true,
    });
  if (!process.argv.includes('--amend')) {
    const upload = (reference, name) =>
      call(
        leases,
        'uploadStatement',
        { reference },
        {
          text: new URL('../../solutions/lease-recovery/samples/' + name + '.txt', import.meta.url),
        },
      );
    const narrative = await upload('FILE-NARRATIVE', 'skylights');
    const supported = await check(narrative);
    console.log('Narrative matched to approved work', supported);
    assert.equal(supported.outcome, 'closed');
    assert.equal(supported.disputedCents, 0);
    assert.equal(await letter('L-01'), null);
    for (const work of ['WO-74', 'WO-75', 'WO-76', 'WO-77', 'WO-78', 'WO-999']) {
      const text = readFileSync(
        new URL('../../solutions/lease-recovery/samples/skylights.txt', import.meta.url),
        'utf8',
      ).replace('WO-73', work);
      const ref = await call(leases, 'uploadStatement', { reference: 'CHECK-' + work, text });
      assert.equal((await check(ref)).outcome, 'referred', work);
      assert.equal(await letter('L-01'), null);
    }
    const repair = await upload('FILE-10', 'repair');
    const original = await call(leases, 'readStatement', repair);
    console.log('What was printed', original.current);
    const clean = await check(repair);
    console.log('Reader proposed a replacement. The statement says repairs.', clean);
    assert.equal(clean.outcome, 'closed');
    assert.equal(clean.disputedCents, 0);
    assert.equal(await letter('L-01'), null);
    const ambiguous = await check(await upload('FILE-UNCLEAR', 'unclear'));
    console.log('Unspecified roof work', ambiguous);
    assert.equal(ambiguous.outcome, 'referred');
    assert.equal(ambiguous.disputedCents, 0);
    assert.doesNotMatch(ambiguous.evidence.join(' '), /was billed .* more than allowable/);
    assert.equal(await letter('L-01'), null);
    await stage('leases', 'L-01', 'lose-reply', undefined, 'lost-letter');
    const replacement = await upload('FILE-REPLACE', 'replacement');
    const disputed = await check(replacement);
    console.log('A genuine replacement', disputed);
    const sent = await letter('L-01');
    assert.equal(disputed.disputedCents, 1200000);
    assert.equal(sent.amount, 12000);
    assert.equal(sent.statement, replacement);
    assert.equal(sent.leaseVersion, 1);
    assert.equal(disputed.dispatchReference, sent.reference);
    assert.equal(disputed.noticeStatus, 'escalated');
    const events = await call(controls, 'eventHistory', { run, system: 'leases', record: 'L-01' });
    assert.ok(events.some((e) => e.reference === 'lost-letter' && e.outcome));
    const evidence = () => call(p + 'carrier', 'getCarrierEvidence', sent.reference);
    for (const action of ['mailing', 'delivery']) {
      await stage('notices', sent.reference, action, undefined, 'carrier-' + action);
    }
    const unsigned = await evidence();
    assert.ok(unsigned.mailing && unsigned.delivery && !unsigned.signature);
    await stage('notices', sent.reference, 'signature', undefined, 'carrier-signature');
    const proof = await evidence();
    assert.ok(proof.mailing && proof.delivery && proof.signature && !proof.return);
    const confirmed = await check(replacement);
    assert.equal(confirmed.noticeStatus, 'complete');
    assert.equal(confirmed.dispatchReference, sent.reference);
    assert.deepEqual(await letter('L-01'), sent);
    console.log('One letter, including after the reply was lost', sent.reference);
  } else {
    const lease = 'L-02',
      site = 'S-02',
      landlord = 'V-103',
      tenant = 'Acme';
    const after = await atPause(
      run,
      'send-' + lease,
      () => check('ST-03'),
      async () => {
        assert.equal(await letter(lease), null);
        await stage(
          'leases',
          lease,
          'amend-cap',
          { year, newCapCents: 11000000 },
          'signed-amendment',
        );
        const arrival = await call(leases, 'waitForArrival', { lease, deadline: deadline(5000) });
        assert.ok(arrival.applied.includes('signed-amendment'));
        const amended = await call(leases, 'getApprovedLeaseRecord', { lease, year });
        assert.equal(amended.cap, 110000);
        console.log('Amendment received before dispatch. New cap $110,000.');
      },
    );
    console.log('After rechecking the signed terms', after);
    const sent = await letter(lease);
    assert.equal(sent.amount, 10000);
    assert.equal(sent.leaseVersion, 2);
    const notice = {
      tenant,
      lease,
      site,
      statementYear: year,
      landlord,
      amountCents: sent.amount * 100,
      currency: 'USD',
    };
    const reconcile = () => call(p + 'recovery', 'reconcileNotice', notice);
    const balance = async () =>
      (await call(p + 'cases', 'getCase', { tenant, lease, site, year })).unrecoveredCents;
    assert.equal(await balance(), 1000000);
    const money = { landlord, site, year, currency: 'USD', amountCents: 600000 };
    await stage('rent-ledger', lease, 'credit', money, 'landlord-credit');
    const credited = await reconcile();
    console.log('After the $6,000 credit', credited);
    assert.equal(credited.remainingCents, 400000);
    assert.equal((await reconcile()).remainingCents, 400000);
    assert.equal(await balance(), 400000);
    await stage(
      'rent-ledger',
      lease,
      'reversal',
      { ...money, originalReference: 'landlord-credit' },
      'credit-returned',
    );
    const reversed = await reconcile();
    assert.equal(reversed.remainingCents, 1000000);
    assert.equal(await balance(), 1000000);
    assert.deepEqual(await letter(lease), sent);
    console.log('Reversal reopens the entire $10,000 without sending another letter.');
  }
  console.log('Inspect the tenant records in', namespace);
}
