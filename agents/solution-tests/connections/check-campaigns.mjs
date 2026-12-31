// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { openDemo } from '../workspace.mjs';
import { replayEvidence } from './campaign-sql/evidence.mjs';

const run = promisify(execFile);
const s = 'solutions/campaign-optimization/';
const reporting = 'solutions/connections/postgres-performance';
const reportStore = 'solutions/connections/postgres-report-store';
const current = await run(process.execPath, ['../cli/dist/main.js', 'context']);
if (!/^\* local\s+http:\/\/127\.0\.0\.1:/m.test(current.stdout))
  throw new Error('Choose the local test plane first.');
// The reading role's login. The disposable database's container and the importer's login come with it in the whole check.
const [readLogin, box, importLogin] = process.argv.slice(2);
const fields = JSON.parse(readFileSync(readLogin, 'utf8'));
async function permission(grant) {
  assert.match(box, /^[a-f0-9]{64}$/);
  const identity = await run('docker', [
    'inspect',
    box,
    '--format',
    '{{index .Config.Labels "org.cernanto.campaign-test"}}',
  ]);
  assert.equal(identity.stdout.trim(), 'isolated');
  await run('docker', [
    'exec',
    box,
    'psql',
    '-U',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    grant ? 'grant campaign_inputs to media_read' : 'revoke campaign_inputs from media_read',
  ]);
}
assert.equal(fields.host, '127.0.0.1');
assert.equal(fields.user, 'media_read');
const { defaultImplementors } = JSON.parse(readFileSync('solutions/workspace.json'));
const providers = Object.entries(defaultImplementors)
  .filter(([id]) => id.startsWith(s) || id === 'interfaces/chat')
  .map(([, name]) => name);
const { namespace, call, stage } = await openDemo('campaign-read', [
  ...new Set(providers),
  s + 'desk',
  s + 'sync',
]);
const tool = resolve('../cli/dist/main.js');
const local = async (...args) =>
  (
    await run(process.execPath, [tool, '--context', 'local', ...args], {
      maxBuffer: 32e6,
      timeout: 180000,
    })
  ).stdout.trim();
const cli = (verb, ...args) => local(verb, '-n', namespace, ...args);
const bind = (contract, provider) => cli('config', s + contract, 'default=' + provider);
/** Bind a PostgreSQL provider, ask through it once and give it its login when it asks for one. */
async function connect(contract, provider, file, ask) {
  await cli('deploy', '--no-ask', '-q', provider);
  await bind(contract, provider);
  const pending = ask();
  // A login command started before the first request can exit with no prompt to answer.
  // Wait for this provider in this namespace, then supply its private file once.
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await Promise.race([pending.then(() => true), delay(400, false)])) break;
    const requests = await local('auth', 'list', '-n', namespace, provider);
    if (!requests.includes('waiting for credentials')) continue;
    const account = provider.split('/').at(-1);
    await local('auth', 'login', '-n', namespace, provider, account, '--from', resolve(file));
    return await pending;
  }
  throw new Error('The isolated provider did not request its account');
}
const period = () =>
  call(s + 'performance', 'getPeriods', ['LANTERN-EU', 'G19', '2026-10-07', '2026-10-10']);
const sample = async (key) => {
  const desk = JSON.parse(await cli('contract', s + 'desk', '-o', 'json'));
  const facts = await period();
  const answer = await call(s + 'desk', 'review', 'SHADOW-19-' + key);
  assert.equal(answer.status, 'proposed', JSON.stringify(answer));
  assert.equal(answer.targetMicros, '132000000');
  const history = await call(s + 'journal', 'getHistory', 'SHADOW-19-' + key);
  assert.equal(history.attempts.length, 0);
  assert.equal(history.heldCents, 0);
  return {
    desk: desk.digest,
    policy: answer.policyDigest,
    setting: answer.targetMicros,
    scope: facts.accountId,
    currency: facts.currency,
    closed: facts.closedThrough,
    manifest: facts.manifest,
    days: facts.days.map((d) => [d.date, d.costCents, d.qualifiedOrders, d.complete]),
  };
};
/** One approved keyword bid. A campaign changes once in a reporting window, so it has a company of its own. */
async function bid() {
  const demo = await openDemo('campaign-bid', [...new Set(providers), s + 'bid-executor']);
  try {
    const apply = () => demo.call(s + 'bid-executor', 'apply', 'BID-17');
    const history = () => demo.call(s + 'journal', 'getHistory', 'BID-17');
    assert.equal((await apply()).status, 'pending');
    const { thread } = await history();
    for (const signer of ['lior', 'dana']) {
      await demo.stage('campaign-office', 'BID-17', 'sign', { revision: 1, signer });
      await demo.call('solutions/shared/chat', 'stageReply', {
        chat: thread.channel,
        from: signer,
        text: 'Approve revision 1',
        reference: 'reply-' + signer,
        thread: thread.parent,
      });
    }
    const applied = await apply();
    assert.equal(applied.status, 'confirmed', JSON.stringify(applied));
    return replayEvidence(box, 'bid', [await history()]);
  } finally {
    await local('namespace', 'delete', demo.namespace);
  }
}
/** The importer closes the evening's next report twice, first in the simulated warehouse and then in PostgreSQL. */
async function imports() {
  const scope = {
    accountId: 'LANTERN-EU',
    provider: 'campaign-reports',
    currency: 'EUR',
    timeZone: 'Europe/Amsterdam',
    definition: 'tickets',
  };
  const synchronize = () =>
    call(s + 'sync', 'synchronize', [scope, '2026-10-07', '2026-10-09', 'day', 'CLOSE-9', 2, 1]);
  // Each store names its manifests itself. Everything else that the desk reads has to be the same.
  const published = async (manifest, provider) => {
    assert.equal(await synchronize(), manifest, 'The same report was published twice');
    await bind('performance', provider);
    const reports = await Promise.all(
      ['G14', 'G19'].map((id) =>
        call(s + 'performance', 'getPeriods', ['LANTERN-EU', id, '2026-10-07', '2026-10-10']),
      ),
    );
    return reports.map((report) => {
      assert.equal(report.manifest, manifest);
      return { ...report, manifest: 'the new one' };
    });
  };
  const simulated = await published(await synchronize(), s + 'warehouse');
  const stored = await published(
    await connect('report-store', reportStore, importLogin, synchronize),
    reporting,
  );
  assert.deepEqual(stored, simulated);
  return stored.map(({ campaignId, reportRevision, ledgerRevision, closedThrough, days }) => ({
    campaignId,
    reportRevision,
    ledgerRevision,
    closedThrough,
    days: days.map((d) => [d.date, d.costCents, d.qualifiedOrders, d.complete, d.revision]),
  }));
}
try {
  const first = await sample('A');
  await connect('performance', reporting, readLogin, period);
  const second = await sample('B');
  assert.deepEqual(first, second);
  const receipt = { first, second };
  if (box) {
    await permission(false);
    try {
      await assert.rejects(period(), /permission denied|permission|not authorized/i);
      const denied = await call(s + 'desk', 'review', 'SHADOW-19-C').catch((e) => {
        assert.match(e.message, /permission|denied|not authorized/i);
        return { status: 'denied' };
      });
      assert.ok(['held', 'hold', 'denied', 'refused'].includes(denied.status));
      const history = await call(s + 'journal', 'getHistory', 'SHADOW-19-C');
      assert.equal(history.heldCents, 0);
      assert.equal(history.attempts.length, 0);
      receipt.denied = { id: 'SHADOW-19-C', status: denied.status, attempts: 0, heldCents: 0 };
    } finally {
      await permission(true);
    }
    // The desk now changes the simulated account on these reports. The PostgreSQL register then
    // has to accept the evidence it really sent: two raises of one review, then a stop on Google and one on Meta.
    await stage('campaign-account', 'B19', 'normal', {});
    await stage('box-office', 'T14', 'reopen', {});
    await call(s + 'desk', 'reviewPool', 'PAIR-19');
    await call(s + 'desk', 'review', 'PAIR-14');
    await stage('box-office', 'T14', 'sold-out', {});
    const stops = ['HALT-14', 'HALT-M14'];
    for (const caseId of stops) await call(s + 'desk', 'review', caseId);
    const cases = ['PAIR-19', 'PAIR-14', ...stops];
    const changes = await Promise.all(cases.map((id) => call(s + 'journal', 'getHistory', id)));
    receipt.changes = replayEvidence(box, 'changes', changes);
    assert.deepEqual(receipt.changes, {
      ended: Object.fromEntries(cases.map((id) => [id, 'confirmed'])),
      heldCents: 0,
      settings: { B14: 8800, B19: 13200 },
    });
    receipt.bid = await bid();
    assert.deepEqual(receipt.bid.ended, { 'BID-17': 'confirmed' });
    receipt.imports = await imports();
  }
  console.log(JSON.stringify(receipt, null, 2));
} finally {
  for (const contract of ['performance', 'report-store']) await bind(contract, s + 'warehouse');
  await local('namespace', 'delete', namespace);
}
