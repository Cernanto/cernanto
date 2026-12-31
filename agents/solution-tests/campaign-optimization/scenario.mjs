// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDemo } from '../workspace.mjs';

const s = 'solutions/campaign-optimization/';
const marker = JSON.parse(readFileSync(new URL('../../solutions/workspace.json', import.meta.url)));
const implementations = Object.entries(marker.defaultImplementors).filter(
  ([name]) => name.startsWith(s) || name === 'interfaces/chat',
);
const targets = [...new Set(implementations.map(([, provider]) => provider))];
export const demo = await openDemo('campaigns', [
  ...targets,
  ...[
    'desk',
    'replay',
    'export-review',
    'audit',
    'rehearsal',
    'analyst',
    'policy-comparison',
    'sync',
    'creative-review',
    'publish-brief',
    'bid-review',
    'bid-executor',
  ].map((key) => s + key),
]);
const call = (agent, fn, ...args) => demo.call(s + agent, fn, args.length === 1 ? args[0] : args);
const step = async (name) => {
  const answer = await call('rehearsal', 'run', name);
  console.log(answer.summary);
  return answer;
};
const witness = () => call('experiments', 'getReceiverEvidence', 'acme');
const account = () => call('budget-state', 'getBudget', 'LANTERN-EU', 'B19');
async function count(received, applied) {
  const w = await witness();
  assert.equal(w.available, true);
  assert.deepEqual([w.received, w.applied], [received, applied]);
}
async function submitNotice(text) {
  assert(
    text.length > 0 && text.length <= 600 && !/[\u0000-\u001f]/.test(text),
    'Use one plain synthetic notice, up to 600 characters',
  );
  const noticeId = 'LAB-' + randomBytes(4).toString('hex').toUpperCase();
  const before = await call('work', 'getCase', 'BO-18');
  await demo.stage('campaign-office', 'BO-18', 'import', { noticeId, text }, noticeId);
  const note = await call('work', 'getCase', noticeId);
  assert.deepEqual(note, { ...before, caseId: noticeId, reviewId: noticeId, text });
  const decision = await call('desk', 'review', noticeId);
  assert.deepEqual(await call('work', 'getCase', 'BO-18'), before);
  return decision;
}
async function run() {
  await assert.rejects(step('inspect'), /receipt witness is missing/);
  const opening = await step('start');
  assert.match(opening.summary, /400/);
  for (const [limit, room, winner] of [
    [21200, 0, 'RIVER'],
    [21199, 399, 'NORTH'],
    [20800, 0, 'NORTH'],
    [20799, 799, null],
    [21999, 799, 'RIVER'],
    [22000, 0, 'RIVER'],
    [21347, 147, 'RIVER'],
    [19999, 0, null],
  ]) {
    const a = await call('replay', 'tryLimit', limit);
    assert.equal(a.details.limitMinor, limit);
    assert.equal(a.details.agree, true);
    assert.equal(a.details.review.result.roomCents, room);
    assert.equal(a.details.review.result.shortfallCents, Math.max(0, 20000 - limit));
    assert.equal(
      a.details.review.result.decisions.filter((d) => d.action === 'raise').length,
      limit === 22000 ? 2 : winner ? 1 : 0,
    );
    assert.equal(
      a.details.review.result.decisions.find((x) => x.action === 'raise')?.id ?? null,
      winner,
    );
  }
  for (const name of ['correctPortfolio', 'reprioritize', 'wrongReading', 'inspect'])
    await step(name);
  await count(0, 0);
  for (const id of ['BO-19', 'BO-20']) await call('desk', 'review', id);
  await submitNotice('The email quoted “Stop the MAT-17 listing for 17 October 2026 at 14:00.”');
  await submitNotice('MAT-17 is sold out. Could you pull its ad for 17 October 2026 at 14:00?');
  await count(0, 0);
  await step('acceptNotice');
  await step('acceptNotice');
  await step('inspect');
  await count(1, 1);
  const campaign = (id) => call('campaign-state', 'getCampaign', 'LANTERN-EU', id);
  assert.equal((await campaign('G14')).enabled, false);
  assert.equal((await campaign('G19')).enabled, true);
  for (const name of [
    'knownDelay',
    'unexplained',
    'reviewNotes',
    'compareProcedure',
    'experimentManifest',
    'compareSetting',
    'compareProgram',
    'periods',
  ])
    await step(name);
  assert.equal((await account()).amountMicros, '120000000');
  for (const name of ['optimize', 'inspect', 'resumeBudget', 'inspect', 'mobileCohorts'])
    await step(name);
  assert.equal((await account()).amountMicros, '132000000');
  await count(2, 2);
  const history = await call('journal', 'getHistory', 'PACE-19');
  assert.equal(history.attempts.length, 1);
  assert.ok(['unknown', 'sending', 'observed_unattributed'].includes(history.attempts[0].state));
  console.log('Two requests reached the simulator. No second budget send.');
}
async function exceptional() {
  await step('start');
  const id = 'REV-19';
  const read = () => call('journal', 'getHistory', id);
  const refresh = () => call('desk', 'resume', id);
  const reply = (thread, from, revision, reference) =>
    demo.call('solutions/shared/chat', 'stageReply', {
      chat: '#media-review',
      from,
      text: 'Approve revision ' + revision,
      reference,
      thread,
    });
  await call('desk', 'review', id);
  const first = await read();
  assert.equal(first.heldCents, 3000);
  assert.ok(first.thread?.parent);
  await demo.stage('campaign-office', id, 'replace', {}, 'new-terms');
  await call('work', 'getAuthority', id);
  await reply(first.thread.parent, 'lior', 1, 'late');
  await refresh();
  const next = await read();
  assert.notEqual(next.thread?.parent, first.thread.parent);
  assert.equal(next.heldCents, 1800);
  await reply(next.thread.parent, 'lior', 2, 'first');
  await reply(next.thread.parent, 'lior', 2, 'repeat');
  await refresh();
  await count(0, 0);
  for (const signer of ['lior', 'dana'])
    await demo.stage('campaign-office', id, 'sign', { revision: 2, signer }, 'signed-' + signer);
  await reply(next.thread.parent, 'dana', 2, 'finance');
  await refresh();
  await count(1, 1);
  assert.equal((await account()).amountMicros, '138000000');
  console.log('One revised amount reached the account. The obsolete approval released nothing.');
}
if (!demo.prepareOnly) {
  if (process.argv.includes('--notice')) {
    const file = process.argv[process.argv.indexOf('--notice') + 1];
    assert(file, 'Supply a file with a synthetic notice');
    await step('start');
    console.log(await submitNotice(readFileSync(file, 'utf8').trim()));
    await step('inspect');
  } else await (process.argv.includes('--late-approval') ? exceptional() : run());
}
