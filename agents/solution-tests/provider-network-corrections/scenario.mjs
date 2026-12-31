// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { openDemo } from '../workspace.mjs';

const root = 'solutions/provider-network-corrections/';
const plan = root + 'plan-claims',
  network = root + 'network',
  desk = root + 'desk';
const reader = root + 'scripted-reader';
const control = 'solutions/shared/controls';
export const demo = await openDemo('clinics', [
  plan,
  network,
  root + 'registry',
  root + 'directory',
  desk,
  reader,
  root + 'rosters',
  root + 'rehearsal',
]);
if (!demo.prepareOnly) await play(demo);

async function play({ call, namespace, atPause }) {
  const run = 'linden',
    providerId = '9901000015',
    amendment = 'AG-1';
  const original = process.argv.includes('--original');
  const scope = {
    providerId,
    clinicId: 'East',
    periodStart: '2025-04-01',
    periodEnd: '2025-12-31',
  };
  const lines = () => call(plan, 'listClaimLines', providerId);
  const releases = () => call(plan, 'findReleasesByAmendment', amendment);
  const stage = (system, record, action, reference, detail) =>
    call(control, 'stageEvent', { run, system, record, action, reference, detail });
  const ids = (start, end) =>
    Array.from({ length: end - start + 1 }, (_, i) => 'CL-' + (start + i));
  const due = (ms) => new Date(Date.now() + ms).toISOString();
  const show = () => call(network, 'showAgreement', amendment);
  const reference = await call(
    root + 'rosters',
    'submit',
    { reference: 'FILE-EAST' },
    {
      text: new URL(
        '../../solutions/provider-network-corrections/samples/east-clinic.txt',
        import.meta.url,
      ),
    },
  );
  const received = await call(root + 'rosters', 'getSubmission', reference);
  assert.equal(received.amendment, amendment);
  assert.equal(received.verified, true);
  const runCorrection = () => call(desk, 'correctNetwork', { reference, deadline: due(45000) });
  const before = await lines();
  assert.equal(before.length, 60);
  const pinned = before.find((line) => line.lineId === 'CL-1');
  assert.equal(pinned.site, 'West');
  const agreement = await show();
  console.log('Agreement and pinned claim', agreement, pinned.lineId, pinned.site);
  await stage('reader', 'roster', 'west', 'wrong-clinic');
  const wrong = await runCorrection();
  console.log('Reading selected West', wrong);
  assert.equal(wrong.status, 'review-required');
  assert.match(wrong.reason, /clinic|site/i);
  assert.deepEqual(await show(), agreement);
  assert.deepEqual(await releases(), []);
  assert.deepEqual(await lines(), before);
  const preview = await call(root + 'impact', 'assessImpact', { scope, authorityLimit: 2500000 });
  const candidates = preview.dispositions.filter((row) => row.eligible).map((row) => row.lineId);
  assert.deepEqual(candidates.sort(), ids(21, 60).sort());
  assert.equal(preview.totalImpact, 48000);
  console.log('Preview · 40 East lines, $480 provider impact. No member increase.');
  const result = original
    ? await runCorrection()
    : await atPause(run, 'release-' + amendment, runCorrection, async () => {
        assert.equal((await releases()).length, 0);
        await stage('claims', amendment, 'exclude', 'amendment-2', { lines: ids(21, 25) });
        for (const lineId of ids(26, 27))
          await stage('claims', amendment, 'manual-correction', 'manual-' + lineId, { lineId });
        await stage('claims', amendment, 'partial', 'limit-20', { count: 20 });
        console.log('Five exclusions and two manual corrections arrived before release.');
      });
  console.log(
    'Network decision',
    result.status,
    result.reason ?? '',
    'Confirmed',
    result.confirmed.length,
  );
  assert.equal(result.status, 'corrected', result.reason);
  const after = await lines();
  const accepted = after.filter((line) => line.receipts.length);
  const expected = ids(original ? 21 : 28, 60);
  const history = await releases();
  const batches = history.filter((release) =>
    release.lines.some((item) => expected.includes(item.lineId)),
  );
  console.log(
    'Batches at the claims service',
    batches.map((r) => r.lines.length),
  );
  assert.deepEqual(
    batches.map((r) => r.lines.length),
    original ? [40] : [20, 13],
  );
  assert.deepEqual(
    batches.flatMap((r) => r.lines.map((item) => item.lineId)).sort(),
    expected.slice().sort(),
  );
  assert.deepEqual(accepted.map((item) => item.lineId).sort(), expected.slice().sort());
  assert.equal(new Set(accepted.map((item) => item.receipts[0].id)).size, expected.length);
  for (const line of accepted) {
    assert.equal(line.receipts.length, 1);
    assert.equal(line.finalAdjustments.length, 1);
    assert.ok(line.trialMemberLiabilityCents <= line.originalMemberLiabilityCents);
  }
  for (const line of before.filter((row) => ids(1, 20).includes(row.lineId))) {
    assert.deepEqual(
      after.find((row) => row.lineId === line.lineId),
      line,
    );
  }
  const current = await show();
  assert.equal(current.working.site, 'East');
  assert.equal(current.working.startDate, scope.periodStart);
  assert.equal(current.working.recordVersion, agreement.working.recordVersion + 1);
  if (!original) {
    for (const id of ids(21, 27)) {
      const line = after.find((row) => row.lineId === id);
      assert.ok(line.corrections.length);
      assert.equal(line.receipts.length, 0);
    }
  }
  const first = accepted[0];
  const receiptQuery = () =>
    call(plan, 'findReleasesByLine', { claimId: first.claimId, lineId: first.lineId });
  assert.equal((await receiptQuery()).length, 1);
  assert.deepEqual(await receiptQuery(), await receiptQuery());
  await runCorrection();
  assert.deepEqual(await lines(), after);
  assert.deepEqual(await releases(), history);
  // A desk's account of a correction and the independent receipt total must agree.
  assert.deepEqual(await call(root + 'rehearsal', 'checkReceipts'), {
    automaticLines: expected.length,
    manualLines: original ? 0 : 2,
    batchSizes: batches.map((batch) => batch.lines.length),
    repeatedLines: [],
    westReleased: false,
  });
  assert.deepEqual(await show(), current);
  console.log(
    'West and pre-April visits are unchanged. A repeat produced no new receipt. Inspect',
    namespace,
  );
}
