// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { fork, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';
import { journal, lantern, raiseEvening, release } from './lantern.mjs';

function client(db, phase) {
  assert.match(db, /^[a-f0-9]{64}$/);
  assert.ok(['claimed', 'accepted'].includes(phase));
  const docker = (args, input) =>
    execFileSync('docker', args, { encoding: 'utf8', input, timeout: 30000 }).trim();
  assert.equal(
    docker(['inspect', db, '--format', '{{index .Config.Labels "org.cernanto.campaign-test"}}']),
    'isolated',
  );
  const psql = ['psql', '-X', '-qAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-d', phase];
  return { docker, query: (input) => docker(['exec', '-i', db, ...psql], input) };
}

const spend =
  "select campaign.journal('consumeDispatch',jsonb_build_object('attemptId',attempt,'payloadIdentity',evidence))->>'granted' from campaign.media_action";
if (import.meta.main) {
  assert(process.send, 'Run only through the disposable register test');
  const [db, phase] = process.argv.slice(2);
  const { query } = client(db, phase);
  const now = Date.now();
  const at = new Date(now).toISOString();
  query(release() + raiseEvening('PACE-19'));
  query(
    journal('beginAttempt', {
      proposalId: 'PACE-19',
      revision: 1,
      evaluation: {
        caseId: 'PACE-19',
        key: 'LANTERN:G19:B19:2026-10-09',
        action: 'budget',
        accountId: 'LANTERN-EU',
        campaignId: 'G19',
        resourceId: 'B19',
        targetMicros: '132000000',
        proposalRevision: 1,
        manifest: 'CLOSE-9',
        policyDigest: 'policy-B',
        planId: 'P7',
        reviewId: 'PACE-19',
        mappingRevision: query(
          "select body->>'mappingRevision' from campaign.media_case where id='PACE-19'",
        ),
        admissionId: 'ADM-PACE-19',
        observations: [
          { id: 'tickets', at, value: 'on_sale' },
          { id: 'budget', at, value: '120000000' },
        ],
        expiresAt: new Date(now + 30_000).toISOString(),
        calendarBoundary: new Date(now + 3_600_000).toISOString(),
      },
    }),
  );
  assert.equal(query(spend), 'true');
  // The receiver is a separate committed table with no uniqueness or deduplication.
  if (phase === 'accepted') query("insert into public.arrivals values ('B19',132000000)");
  process.send(phase);
  setInterval(() => {}, 60000);
}

/** Interrupt just the test sender and query the two independent records after it dies. */
export async function verifyInterruption(db, phase) {
  const { docker, query } = client(db, phase);
  docker(['exec', db, 'createdb', '-U', 'postgres', phase]);
  query(
    readFileSync(
      join(import.meta.dirname, '../../../solutions/connections/campaign-sql/001-register.sql'),
    ),
  );
  query(lantern());
  query('create table public.arrivals(resource text,amount bigint)');
  const sender = fork(import.meta.filename, [db, phase], {
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const exit = once(sender, 'exit');
  try {
    const at = await Promise.race([
      once(sender, 'message', { signal: AbortSignal.timeout(30000) }),
      exit,
    ]);
    assert.equal(at[0], phase);
  } finally {
    sender.kill('SIGKILL');
    await exit;
  }
  assert.equal(query(spend), 'false');
  assert.equal(query('select state from campaign.media_action'), 'sending');
  assert.equal(query('select count(*) from public.arrivals'), phase === 'accepted' ? '1' : '0');
  assert.equal(query('select sum(held_cents) from campaign.media_proposal'), '1200');
  console.log(
    'Interrupted after ' + phase + '. A second claim was denied and €12 remains reserved.',
  );
}
