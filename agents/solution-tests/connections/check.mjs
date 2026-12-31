// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { cpSync, existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';
import { readerAccounts } from '../local/accounts.mjs';
import { fixtures } from '../local/files.mjs';
import { purchasingServer } from '../local/purchasing.mjs';

const root = resolve(import.meta.dirname, '../../../agents');
const local = resolve(root, '../cli/dist/main.js');
const [command, ...prefix] = existsSync(local) ? [process.execPath, local] : ['cernanto'];
const run = promisify(execFile);
const namespace = 'company-local-' + randomUUID().slice(0, 8);
const scope = ['-n', namespace];

async function cli(args, cwd = root) {
  const { stdout } = await run(command, [...prefix, '--context', 'local', ...args], {
    cwd,
    timeout: args[0] === 'deploy' ? 420000 : 120000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout.trim();
}

async function deploy(ids) {
  // Use the same source deployment as the walkthroughs. Keep compiler
  // discovery inside these folders and leave the checkout as it was.
  const dir = mkdtempDisposableSync(join(tmpdir(), 'solution-readers-'));
  try {
    writeFileSync(join(dir.path, 'cernanto.json'), '{"version":1}\n');
    // Limit provider discovery to the selected local services.
    const connections = join(root, 'solutions', 'connections');
    const selected = new Set([join(connections, '.cern')]);
    for (const id of ids.filter((id) => id.startsWith('solutions/connections/'))) {
      selected.add(join(root, id + '.cern.md'));
      selected.add(join(connections, '.cern', basename(id) + '.cern'));
    }
    for (const path of [
      'solutions',
      'examples/connections/postgres',
      'examples/connections/postgres.cern.md',
      'examples/connections/.cern/postgres.cern',
    ]) {
      cpSync(join(root, path), join(dir.path, path), {
        recursive: true,
        filter: (file) =>
          file !== join(root, 'solutions', 'returns-and-warranty') &&
          (!file.startsWith(connections + sep) || selected.has(file)),
      });
    }
    await cli(['deploy', ...scope, '--no-ask', '-q', ...ids], dir.path);
  } finally {
    dir.remove();
  }
}

async function call(id, fn, args) {
  const out = await cli(['call', ...scope, id, fn, '--args', JSON.stringify(args), '-q']);
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
}

// Only answer the pending request of this provider in our new local namespace.
// The generated login travels on stdin, never on a command line.
async function firstCall(start, agent, fields) {
  const pending = start();
  const waiting = Symbol();
  // A cold provider may start well after the first few login checks.
  // The call has its own timeout. Keep listening until that call ends.
  for (;;) {
    const value = await Promise.race([pending, pause(1500, waiting)]);
    if (value !== waiting) return value;
    const result = spawnSync(
      command,
      [...prefix, '--context', 'local', 'auth', 'login', ...scope, agent, '--from', '-'],
      {
        cwd: root,
        input: JSON.stringify(fields),
        timeout: 20000,
        stdio: ['pipe', 'ignore', 'ignore'],
      },
    );
    if (result.status === 0) break;
  }
  return pending;
}

async function checkFiles(read) {
  const entries = await read('listFiles', { directory: 'supplier-invoices/samples' });
  for (const name of ['A.pdf', 'H.pdf'])
    assert.ok(entries.some((e) => e.name === name && e.type === 'file'));
  for (const path of fixtures) {
    const file = await read('readFile', { path });
    assert.equal(file.name, basename(path));
    assert.ok(
      Buffer.from(file.bytes, 'base64').equals(readFileSync(join(root, 'solutions', path))),
      path,
    );
  }
  await assert.rejects(() => read('readFile', { path: '../A.pdf' }), {
    code: 1,
    stderr: /parent traversal is refused/i,
  });
}

async function checkChart(read) {
  const patient = 'PT-001';
  const files = await read('listDocuments', patient);
  for (const [visit, query] of [
    ['PT-001-1', '12 June'],
    ['PT-001-2', '12 July'],
  ]) {
    const rows = await read('findVisits', { patient, query });
    assert.deepEqual(
      rows.map((row) => row.visit),
      [visit],
    );
    const document = visit + '-DS';
    assert.ok(
      files.some((row) => row.document === document && row.visit === visit && !row.restricted),
    );
    const data = await read('getDocument', { patient, visit, document });
    const file = join(root, 'solutions/medical-record-release/records/data', document + '.pdf');
    assert.ok(Buffer.from(data, 'base64').equals(readFileSync(file)), document);
  }
  await assert.rejects(
    () => read('getDocument', { patient, visit: 'PT-001-2', document: 'PT-001-1-DS' }),
    { code: 1, stderr: /belong.*visit/i },
  );
}

async function checkPurchases(read) {
  const supplier = await read('getSupplier', 'V-101');
  assert.equal(supplier.contact.email, 'buchhaltung@hafenkaffee.example');
  const order = await read('getOrderEvidence', 'PO-1043');
  assert.equal(order.orderId, 'PO-1043');
  assert.equal(order.supplierId, 'V-101');
  assert.equal(order.supplierId, supplier.id);
  assert.equal(order.lines.length, 1);
  assert.equal(order.currency, 'EUR');
  assert.ok(order.revision);
  const [line] = order.lines;
  assert.deepEqual(
    [line.orderedUnits, line.receivedUnits, line.remainingUnits, line.unitPrice],
    [60, 60, 60, 2850],
  );
  assert.deepEqual(
    order.receipts.map((r) => [r.id, r.lineNumber, r.units]),
    [['GR-2202', line.lineNumber, 60]],
  );
  assert.equal(await read('getOrderEvidence', 'PO-MISSING'), null);
  return order;
}

async function checkLoans(read) {
  const externalId = 'CERN-CLIENT-1';
  const client = await read('findClient', { externalId });
  const loans = await read('listLoans', { externalId });
  const loanId = loans.find((loan) => loan.currency === 'USD' && loan.principal === 1000).id;
  const loan = await read('inspectLoan', { externalId, loanId });
  assert.equal(loan.clientId, client.id);
  assert.equal(loan.outstanding, 900);
  assert.equal(loan.transactions.filter((t) => t.amount === 100 && !t.reversed).length, 1);
  assert.equal(await read('inspectLoan', { externalId: 'UNRELATED', loanId }), null);
}

async function checkClaims(read) {
  const claims = await read('listClaims', { count: 2 });
  assert.equal(claims.length, 2);
  const claim = claims.find((c) => c.identifier === 'CID00001');
  const record = await read('findClaim', { id: claim.id });
  assert.equal(record.id, claim.id);
  assert.equal(record.identifier, claim.identifier);
  assert.equal(record.total, claim.total);
  assert.equal(record.total, 1670);
  assert.deepEqual(record.lineAmounts, [10, 400, 1250]);
  assert.equal((await read('listInsurancePlans', { count: 1 })).length, 1);
}

const pairs = [
  ['shared/file-intake', 'shared/sample-files', ['sftp'], checkFiles],
  ['medical-record-release/chart', 'medical-record-release/records', ['fhir'], checkChart],
  ['loan-notices/servicing', 'loan-notices/loans', ['fineract'], checkLoans],
  [
    'provider-network-corrections/claim-history',
    'provider-network-corrections/plan-claims',
    ['openimis'],
    checkClaims,
  ],
  ['shared/purchase-evidence', 'shared/purchasing', ['postgres', 'erpnext'], checkPurchases],
];
const postgres = 'examples/connections/postgres';
const connection = (service) => 'solutions/connections/' + service;
const solution = (id) => 'solutions/' + id;
assert.match(
  await cli(['context']),
  /^\s*\*?\s*local\s+http:\/\/127\.0\.0\.1:7434\s*$/m,
  'Use a local development plane.',
);
// The company API exercise needs no Docker services or credentials. Change
// only the interface default and compare the complete record, including dates.
async function checkAcme() {
  const server = purchasingServer();
  server.listen(18085, '127.0.0.1');
  await once(server, 'listening');
  try {
    await cli(['namespace', 'create', namespace]);
    try {
      const contract = solution('shared/purchase-evidence');
      const demo = solution('shared/purchasing');
      const custom = connection('acme-purchasing');
      await deploy([demo, custom]);
      const read = (fn, arg) => call(contract, fn, arg);
      await cli(['config', ...scope, contract, 'default=' + demo]);
      const original = await checkPurchases(read);
      await cli(['config', ...scope, contract, 'default=' + custom]);
      assert.deepEqual(await checkPurchases(read), original);
      assert.equal(await read('getSupplier', 'V-MISSING'), null);
      const full = await read('getOrderEvidence', 'PO-1057');
      assert.equal(full.lines[0].remainingUnits, 0);
      const partial = await read('getOrderEvidence', 'PO-2000');
      assert.equal(partial.lines[0].remainingUnits, 40);
      assert.deepEqual(
        partial.reversals.map((r) => [r.id, r.allocationId, r.units]),
        [['CR-1', 'AP-4000', 10]],
      );
      console.log(
        'Matched PO-1043 through both providers. Checked missing records, a fully billed delivery and a partial credit.',
      );
    } finally {
      await cli(['namespace', 'delete', namespace]);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv.includes('--acme')) {
  await checkAcme();
} else {
  const accounts = readerAccounts();
  await cli(['namespace', 'create', namespace]);
  console.log('Local comparison namespace', namespace);
  await deploy([
    ...pairs.flatMap(([, fake, services]) => [solution(fake), ...services.map(connection)]),
  ]);
  for (const [id, fake, services, test] of pairs) {
    const contract = solution(id);
    for (const service of [null, ...services]) {
      const provider = service ? connection(service) : solution(fake);
      await cli(['config', ...scope, contract, 'default=' + provider]);
      let account = accounts[service];
      await test((fn, args) => {
        const start = () => call(contract, fn, args);
        const fields = account;
        account = undefined;
        return fields
          ? firstCall(start, service === 'postgres' ? postgres : provider, fields)
          : start();
      });
      console.log('Passed', contract, 'via', provider);
    }
  }
}
