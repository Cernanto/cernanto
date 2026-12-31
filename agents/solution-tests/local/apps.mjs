// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { docker, prepareState, state } from './docker.mjs';
import { seedLoans } from './seed-fineract.mjs';

const project = 'cernanto-solution-apps';
const envFile = join(state, 'apps.env');
const erpAccount = join(state, 'erp.json');
const read = (file) => readFileSync(file, 'utf8');
const names = [
  'IMIS_DB',
  'IMIS_SECRET',
  'ERP_DB',
  'ERP_ADMIN',
  'LENDING_DB',
  'LENDING_MASTER',
  'FIN_ADMIN',
  'FIN_READER',
  'IMIS_READER',
];
function prepare() {
  prepareState();
  if (existsSync(envFile)) return;
  const volumes = docker([
    'volume',
    'ls',
    '-q',
    '--filter',
    'label=com.docker.compose.project=' + project,
  ]);
  if (volumes.trim())
    throw new Error('Restore the original private apps.env before reusing these volumes.');
  const lines = names.map((name) => {
    // Fineract requires mixed case, a digit and a special character.
    const password = name.startsWith('FIN_')
      ? 'Az2!' +
        randomBytes(20)
          .toString('hex')
          .replace(/(.)\1+/g, '$1')
      : 'Cz1' + randomBytes(24).toString('hex');
    return name + '=' + password;
  });
  writeFileSync(envFile, lines.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
}

function compose(args, options) {
  return docker(
    ['compose', '--project-name', project, '--env-file', envFile, '-f', 'apps.yaml', ...args],
    options,
  );
}
const apps = [
  ['erpnext', 8080, 18080, '/api/method/ping'],
  ['fineract', 8080, 18081, '/fineract-provider/actuator/health'],
  ['openimis', 8000, 18083, '/api/api_fhir_r4/'],
];
async function ready([name, internal, port, path]) {
  const host = compose(['port', name, String(internal)]).trim();
  assert.equal(host, '127.0.0.1:' + port, name + ' must be on loopback');
  const until = Date.now() + 180000;
  while (Date.now() < until) {
    const result = await fetch('http://' + host + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    await result?.body?.cancel();
    if (result?.ok) return;
    await delay(2500);
  }
  throw new Error(name + ' is not ready on ' + host);
}

function seedSite(service, args, input) {
  // Never echo the site token, input or the application's raw diagnostic output.
  try {
    return compose(['exec', '-T', service, ...args], {
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 180000,
    });
  } catch {
    throw new Error(
      'Local seed failed for ' +
        service +
        '. Check the site initialization and private account files.',
    );
  }
}
async function seed(settings) {
  const source = (name) => read(join(import.meta.dirname, 'seed-' + name + '.py'));
  const output = seedSite('erp-api', ['env/bin/python', '-'], source('erpnext'));
  const account = output.split('\n').find((line) => line.startsWith('ACCOUNT='));
  if (!account) throw new Error('ERPNext returned no reader account');
  const token = JSON.parse(account.slice('ACCOUNT='.length));
  assert.ok(token.apiKey && token.apiSecret);
  writeFileSync(erpAccount, JSON.stringify(token), { mode: 0o600 });
  await seedLoans(settings);
  seedSite(
    'openimis',
    ['python', 'manage.py', 'shell', '-c', source('openimis')],
    settings.IMIS_READER,
  );
}

async function check(settings) {
  const basic = (password) =>
    'Basic ' + Buffer.from('cernanto-reader:' + password).toString('base64');
  async function get(path, headers) {
    const response = await fetch('http://127.0.0.1:' + path, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw new Error('Reader check failed for ' + path + ' (' + response.status + ')');
    return response.json();
  }
  const { apiKey, apiSecret } = JSON.parse(read(erpAccount));
  const erp = { Authorization: 'token ' + apiKey + ':' + apiSecret };
  for (const [kind, id, count] of [
    ['Purchase Order', 'CERN-PO-1043', 60],
    ['Purchase Receipt', 'CERN-GR-2202', 60],
    ['Sales Order', 'CERN-SO-170', 100],
  ]) {
    const { data } = await get('18080/api/resource/' + encodeURIComponent(kind) + '/' + id, erp);
    assert.equal(data.docstatus, 1);
    assert.equal(data.items[0].qty, count);
    if (kind.startsWith('Purchase')) assert.equal(data.items[0].rate, 28.5);
  }
  console.log(
    'ERPNext · purchase order and receipt agree on 60 units at EUR 28.50, sales order has 100',
  );
  const reader = {
    Authorization: basic(settings.FIN_READER),
    'Fineract-Platform-TenantId': 'default',
  };
  const base = '18081/fineract-provider/api/v1/';
  const { pageItems } = await get(base + 'clients?externalId=CERN-CLIENT-1', reader);
  const client = pageItems.find((row) => row.externalId === 'CERN-CLIENT-1');
  const { loanAccounts } = await get(base + 'clients/' + client.id + '/accounts', reader);
  const loan = loanAccounts.find(
    (x) => x.externalId === 'CERN-LOAN-1' || x.productName === 'Cernanto sample lending',
  );
  const detail = await get(base + 'loans/' + loan.id + '?associations=transactions', reader);
  assert.equal(detail.summary.principalOutstanding, 900);
  assert.equal(
    detail.transactions.filter((t) => t.type.repayment && !t.reversed && t.amount === 100).length,
    1,
  );
  console.log('Fineract · one USD 100 repayment, USD 900 outstanding');
  for (const kind of ['Claim', 'InsurancePlan']) {
    const bundle = await get('18083/api/api_fhir_r4/' + kind + '/?_count=2', {
      Authorization: basic(settings.IMIS_READER),
    });
    assert.equal(bundle.resourceType, 'Bundle');
    assert.equal(bundle.entry.length, 2);
    assert.ok(bundle.entry.every((x) => x.resource?.resourceType === kind && x.resource.id));
  }
  console.log('openIMIS · the reader retrieved claims and insurance plans');
}

const op = process.argv[2] ?? 'status';
if (op === 'up') prepare();
if (!existsSync(envFile)) throw new Error('Run node solution-tests/local/apps.mjs up first.');
const settings = Object.fromEntries(
  read(envFile)
    .trim()
    .split('\n')
    .map((s) => s.split('=')),
);
for (const key of names) {
  if (!settings[key] || (process.env[key] && process.env[key] !== settings[key]))
    throw new Error('Missing or conflicting local value for ' + key);
}
if (op === 'up' || op === 'check') {
  if (op === 'up') compose(['up', '-d'], { stdio: 'inherit' });
  await Promise.all(apps.map(ready));
  if (op === 'up') await seed(settings);
  await check(settings);
} else if (op === 'status') {
  compose(['ps', '-a', '--format', '{{.Service}}  {{.Status}}  {{.Ports}}'], { stdio: 'inherit' });
} else if (op === 'stop') {
  compose(['stop'], { stdio: 'inherit' });
} else throw new Error('Choose up, check, status or stop.');
