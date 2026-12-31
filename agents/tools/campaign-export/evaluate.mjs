// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isDeepStrictEqual } from 'node:util';

const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const here = join(workspace, 'solutions/campaign-optimization');
const id = 'solutions/campaign-optimization/';
const columns = [
  'campaign_id',
  'budget_id',
  'day',
  'cost_minor',
  'qualified_count',
  'complete',
  'source_revision',
];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const check = (condition, message) => {
  if (!condition) throw new Error(message);
};
const integer = (n, what) => {
  check(
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
    what + ' must be a nonnegative integer',
  );
  return n;
};
function identifier(value, what) {
  check(
    typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(value),
    what + ' needs a short nonempty alias',
  );
  return value;
}
function exactKeys(o, allowed, where) {
  check(o && typeof o === 'object' && !Array.isArray(o), where + ' must be an object');
  check(
    Object.keys(o).every((k) => allowed.includes(k)),
    where + ' has an unexpected column or instruction. Use the sample schema.',
  );
}
function day(t, where) {
  check(
    typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t),
    where + ' needs a local date YYYY-MM-DD',
  );
  const ms = Date.parse(t + 'T00:00:00Z');
  check(
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === t,
    where + ' is not a calendar day',
  );
  return t;
}
function prior(t, count) {
  const r = new Date(t + 'T00:00:00Z');
  r.setUTCDate(r.getUTCDate() - count);
  return r.toISOString().slice(0, 10);
}
function localDate(instant, zone) {
  check(
    typeof instant === 'string' &&
      /T.*(Z|[+-]\d\d:\d\d)$/.test(instant) &&
      Number.isFinite(Date.parse(instant)),
    'Use an asOf instant with a timezone offset',
  );
  day(instant.slice(0, 10), 'asOf');
  check(typeof zone === 'string' && zone.length > 0, 'A reporting timezone is required');
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}
function csv(source) {
  const records = [];
  let row = [],
    field = '',
    mode = 'start';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (mode === 'quoted') {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else mode = 'end';
      } else field += ch;
      continue;
    }
    if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(field);
      field = '';
      mode = 'start';
      if (ch !== ',') {
        if (ch === '\r' && source[i + 1] === '\n') i++;
        records.push(row);
        row = [];
      }
      continue;
    }
    check(mode !== 'end', 'Unexpected text after quoted field in record ' + (records.length + 1));
    if (ch === '"') {
      check(mode === 'start', 'Unexpected quote in record ' + (records.length + 1));
      mode = 'quoted';
    } else {
      field += ch;
      mode = 'value';
    }
  }
  check(mode !== 'quoted', 'Close the final quoted field');
  if (row.length || mode !== 'start') records.push([...row, field]);
  const header = records.shift();
  check(
    header?.length && header.every(Boolean) && new Set(header).size === header.length,
    'A unique CSV header is required',
  );
  return records.map((r, i) => {
    check(r.length === header.length, 'Column count at record ' + (i + 2));
    return Object.fromEntries(r.map((v, j) => [header[j], v]));
  });
}
function read(file) {
  check(
    typeof file === 'string' && file && !file.includes('://'),
    'Supply a local CSV or JSON path',
  );
  const p = realpathSync(file),
    info = statSync(p);
  check(info.isFile() && info.size <= 64 * 1024 * 1024, 'Use a regular input file up to 64 MiB');
  return readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
}
function json(s, label) {
  try {
    return JSON.parse(s);
  } catch {
    throw new Error('Invalid ' + label + ' JSON. Check the sample structure.');
  }
}
const memberFields = [
  'id',
  'budgetId',
  'name',
  'currentCents',
  'priority',
  'eligible',
  'dedicated',
  'frozen',
  'cooling',
  'inventory',
  'verifiedPause',
  'exceptionCents',
  'evidence',
  'actualCents',
];
const planFields = [
  'profile',
  'provider',
  'tenant',
  'allocationId',
  'accountId',
  'currency',
  'timeZone',
  'asOf',
  'closedThrough',
  'snapshotId',
  'planId',
  'settingsLimitCents',
  'openHoldsCents',
  'maximumCpaCents',
  'lowerCpaCents',
  'minimumTargetCents',
  'maximumTargetCents',
  'minimumOrders',
  'manualReview',
  'campaigns',
  'definition',
  'columns',
  'unit',
  'certifiedThrough',
  'assumptions',
];
const spoken = (date) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(date + 'T00:00:00Z'),
  );
/** The displayed cost of one order. The policy itself compares the unrounded amounts. */
function price(cents, orders) {
  const euros = cents / orders / 100;
  const exact = cents % orders === 0;
  return (
    (exact ? '' : 'about ') + '€' + (exact && Number.isInteger(euros) ? euros : euros.toFixed(2))
  );
}
/** What a campaign still needs before its two latest closed days can be judged, or nothing. */
function outstanding(campaign, dates, outcome) {
  const rows = dates.map((date) => campaign.days.find((d) => d.date === date));
  const lacking = dates.filter((_, i) => !rows[i]?.complete);
  if (!lacking.length) return null;
  const known = rows.find((row) => row?.complete);
  if (!known)
    return campaign.name + ' needs complete results for ' + lacking.map(spoken).join(' and ') + '.';
  const provisional = rows.some((row) => row && !row.complete);
  return [
    campaign.name + ' needs',
    provisional ? 'a complete ' + spoken(lacking[0]) + '.' : spoken(lacking[0]) + ' as well.',
    known.qualifiedOrders
      ? `Its ${spoken(known.date)} cost was ${price(known.costCents, known.qualifiedOrders)} per ${outcome}.`
      : `It had no qualified ${outcome} on ${spoken(known.date)}.`,
  ].join(' ');
}
/** Validate a read-only local export and pin its reporting dates before replay. */
export function normalize(plan, raw, isCsv = false) {
  exactKeys(plan, planFields, 'Plan');
  const mobile = plan.profile === 'mobile-d7';
  check(mobile || plan.profile === 'theatre', 'Select theatre or mobile-d7');
  check(
    plan.definition === (mobile ? 'first-paid-by-d7' : 'confirmed-ticket-orders'),
    'Use the matching outcome definition for the selected profile',
  );
  check(plan.currency === 'EUR' && plan.unit === 'cent', 'Use integer EUR cents in one account');
  for (const key of [
    'provider',
    'tenant',
    'allocationId',
    'accountId',
    'snapshotId',
    'planId',
    'definition',
  ])
    identifier(plan[key], key);
  for (const key of [
    'settingsLimitCents',
    'openHoldsCents',
    'maximumCpaCents',
    'lowerCpaCents',
    'minimumTargetCents',
    'maximumTargetCents',
    'minimumOrders',
  ])
    integer(plan[key], key);
  check(
    plan.maximumCpaCents > 0 && plan.maximumCpaCents < plan.lowerCpaCents && plan.minimumOrders > 0,
    'Use a positive maximumCpaCents below lowerCpaCents and a positive order minimum',
  );
  check(
    plan.minimumTargetCents <= plan.maximumTargetCents,
    'Use a minimumTargetCents no larger than maximumTargetCents',
  );
  check(
    plan.manualReview === undefined || typeof plan.manualReview === 'boolean',
    'manualReview must be true or false',
  );
  const today = localDate(plan.asOf, plan.timeZone);
  const through = day(plan.closedThrough, 'closedThrough'),
    cert = day(plan.certifiedThrough, 'certifiedThrough');
  const due = prior(today, mobile ? 8 : 5);
  check(
    cert < today && through <= due && through <= prior(cert, mobile ? 7 : 0),
    'An immature day cannot be certified. Check the as-of date, cohort horizon and ledger.',
  );
  check(
    Array.isArray(plan.campaigns) && plan.campaigns.length > 0,
    'The plan must supply the expected roster',
  );
  const roster = new Map(),
    budgets = new Set(),
    diagnostics = [];
  for (const [i, c] of plan.campaigns.entries()) {
    const label = 'Roster entry ' + (i + 1);
    exactKeys(c, memberFields, label);
    identifier(c.id, label);
    identifier(c.budgetId, label);
    check(
      !roster.has(c.id) && !budgets.has(c.budgetId),
      label + ' has a duplicate campaign or budget',
    );
    check(integer(c.priority, label + ' priority') > 0, label + ' priority must start at 1');
    check(
      integer(c.currentCents, label + ' currentCents') > 0,
      label + ' needs a positive current setting',
    );
    check(
      ['on_sale', 'unavailable', 'blocked', 'unknown', undefined].includes(c.inventory),
      label + ' needs a recognized inventory state',
    );
    if (c.exceptionCents !== undefined) integer(c.exceptionCents, label + ' exceptionCents');
    if (c.actualCents !== undefined) integer(c.actualCents, label + ' actualCents');
    check(
      typeof c.name === 'string' && c.name.length <= 120 && !/[\u0000-\u001f]/.test(c.name),
      label + ' needs a campaign alias',
    );
    for (const key of ['eligible', 'dedicated', 'frozen', 'cooling', 'verifiedPause'])
      if (c[key] !== undefined)
        check(typeof c[key] === 'boolean', label + ' needs true or false for ' + key);
    const e = c.evidence ?? {};
    exactKeys(
      e,
      [
        'eventId',
        'market',
        'app',
        'platform',
        'verified',
        'close',
        'instruction',
        'mapping',
        'available',
        'holds',
        'hidden',
        'at',
      ],
      label + ' evidence',
    );
    if (e.at !== undefined) localDate(e.at, plan.timeZone);
    const age = Date.parse(plan.asOf) - Date.parse(e.at);
    const known = e.verified === true && age >= 0 && age < 60000;
    const scoped = mobile
      ? ['market', 'app', 'platform'].every((k) => typeof e[k] === 'string' && e[k])
      : typeof e.eventId === 'string' && e.eventId.length > 0;
    const inventory =
      !known || !scoped || e.mapping !== true || typeof e.available !== 'boolean'
        ? 'unknown'
        : !mobile && (e.holds !== 0 || e.hidden !== false)
          ? 'blocked'
          : e.available
            ? 'on_sale'
            : 'unavailable';
    const eligible =
      !(e.close === true && e.available === true) &&
      c.eligible === true &&
      c.frozen !== undefined &&
      c.cooling !== undefined &&
      c.inventory === inventory;
    const verifiedPause =
      eligible &&
      !mobile &&
      inventory === 'unavailable' &&
      e.close === true &&
      e.instruction === true &&
      c.verifiedPause === true;
    if (!known || !eligible || inventory === 'unknown')
      diagnostics.push(c.id + ': incomplete or conflicting eligibility evidence');
    const { actualCents, evidence, ...facts } = c;
    roster.set(c.id, {
      ...facts,
      days: [],
      inventory,
      eligible,
      dedicated: c.dedicated === true,
      cooling: c.cooling !== false,
      frozen: c.frozen !== false,
      verifiedPause,
    });
    budgets.add(c.budgetId);
  }
  const assumptions = plan.assumptions ?? [];
  check(Array.isArray(assumptions), 'Use a list of explicit operator assumptions');
  const included = new Set();
  for (const a of assumptions) {
    exactKeys(a, ['id', 'assumeOnSale', 'why'], 'Assumption');
    const campaign = roster.get(a.id);
    check(
      campaign &&
        campaign.inventory === 'unknown' &&
        !included.has(a.id) &&
        a.assumeOnSale === true &&
        typeof a.why === 'string' &&
        a.why.trim().length > 0 &&
        a.why.length <= 250,
      'An assumption needs one unknown campaign and a reason',
    );
    included.add(a.id);
  }
  const names = plan.columns ?? {};
  exactKeys(names, columns, 'Column map');
  const keys = columns.map((k) => names[k] ?? k);
  check(
    keys.every((v) => typeof v === 'string' && /^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,79}$/u.test(v)) &&
      new Set(keys).size === keys.length,
    'Use distinct input column names',
  );
  const source = isCsv ? csv(raw) : json(raw, 'campaign');
  check(Array.isArray(source) && source.length, 'Supply campaign-day records');
  const seen = new Set();
  const number = (v, k) => integer(isCsv && /^(0|[1-9]\d*)$/.test(v) ? Number(v) : v, k);
  for (const [i, r] of source.entries()) {
    const label = 'Record ' + (i + (isCsv ? 2 : 1));
    exactKeys(r, keys, label);
    check(
      keys.every((k) => Object.hasOwn(r, k)),
      label + ' is missing a required column',
    );
    const [campaign, budget, date, cost, count, complete, rev] = keys.map((k) => r[k]);
    const c = roster.get(campaign);
    check(c && c.budgetId === budget, label + ' has no unique matching roster identity and budget');
    day(date, label);
    check(date <= today, label + ' is in the future');
    const unique = campaign + '|' + date;
    check(!seen.has(unique), label + ' repeats a campaign day. Reconcile the input first.');
    seen.add(unique);
    const closed = isCsv
      ? complete === 'true'
        ? true
        : complete === 'false'
          ? false
          : null
      : complete;
    check(typeof closed === 'boolean', label + ' must specify completeness');
    check(!closed || date <= through, label + ' after the cutoff must remain provisional');
    c.days.push({
      date,
      costCents: number(cost, label + ' cost'),
      qualifiedOrders: number(count, label + ' count'),
      complete: closed,
      revision: identifier(rev, label + ' revision'),
    });
  }
  const campaigns = [];
  for (const c of roster.values()) {
    c.days.sort((a, b) => a.date.localeCompare(b.date));
    // A campaign without its results still counts in the total. The policy holds it by itself.
    const need = c.verifiedPause
      ? null
      : outstanding(c, [prior(through, 1), through], mobile ? 'purchaser' : 'order');
    if (need) diagnostics.push(c.id + ': ' + need);
    campaigns.push(c);
  }
  const {
    tenant,
    provider,
    profile,
    columns: map,
    unit,
    definition,
    assumptions: declared,
    certifiedThrough,
    ...facts
  } = plan;
  return {
    pool: { ...facts, campaigns, expectedCampaignIds: [...roster.keys()], minimumClosedDay: due },
    diagnostics,
  };
}

const localCLI = resolve(workspace, '../cli/dist/main.js');
/** The checkout's own CLI where there is one, or the installed one. */
export const cli = existsSync(localCLI) ? [process.execPath, localCLI] : ['cernanto'];
/** Run only against the machine's selected local namespace, using stdin for bulk data. */
export function local(args, input) {
  let result;
  const temp =
    input === undefined ? null : mkdtempDisposableSync(join(tmpdir(), 'campaign-input-'));
  try {
    const argv = args.slice();
    if (temp) {
      const file = join(temp.path, 'input.json');
      const place = argv.indexOf('--from');
      check(place >= 0 && argv[place + 1] === '-', 'Bulk input needs a local argument file');
      writeFileSync(file, JSON.stringify(input), { mode: 0o600, flag: 'wx' });
      argv[place + 1] = file;
    }
    result = spawnSync(cli[0], [...cli.slice(1), '--context', 'local', ...argv], {
      cwd: workspace,
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 64 * 1024 * 1024,
    });
  } finally {
    temp?.remove();
  }
  check(
    result.status === 0,
    'Local ' +
      args[0] +
      ' failed. Verify your local plane, namespace and packaged agents.' +
      (input === undefined
        ? ' ' + (result.stderr || '').slice(0, 260)
        : ' ' +
          String(result.error?.code ?? result.signal ?? result.status) +
          ' ' +
          ((result.stderr || '').match(/error \([a-z-]+\)/)?.[0] ?? '')),
  );
  if (args[0] === 'config' || args[0] === 'context') return result.stdout.trim();
  return json(result.stdout, 'local response');
}
/** Verify both local source identities and the runtime's loaded composition. */
export function identity(namespace) {
  check(/^[a-z][a-z0-9-]*$/.test(namespace), 'Specify a local namespace');
  const agent = (name) => local(['contract', '-n', namespace, id + name, '-o', 'json']);
  const replay = agent('replay'),
    policy = agent('policy');
  for (const [name, actual] of Object.entries({ replay, policy })) {
    check(
      actual.verified && actual.agentId === id + name && actual.namespace === namespace,
      'A verified local ' + name + ' is required',
    );
    const source = readFileSync(join(here, name + '.cern.md'));
    check(
      actual.sourceHash === sha(source),
      'The installed ' + name + ' differs from this release',
    );
    check(
      actual.type === (name === 'policy' ? 'module' : 'task') &&
        isDeepStrictEqual(actual.uses, name === 'policy' ? [] : [id + 'policy']),
      'Review unexpected dependencies on ' + name,
    );
    const bundle = join(here, '.cern', name + '.cern');
    // A verification stamp can change package bytes without changing the deployed program.
    if (sha(readFileSync(bundle)) !== actual.digest.slice(7)) {
      for (const verb of ['compiled', 'source']) {
        const installed = local([verb, '-n', namespace, id + name, '-o', 'json']);
        const supplied = local([verb, bundle, '-o', 'json']);
        check(
          isDeepStrictEqual(installed.files, supplied.files) &&
            Object.keys(installed.files).length > 0,
          'Reinstall the released ' + name + ' package before replay',
        );
      }
    }
  }
  check(
    replay.composition?.[id + 'policy'] === policy.digest,
    'The policy is still rolling. Wait for matching versions and retry.',
  );
  return { namespace, replayDigest: replay.digest, policyDigest: policy.digest };
}
/** Run a frozen snapshot and verify the answer against the expected artifacts. */
export function replay(pool, expected) {
  const result = local(
    ['call', '-n', expected.namespace, id + 'replay', 'reviewPool', '--from', '-', '-q'],
    pool,
  );
  check(
    result.replayDigest === expected.replayDigest && result.policyDigest === expected.policyDigest,
    'Composition changed during the call. Discard this result.',
  );
  return result;
}
function field(value) {
  const s = String(value ?? '');
  return (
    '"' +
    (/^[\s]*[=+@\-\t\r]/.test(s) && typeof value === 'string' ? "'" : '') +
    s.replaceAll('"', '""') +
    '"'
  );
}
function reportRows(plan, pool, result, previous) {
  const index = new Map(result.decisions.map((d) => [d.id, d]));
  const prior = new Map((previous?.decisions ?? []).map((r) => [r.id, r]));
  return plan.campaigns.map((c) => {
    const d = index.get(c.id);
    check(d, 'The review has no decision for ' + c.id);
    const { days } = pool.campaigns.find((x) => x.id === c.id);
    return {
      id: c.id,
      name: c.name,
      budgetId: c.budgetId,
      priority: c.priority,
      currentCents: c.currentCents,
      ordinaryCents: d.ordinaryCents,
      targetCents: d.targetCents,
      action: d.action,
      reason: d.reason,
      roomBeforeCents: d.roomBeforeCents,
      roomAfterCents: d.roomAfterCents,
      approvalRequired: d.approvalRequired,
      priorCents: prior.get(c.id)?.targetCents ?? null,
      actualCents: c.actualCents ?? null,
      observations: days.map((o) => ({
        ...o,
        eligiblePeriod: o.date <= pool.closedThrough && o.complete,
      })),
    };
  });
}
// The company chose these values. Everything else in a review was observed at its cutoff.
const chosen = [
  'planId',
  'settingsLimitCents',
  'maximumCpaCents',
  'lowerCpaCents',
  'minimumTargetCents',
  'maximumTargetCents',
  'minimumOrders',
  'manualReview',
];
const observed = ['snapshotId', 'asOf', 'closedThrough', 'openHoldsCents'];
const state = [
  'currentCents',
  'eligible',
  'dedicated',
  'frozen',
  'cooling',
  'inventory',
  'verifiedPause',
];
/** Say what moved between two reviews of the same pool, apart for data, settings and code. */
export function changesBetween(before, after) {
  const moved = (label, fields, a, b) =>
    fields
      .filter((field) => a[field] !== b[field])
      .map((field) => `${label}${field} ${a[field] ?? 'none'} → ${b[field] ?? 'none'}`);
  const facts = (d) =>
    d
      ? `${d.costCents} cents for ${d.qualifiedOrders}${d.complete ? '' : ', provisional'}`
      : 'no record';
  const data = moved('', observed, before.pool, after.pool);
  const settings = moved('', chosen, before.pool, after.pool);
  const earlier = new Map(before.pool.campaigns.map((c) => [c.id, c]));
  let relabelled = 0;
  for (const c of after.pool.campaigns) {
    const old = earlier.get(c.id);
    if (!old) {
      settings.push(c.id + ' joined the plan');
      continue;
    }
    earlier.delete(c.id);
    check(
      old.budgetId === c.budgetId,
      'Different budget for ' + c.id + ', compare mappings before policies.',
    );
    settings.push(...moved(c.id + ' ', ['priority', 'exceptionCents'], old, c));
    data.push(...moved(c.id + ' ', state, old, c));
    const [was, is] = [old, c].map(({ days }) => new Map(days.map((d) => [d.date, d])));
    for (const date of new Set([...was.keys(), ...is.keys()])) {
      const [a, b] = [was.get(date), is.get(date)];
      if (facts(a) !== facts(b)) data.push(`${c.id} ${date} ${facts(a)} → ${facts(b)}`);
      else if (a.revision !== b.revision) relabelled++;
    }
  }
  if (relabelled) data.push(relabelled + ' unchanged records from another source revision');
  settings.push(...[...earlier.keys()].map((id) => id + ' left the plan'));
  const code = moved('', ['policyDigest', 'replayDigest'], before.manifest, after.manifest);
  return { data, settings, code, separateScenario: data.length > 0 };
}
/** Collect a private report in a new directory. Never turn reports into operating cases. */
export function evaluate(options) {
  const ns = options.namespace ?? 'campaigns';
  const input = read(options.input);
  const plan = json(read(options['plan-file']), 'plan');
  const normalized = normalize(plan, input, options.input.toLowerCase().endsWith('.csv'));
  const { pool, diagnostics } = normalized;
  if (options['validate-only']) return { valid: true, members: pool.campaigns.length, diagnostics };
  check(options.shadow === true, 'Only --shadow can evaluate an export');
  check(
    typeof options.out === 'string' && !existsSync(options.out),
    'Select a new local --out directory outside the checkout',
  );
  const parent = realpathSync(dirname(resolve(options.out)));
  const external = (p) => {
    check(
      p !== workspace && !p.startsWith(workspace + sep),
      'Keep private data outside the workspace',
    );
    for (let a = p; ; a = dirname(a)) {
      check(!existsSync(join(a, '.git')), 'Keep private data outside Git');
      if (dirname(a) === a) break;
    }
  };
  external(parent);
  for (const file of [options.input, options['plan-file']]) {
    const real = realpathSync(file);
    if (!real.startsWith(join(here, 'samples', 'portfolio') + sep)) external(dirname(real));
  }
  const priorPath = options['compare-to'];
  if (priorPath) external(realpathSync(priorPath));
  const earlier = (file) => json(read(join(priorPath, file)), 'earlier report');
  const prev = priorPath
    ? { ...earlier('report.json'), manifest: earlier('manifest.json'), pool: earlier('input.json') }
    : null;
  const scope = {
    tenant: plan.tenant,
    profile: plan.profile,
    provider: plan.provider,
    accountId: pool.accountId,
    allocationId: pool.allocationId,
    definition: plan.definition,
    currency: pool.currency,
    zone: pool.timeZone,
  };
  if (prev)
    check(
      isDeepStrictEqual(scope, prev.manifest.scope),
      'Comparison needs the same account, pool and outcome definition',
    );
  const expected = identity(ns);
  const { result, callId } = replay(pool, expected);
  const manifest = {
    ...expected,
    callId,
    scope,
    asOf: pool.asOf,
    closedThrough: pool.closedThrough,
    snapshotId: pool.snapshotId,
    planId: pool.planId,
    planHash: sha(JSON.stringify(plan)),
    exportHash: sha(input),
    mapping: plan.columns ?? {},
    assumptions: plan.assumptions ?? [],
  };
  const comparison = prev && {
    planId: prev.manifest.planId,
    snapshotId: prev.manifest.snapshotId,
    callId: prev.manifest.callId,
    ...changesBetween(prev, { pool, manifest }),
  };
  const decisions = reportRows(plan, pool, result, prev);
  const totals = {
    currentCents: plan.campaigns.reduce((s, c) => s + c.currentCents, 0),
    proposedCents: decisions.reduce((s, d) => s + d.targetCents, 0),
    roomCents: result.roomCents,
    shortfallCents: result.shortfallCents,
    byReason: Object.fromEntries(
      Object.entries(Object.groupBy(decisions, (c) => c.reason)).map(([key, v]) => [key, v.length]),
    ),
  };
  for (const item of decisions) {
    item.currentMicros = (BigInt(item.currentCents) * 10000n).toString();
    item.outstanding = diagnostics.filter((msg) => msg.startsWith(item.id + ': '));
  }
  if (plan.assumptions?.length) {
    // Keep the strict answer. A second, labelled pass can change the competition for every member.
    const scenario = structuredClone(pool);
    for (const a of plan.assumptions) {
      const c = scenario.campaigns.find((row) => row.id === a.id);
      if (c) {
        c.inventory = 'on_sale';
        c.verifiedPause = false;
      }
    }
    const hypothetical = replay(scenario, expected);
    manifest.illustration = { callId: hypothetical.callId, complete: hypothetical.result.complete };
    const alternatives = reportRows(plan, scenario, hypothetical.result, null);
    for (const row of decisions) {
      const alt = alternatives.find((r) => r.id === row.id);
      row.scenario = 'Illustration only';
      row.assumedCents = alt.targetCents;
      row.assumedReason = alt.reason;
    }
  }
  const report = {
    mode: 'shadow',
    manifest,
    complete: result.complete,
    totals,
    diagnostics,
    ...(comparison && { comparison }),
    decisions,
  };
  const columns = Object.keys(decisions[0]);
  const table = [
    columns.join(','),
    ...decisions.map((r) =>
      columns
        .map((k) => field(typeof r[k] === 'object' && r[k] !== null ? JSON.stringify(r[k]) : r[k]))
        .join(','),
    ),
  ];
  const listed = (rows) =>
    rows.length > 10
      ? rows.slice(0, 10).join('; ') + '; and ' + (rows.length - 10) + ' more in report.json'
      : rows.join('; ') || 'unchanged';
  const body = [
    'Local replay, no account changes',
    pool.asOf,
    '',
    ...decisions.map((x) =>
      [
        x.name,
        x.currentCents,
        x.targetCents,
        x.action,
        x.reason,
        ...(x.approvalRequired ? ['needs both approvals'] : []),
      ].join('  '),
    ),
    '',
    'All settings in EUR cents.',
    ...diagnostics,
    ...(comparison
      ? [
          '',
          'Compared with plan ' + comparison.planId + ' on snapshot ' + comparison.snapshotId,
          'Data: ' + listed(comparison.data),
          'Settings: ' + listed(comparison.settings),
          'Code: ' + listed(comparison.code),
          comparison.separateScenario
            ? 'The data changed, so this is a separate historical scenario and not the effect of a policy.'
            : 'Both reviews read the same data.',
        ]
      : []),
  ];
  mkdirSync(options.out, { mode: 0o700 });
  for (const [name, contents] of Object.entries({
    'report.json': JSON.stringify(report, null, 2),
    'manifest.json': JSON.stringify(manifest, null, 2),
    'input.json': JSON.stringify(pool, null, 2),
    'decisions.csv': table.join('\r\n'),
    'summary.txt': body.join('\n'),
  })) {
    writeFileSync(join(options.out, name), contents + '\n', { flag: 'wx', mode: 0o600 });
  }
  return {
    mode: 'shadow',
    totals,
    diagnostics,
    ...(comparison && { comparison }),
    output: options.out,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({
      options: Object.fromEntries(
        [
          'input',
          'plan-file',
          'out',
          'namespace',
          'compare-to',
          'validate-only',
          'shadow',
          'plan',
          'compare',
        ].map((k) => [
          k,
          { type: ['validate-only', 'shadow', 'plan'].includes(k) ? 'boolean' : 'string' },
        ]),
      ),
    });
    if (values.plan || values.compare) {
      check(
        !(values.plan && values.compare) &&
          !values.shadow &&
          !values.input &&
          !values['compare-to'] &&
          !values['plan-file'] &&
          !values['validate-only'],
        'Use one replay mode at a time',
      );
      if (values.plan) {
        const path = join(here, 'comparison', 'experiment.json');
        console.log(
          JSON.stringify(
            {
              mode: 'Local only',
              agents: [id + 'policy', id + 'replay'],
              usage:
                '--shadow --namespace campaigns --input export.csv --plan-file plan.json --out NEW_DIRECTORY',
              experiment: existsSync(path)
                ? json(read(path), 'manifest').meta
                : 'Available in the full checkout',
            },
            null,
            2,
          ),
        );
      } else {
        check(values.compare === 'EXP-19', 'Use --compare EXP-19 for the archived comparison');
        check(
          existsSync(join(workspace, 'solution-tests/campaign-optimization/comparison/run.mjs')),
          'EXP-19 needs a full developer checkout',
        );
        const { compare } =
          await import('../../solution-tests/campaign-optimization/comparison/run.mjs');
        console.log(
          JSON.stringify(compare(values.namespace, values.out, { local, replay }), null, 2),
        );
      }
    } else console.log(JSON.stringify(evaluate(values), null, 2));
  } catch (e) {
    console.error(JSON.stringify({ ok: false, error: e.message }));
    process.exitCode = 1;
  }
}
