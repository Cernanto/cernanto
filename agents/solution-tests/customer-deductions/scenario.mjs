// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { openDemo } from '../workspace.mjs';

const path = 'solutions/customer-deductions/';
const shared = 'solutions/shared/';
const ledger = shared + 'receivables',
  sales = shared + 'sales',
  inbox = shared + 'inbox';
const credit = path + 'credit',
  reader = path + 'scripted-reader',
  recovery = path + 'recovery';
export const demo = await openDemo('claims', [
  ledger,
  sales,
  shared + 'deliveries',
  inbox,
  reader,
  credit,
  recovery,
  path + 'promotions',
  path + 'claim-register',
  path + 'claim-balance',
  path + 'filings',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ namespace, call, stage, start }) {
  const [claim, shortage, other] = JSON.parse(
    readFileSync(
      new URL('../../solutions/customer-deductions/samples/claims.json', import.meta.url),
    ),
  );
  function submit(row, reference) {
    return call(
      credit,
      'resolveDeduction',
      {
        reference,
        buyer: row.buyer,
        ...(row === claim ? {} : { debitMemo: row.text, remittance: row.invoices.join(', ') }),
        claimedCents: row.claimedCents,
      },
      row === claim
        ? {
            debitMemo: new URL(
              '../../solutions/customer-deductions/samples/debit-memo.txt',
              import.meta.url,
            ),
            remittance: new URL(
              '../../solutions/customer-deductions/samples/remittance.txt',
              import.meta.url,
            ),
          }
        : {},
    );
  }
  const allowance = () => call(ledger, 'showCampaignAllowance', 'SPRING');
  assert.equal((await allowance()).availableAmount, 500000);
  assert.equal(
    claim.text,
    readFileSync(
      new URL('../../solutions/customer-deductions/samples/debit-memo.txt', import.meta.url),
      'utf8',
    ).trim(),
  );
  assert.doesNotMatch(claim.text, /spring|summer/i);
  const summerBalance = async () =>
    (await call(ledger, 'showCampaignAllowance', 'SUMMER')).availableAmount;
  const summerBefore = await summerBalance();
  await stage('reader', 'promotion', 'summer');
  const wrong = await submit(claim, 'WRONG-SEASON');
  console.log('SUMMER reading against spring shipments:', wrong);
  assert.equal(wrong.creditedCents, 0);
  assert.equal(wrong.unresolvedCents, claim.claimedCents);
  assert.equal((await allowance()).availableAmount, 500000);
  const separate = process.argv.includes('--compete');
  if (separate) {
    const competing = await submit(other, 'OTHER');
    console.log('Separate week 13 deliveries:', competing);
    assert.equal(competing.creditedCents, 200000);
  }
  const ref = 'SPRING-CLAIM';
  const correct = await submit(claim, ref);
  assert.deepEqual(correct.uncertainty, []);
  console.log('Verified deduction:', correct);
  assert.equal(correct.creditedCents, separate ? 300000 : 500000);
  assert.equal(correct.contestedCents, separate ? 900000 : 700000);
  assert.equal((await allowance()).availableAmount, 0);
  assert.equal(await summerBalance(), summerBefore);
  const claimId = correct.credit.allocation;
  assert.ok(claimId);
  const repeat = await submit(claim, ref);
  assert.deepEqual(repeat.credit, correct.credit);
  if (!separate) assert.equal(repeat.credit.principalCents, 2000000);
  assert.equal(repeat.creditedCents, correct.creditedCents);
  assert.equal(repeat.contestedCents, correct.contestedCents);
  assert.deepEqual(await call(path + 'claim-balance', 'checkBalance', ref), {
    creditReceived: separate ? '$3,000.00' : '$5,000.00',
    disputed: separate ? '$9,000.00' : '$7,000.00',
    unresolved: '$0.00',
    outstanding: separate ? '$9,000.00' : '$7,000.00',
    springRemaining: '$0.00',
    summerRemaining: '$8,000.00',
  });
  assert.equal((await allowance()).availableAmount, 0);
  if (separate) await start(path + 'intake');
  await stage('receivables', claimId, 'repayment', { amount: 200000 }, 'receipt-1');
  await call(ledger, 'acceptClaimEvent', { claim: claimId });
  const cases = await call(path + 'claim-register', 'listDeductions', {
    buyer: claim.buyer,
    invoice: claim.invoices[0],
  });
  const linked = cases.filter((row) => row.evidenceReferences.includes(claimId));
  assert.equal(linked.length, 1, 'one recorded case must own the allocation');
  assert.equal(linked[0].reference, ref);
  if (separate) {
    const deadline = Date.now() + 45000;
    const owner = () => call(path + 'claim-register', 'getDeduction', ref);
    while ((await owner()).verifiedRecoveryCents !== 200000 && Date.now() < deadline)
      await delay(400);
    assert.equal(
      (await owner()).verifiedRecoveryCents,
      200000,
      'the worker recovered the exact allocation',
    );
  }
  const reconcile = () =>
    call(recovery, 'reconcileRecovery', {
      reference: linked[0].reference,
      allocationReference: claimId,
    });
  const result = await reconcile();
  console.log('Remaining dispute after $2,000:', result);
  assert.equal(result.outstandingCents, correct.contestedCents - 200000);
  assert.equal((await reconcile()).outstandingCents, result.outstandingCents);
  const shortageResult = await submit(shortage, 'SHORTAGE');
  console.log('Separate $120 shortage:', shortageResult);
  assert.equal(shortageResult.creditedCents, 8000);
  assert.equal(shortageResult.contestedCents, 4000);
  console.log('Inspect: cernanto calls -n ' + namespace + ' ' + credit);
}
