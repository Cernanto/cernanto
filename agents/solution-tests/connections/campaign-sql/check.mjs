// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

import { verifyInterruption } from './interruption.mjs';
import { administer, lantern, raiseEvening, release } from './lantern.mjs';

const tool = promisify(execFile);
const scratch = mkdtempDisposableSync(join(tmpdir(), 'campaign-register-'));
const scripts = join(import.meta.dirname, '../../../solutions/connections/campaign-sql');
const db = execFileSync(
  'docker',
  [
    'run',
    '--rm',
    '-d',
    '--label',
    'org.cernanto.campaign-test=isolated',
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_PASSWORD',
    'postgres:17-alpine',
  ],
  { encoding: 'utf8', env: { ...process.env, POSTGRES_PASSWORD: randomBytes(24).toString('hex') } },
).trim();
assert.match(db, /^[0-9a-f]{64}$/);
const sql = ['exec', '-i', db, 'psql', '-X', '-qAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'];
const query = (input) => execFileSync('docker', sql, { encoding: 'utf8', input }).trim();
const refusal = (request, why) =>
  assert.throws(
    () => execFileSync('docker', sql, { input: request, stdio: ['pipe', 'pipe', 'pipe'] }),
    why,
  );
try {
  let ready = false;
  for (let t = 0; t < 90; t++) {
    await sleep(400);
    try {
      await tool('docker', ['exec', db, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1']);
      ready = true;
      break;
    } catch {}
  }
  assert(ready, 'The test database did not start');
  await Promise.all(['claimed', 'accepted'].map((phase) => verifyInterruption(db, phase)));
  query(readFileSync(join(scripts, '001-register.sql')));
  query(lantern());
  query(readFileSync(join(scripts, 'test.sql')));

  // Each role reaches its own routines and views. No role reaches a table, and PUBLIC reaches nothing.
  const rights = JSON.parse(
    query(`select jsonb_object_agg(role,reached) from (
      select r.rolname as role,jsonb_agg(o.name order by o.name) as reached from pg_roles r join (
        select proname::text as name,oid,true as routine from pg_proc where pronamespace='campaign'::regnamespace
        union all select relname::text,oid,false from pg_class
          where relnamespace='campaign'::regnamespace and relkind in ('r','v')
      ) o on case when o.routine then has_function_privilege(r.oid,o.oid,'execute')
        else has_table_privilege(r.oid,o.oid,'select,insert,update,delete') end
      where r.rolname like 'campaign\\_%' and r.rolname<>'campaign_owner' group by r.rolname) mine;`),
  );
  assert.deepEqual(rights, {
    campaign_approvals: ['import_approval'],
    campaign_audit: ['audit_evidence', 'media_audit'],
    campaign_inputs: [
      'creative_feed',
      'market_context',
      'media_close',
      'media_period',
      'media_policy',
      'media_route',
      'performance',
      'work',
    ],
    campaign_orders: ['import_orders'],
    campaign_plan: ['administer'],
    campaign_register: ['journal'],
    campaign_reports: ['report_store'],
    campaign_settlement: ['open_attempt', 'settle_existing_attempt'],
    campaign_studies: ['creative_store', 'experiments'],
  });
  const password = randomBytes(24).toString('hex');
  for (const [user, role] of [
    ['media_read', 'campaign_inputs'],
    ['media_reports', 'campaign_reports'],
  ])
    query(`create role ${user} login password '${password}' in role ${role};`);
  refusal('set role media_read; select * from campaign.media_daily_revision;', /permission denied/);
  refusal("set role media_read; select campaign.journal('commitPool','{}');", /permission denied/);

  // Two connections store two reviews at once. One holds its €12, and the other is told that its view is old.
  query(release());
  const race = async (caseId) => {
    const statement = `begin;${raiseEvening(caseId)} select pg_sleep(0.3);commit;`;
    return JSON.parse((await tool('docker', [...sql, '-c', statement])).stdout);
  };
  const outcomes = await Promise.all([race('PACE-19'), race('PAIR-19')]);
  assert.deepEqual(outcomes.map(({ status, reason }) => `${status} ${reason}`).sort(), [
    'held selected',
    'hold stale_allocation',
  ]);
  assert.equal(query('select sum(held_cents) from campaign.media_proposal;'), '1200');
  query(administer('freeze', {}));
  console.log(
    'PostgreSQL 17 passed the register tests, the rights of each role and two reviews at once.',
  );
  const host = '127.0.0.1';
  const port = execFileSync('docker', ['port', db, '5432/tcp'], { encoding: 'utf8' })
    .trim()
    .split(':')
    .at(-1);
  const login = (user) => {
    const file = join(scratch.path, user + '.json');
    const fields = { host, port, user, database: 'postgres', password, ca: '' };
    writeFileSync(file, JSON.stringify(fields), { mode: 0o600 });
    return file;
  };
  const checks = [join(import.meta.dirname, '../check-campaigns.mjs'), login('media_read'), db];
  execFileSync(process.execPath, [...checks, login('media_reports')], {
    cwd: join(scripts, '../../..'),
    env: { ...process.env, CERNANTO_CHECK_PACKAGES: '1' },
    stdio: 'inherit',
    timeout: 420000,
  });
} finally {
  scratch.remove();
  execFileSync('docker', ['stop', db], { stdio: 'ignore' });
}
