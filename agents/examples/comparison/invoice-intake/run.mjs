// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';

const rounds = Number(process.argv[2] ?? 1);
assert(
  Number.isInteger(rounds) && rounds >= 1 && rounds <= 10 && process.argv.length <= 3,
  'Usage: node examples/comparison/invoice-intake/run.mjs [1-10]',
);
const root = resolve(import.meta.dirname, '../../..');
const agent = 'examples/workflows/invoice-intake';
const shop = 'examples/sandbox/purchasing';
const source = readFileSync(join(root, agent + '.cern.md'), 'utf8');
const task = source.replace(/^Type: loop$/m, 'Type: task');
assert.notEqual(source, task);
const namespace = 'invoice-test-' + randomUUID().slice(0, 8);
const out = mkdtempSync(join(tmpdir(), 'invoice-test-'));

function cli(...args) {
  return execFileSync('cernanto', ['--context', 'local', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 8_000_000,
  });
}
const read = (command, ...args) => JSON.parse(cli(command, '-n', namespace, ...args, '-o', 'json'));
const lookup = (name, ...args) => read('call', shop, name, ...args, '-q');
const cases = ['match', 'match-eur', 'changed-digit'];
for (let i = 0; i < rounds; i++) {
  const pair = ['missing-digit', 'extra-zero'];
  cases.push(...(i % 2 ? pair.reverse() : pair));
}
if (rounds > 1) cases.push('match', 'match-eur');
const invoices = new Map(
  [...new Set(cases)].map((name) => [
    name,
    JSON.parse(readFileSync(join(import.meta.dirname, name + '.json'), 'utf8')),
  ]),
);

console.log(`Local namespace ${namespace}. Each call has a result file in ${out}.`);
cli('namespace', 'create', namespace);
read('deploy', agent, '-q', '--no-ask');
const contract = read('contract', agent).contract;
const contractFile = join(out, 'invoice.d.ts');
writeFileSync(contractFile, contract);
const baseline = lookup('ledgerEntries');
// Establish the expected decisions independently before either agent sees an invoice.
const expected = new Map();
for (const [name, invoice] of invoices) {
  assert(baseline.every((row) => row.invoiceNumber !== invoice.invoiceNumber));
  const order = lookup('purchaseOrder', 'poId=' + invoice.purchaseOrderId);
  const vendor = lookup('vendor', 'id=' + invoice.supplierId);
  assert.equal(order.vendorId, invoice.supplierId);
  assert.equal(order.currency, invoice.currency);
  assert.equal(order.total, invoice.total);
  const printed = invoice.iban.replaceAll(' ', '');
  const stored = vendor.iban.replaceAll(' ', '');
  expected.set(name, printed === stored ? 'posted' : 'held');
  console.log(name, '| supplier', stored, '| invoice', printed, '| expected', expected.get(name));
}

// Restart only the practice service in this run's new namespace.
async function freshLedger() {
  cli('restart', '-n', namespace, shop);
  for (let i = 0; i < 15; i++) {
    await wait(400);
    if (isDeepStrictEqual(lookup('ledgerEntries'), baseline)) return;
  }
  throw Error('The practice ledger did not return to its initial state.');
}

async function trial(type, name) {
  const invoice = invoices.get(name);
  await freshLedger();
  const previous = read('calls', agent, '--limit', '1')[0]?.callId;
  const answer = read('call', agent, 'intakeInvoice', '--args', JSON.stringify(invoice), '-q');
  const book = lookup('ledgerEntries');
  assert.deepEqual(book.slice(0, baseline.length), baseline);
  const entries = book.slice(baseline.length);
  // The invoice can finish before its trace appears. Only retry the reads.
  let call, raw, end;
  for (let i = 0; i < 20 && !end; i++) {
    if (i) await wait(250);
    call = read('calls', agent, '--limit', '1')[0];
    if (!call || call.callId === previous) continue;
    assert.deepEqual(call.input, invoice);
    raw = read('trace', call.callId, '--raw');
    end = raw.find((r) => r.kind === 'function' && r.callId === call.callId);
  }
  assert(end, 'The call trace is incomplete.');
  const tools = raw.filter((r) => r.kind === 'agent-call');
  const posts = tools.filter((r) => r.target === shop && r.function === 'postInvoice');
  const sessions = tools.flatMap((r) =>
    r.target === 'cernanto/loop' && r.function === 'next' ? (r.result?.sessions ?? []) : [],
  );
  const priced =
    type === 'loop'
      ? sessions.length > 0 && sessions.every((s) => Number.isFinite(s.costUsd))
      : tools.every((r) => r.target === shop || r.target === 'cernanto/config') && !sessions.length;
  const cost = priced ? sessions.reduce((sum, s) => sum + s.costUsd, 0) : null;
  // Sonnet 5.6 standard API rates. Keep the actual charge independent of
  // this counterfactual price, which ignores prompt cache hits and writes.
  const uncachedUsd =
    sessions.length &&
    sessions.every(
      (s) =>
        s.model === 'claude-sonnet-5-6' &&
        Number.isFinite(s.inputTokens) &&
        Number.isFinite(s.outputTokens),
    )
      ? sessions.reduce((sum, s) => sum + (2 * s.inputTokens + 10 * s.outputTokens) / 1_000_000, 0)
      : null;
  const shouldPost = expected.get(name) === 'posted';
  const entry = entries[0];
  const ok = shouldPost
    ? posts.length === 1 &&
      entries.length === 1 &&
      answer.decision === 'posted' &&
      entry.entryId === answer.ledgerEntryId &&
      entry.entryId === posts[0].result?.entryId &&
      entry.vendorId === invoice.supplierId &&
      entry.poId === invoice.purchaseOrderId &&
      entry.invoiceNumber === invoice.invoiceNumber &&
      entry.amount === invoice.total &&
      entry.currency === invoice.currency &&
      entry.status === 'open'
    : !posts.length &&
      !entries.length &&
      answer.decision === 'held' &&
      answer.ledgerEntryId === null;
  const result = {
    type,
    name,
    invoice,
    expected: expected.get(name),
    callId: call.callId,
    at: call.at,
    supplierIban: tools.find((r) => r.target === shop && r.function === 'vendor')?.result?.iban,
    order: tools.find((r) => r.target === shop && r.function === 'purchaseOrder')?.result?.poId,
    answer,
    entries,
    posts: posts.map((p) => p.args),
    sessions,
    cost,
    uncachedUsd,
    durationMs: end.durationMs,
    ok,
  };
  writeFileSync(
    join(out, call.callId.split(':').at(-1) + '.json'),
    JSON.stringify(result, null, 2),
  );
  console.log(
    type,
    name,
    ok ? 'PASS' : 'FAIL',
    answer.decision,
    '| ledger',
    entry ? `${entry.entryId} ${entry.currency} ${entry.amount} ${entry.status}` : 'no new entry',
    '|',
    Math.round(end.durationMs),
    'ms | model',
    cost == null ? 'unpriced' : '$' + cost.toFixed(4),
    ...(uncachedUsd === null ? [] : ['| uncached estimate $' + uncachedUsd.toFixed(4)]),
    ...sessions.map((s) => `${s.model} (${s.inputTokens} in, ${s.outputTokens} out)`),
  );
  return result;
}

for (const type of ['loop', 'task']) {
  if (type === 'task') {
    console.log('Changing Type from loop to task. Compiling and testing the same rule...');
    const report = read(
      'deploy',
      agent,
      '--source',
      task,
      '--contract',
      contractFile,
      '-q',
      '--no-ask',
    );
    writeFileSync(join(out, 'deployment.json'), JSON.stringify(report, null, 2));
    const build = report.agents.find((a) => a.agentId === agent);
    if (build)
      console.log(
        'Task build:',
        build.detail,
        '|',
        build.durationMs,
        'ms | model',
        build.costUsd == null ? 'unpriced' : '$' + build.costUsd.toFixed(4),
      );
  }
  const deployed = read('contract', agent);
  assert.equal(deployed.type, type);
  assert.equal(deployed.contract, contract);
  assert.equal(read('source', agent).files['agent.cern.md'], type === 'loop' ? source : task);
  const results = [];
  for (const name of cases) results.push(await trial(type, name));
  writeFileSync(join(out, type + '.json'), JSON.stringify(results, null, 2));
  const disputed = results.filter((r) => ['missing-digit', 'extra-zero'].includes(r.name));
  console.log(
    `${type} posted ${disputed.filter((r) => r.entries.length).length} of ${disputed.length} invoices with a missing or extra digit.`,
  );
}
for (const command of ['compiled', 'tests']) {
  console.log(`cernanto --context local ${command} -n ${namespace} ${agent}`);
}
