// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// Prints the SQL that gives an empty campaign register Lantern Theatre's cases, pools, ticket ledger and first report.
// The cases and pools are the simulated office's own files, so both registers start from the same company.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const office = join(import.meta.dirname, '../../../solutions/campaign-optimization/office/data');
const read = (name) => JSON.parse(readFileSync(join(office, name), 'utf8'));
/** A value as an SQL literal. */
export const quote = (value) =>
  `'${(typeof value === 'string' ? value : JSON.stringify(value)).replaceAll("'", "''")}'`;

/** A statement for one operation of a routine of the register. */
const ask = (routine, operation, args) =>
  `select campaign.${routine}(${quote(operation)},${quote(args)});`;

/** The administrator's statement for one operation. */
export const administer = (operation, args) => ask('administer', operation, args);

/** Everything Lantern's register starts with. Sending stays closed until the administrator releases it. */
export function lantern({ policyDigest = 'policy-B', bidPolicyDigest = 'bid-policy-B' } = {}) {
  const pools = readdirSync(office)
    .filter((name) => name !== 'cases.json')
    .map((name) => [name.replace('.json', ''), read(name)]);
  const reviews = new Set(pools.map(([review]) => review));
  const [, pool] = pools[0];
  const { accountId, currency, timeZone, closedThrough, snapshotId } = pool;
  // The cost and the orders of each day. Beside the pool's days: the evening's open day, which the ledger has not counted,
  // and the two days of the keyword that case BID-17 is about.
  const days = [
    ...pool.campaigns.flatMap(({ id, days }) =>
      days.map((day) => [{ campaignId: id, day: day.date }, day.costCents, day.qualifiedOrders]),
    ),
    [{ campaignId: 'G19', day: '2026-10-10' }, 51000],
    [{ campaignId: 'G19', criterion: 'K17', day: '2026-10-08' }, 18000, 30],
    [{ campaignId: 'G19', criterion: 'K17', day: '2026-10-09' }, 18000, 30],
  ];
  const ledger = {
    accountId,
    basis: 'tickets',
    revision: 1,
    closedThrough,
    rows: days.filter((day) => day.length > 2).map(([key, , orders]) => ({ ...key, orders })),
  };
  const scope = {
    accountId,
    provider: 'campaign-reports',
    currency,
    timeZone,
    definition: 'tickets',
  };
  const page = {
    scope,
    extractId: snapshotId,
    ordinal: 1,
    rows: days.map(([key, cents]) => ({ ...key, costMicros: `${cents}0000`, conversions: '0' })),
  };
  // The ninth is closed since midnight on 14 October. The tenth is due an hour from now.
  const calendar = [
    { day: closedThrough, dueAt: '2026-10-14T00:00:00+02:00' },
    { day: '2026-10-10', dueAt: new Date(Date.now() + 3_600_000).toISOString() },
  ];
  const authority = (caseId) => ({
    admissionId: `ADM-${caseId}`,
    principal: 'lantern-simulation',
    authorized: true,
    freeze: false,
    mode: caseId.startsWith('SHADOW-') ? 'shadow' : 'execute',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    planId: pool.planId,
    proposalRevision: 1,
  });
  return [
    'begin;',
    `insert into campaign.installation(account,time_zone,currency,basis,active_plan,policy_digest,bid_policy_digest,approvers,workspace,channel)
  values(${[accountId, timeZone, currency, 'tickets', pool.planId, policyDigest, bidPolicyDigest].map(quote).join(',')},'{lior,dana}','Lantern','#media-review');`,
    administer('setCalendar', { days: calendar }),
    `select campaign.import_orders(${quote(ledger)});`,
    // The pools name this report, so its extract gets its name here. Everything else about it is the register's own work.
    `insert into campaign.media_extract values(${[snapshotId, scope, ''].map(quote).join(',')},1,1);`,
    ask('report_store', 'stagePage', { page }),
    ask('report_store', 'publishSlice', { extractId: snapshotId, expectedManifest: '' }),
    ...pools.map(([reviewId, body]) => administer('admitPool', { reviewId, pool: body })),
    ...Object.values(read('cases.json'))
      .filter(
        ({ kind, reviewId }) =>
          !['budget', 'exception', 'bid'].includes(kind) || reviews.has(reviewId),
      )
      .map((body) => administer('admitCase', { case: body, authority: authority(body.caseId) })),
    'commit;',
  ].join('\n');
}

/** The administrator's release of Lantern's plan and policies for one hour. */
export const release = ({ policyDigest = 'policy-B', bidPolicyDigest = 'bid-policy-B' } = {}) =>
  administer('release', {
    mode: 'execute',
    planId: 'P7',
    policyDigest,
    bidPolicyDigest,
    enabledActions: ['pause', 'budget', 'bid'],
    writeUntil: new Date(Date.now() + 3_600_000).toISOString(),
  });

/** One operation of the register, as an adapter calls it. */
export const journal = (operation, args) => ask('journal', operation, args);

/** The desk's request to store a review that raises the evening campaign by 10 percent. */
export function raiseEvening(caseId) {
  const pool = read(`${caseId}.json`);
  const decisions = pool.campaigns.map(({ id, budgetId, priority, currentCents }) => {
    const raised = id === 'G19';
    const targetCents = raised ? (currentCents * 11) / 10 : currentCents;
    return {
      id,
      budgetId,
      priority,
      currentCents,
      ordinaryCents: targetCents,
      targetCents,
      increaseCents: targetCents - currentCents,
      action: raised ? 'raise' : 'hold',
      reason: raised ? 'selected' : 'ineligible',
      roomBeforeCents: 0,
      roomAfterCents: 0,
      approvalRequired: false,
    };
  });
  const plan = {
    decisions,
    missing: [],
    complete: true,
    currentCents: 20000,
    proposedCents: 21200,
    roomCents: 1800,
    shortfallCents: 0,
  };
  return journal('commitPool', { reviewId: caseId, expectedVersion: 1, plan, caseId, revision: 1 });
}

if (import.meta.main) console.log(lantern());
