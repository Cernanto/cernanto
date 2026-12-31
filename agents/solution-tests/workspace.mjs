// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  cpSync,
  existsSync,
  globSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const local = fileURLToPath(new URL('../../cli/dist/main.js', import.meta.url));

// Only the temporary copy can change. Verification also rejects a compile.
function checkPackages(dir) {
  if (process.env.CERNANTO_CHECK_PACKAGES !== '1') return;
  const files = () => globSync('**/.cern/*.cern', { cwd: dir });
  const before = new Map(files().map((file) => [file, readFileSync(join(dir, file))]));
  return () => {
    const current = files();
    if (current.length !== before.size)
      throw new Error('The package set changed during verification');
    for (const file of current)
      if (!before.get(file)?.equals(readFileSync(join(dir, file))))
        throw new Error('A supplied package needed recompiling: ' + file);
  };
}

async function cli(...args) {
  const [command, ...parameters] = existsSync(local)
    ? [process.execPath, local, ...args]
    : ['cernanto', ...args];
  // The compiler discovers every implementor in a workspace. Exclude
  // account-backed examples even when an interface has no binding yet.
  const copy =
    args[0] === 'deploy' ? mkdtempDisposableSync(join(tmpdir(), 'solution-demo-')) : null;
  try {
    if (copy) {
      writeFileSync(join(copy.path, 'cernanto.json'), '{"version":1}\n');
      for (const folder of ['interfaces', 'solutions']) {
        cpSync(join(root, folder), join(copy.path, folder), {
          recursive: true,
          filter: (path) =>
            path !== join(root, 'solutions', 'connections') &&
            path !== join(root, 'solutions', 'returns-and-warranty'),
        });
      }
    }
    const check = copy && checkPackages(copy.path);
    const { stdout } = await run(command, parameters, {
      cwd: copy?.path ?? root,
      maxBuffer: 16 * 1024 * 1024,
    });
    check?.();
    return stdout.trim();
  } finally {
    copy?.remove();
  }
}

/**
 * Deploy an independent copy of a walkthrough. Only the packages supplied
 * by the walkthrough are installed. Existing namespaces are never reused.
 *
 * @param {string} label Short solution name.
 * @param {string[]} targets Local ids to deploy.
 * @returns The namespace and a function for calling an agent in it.
 * @example
 * const demo = await openDemo('sales', ['solutions/shared/sales']);
 * await demo.call('solutions/shared/sales', 'getOrderHistory', 'SO-170');
 */
export async function openDemo(label, targets) {
  const prepareOnly = process.argv.includes('--prepare');
  const ordinary = prepareOnly && process.argv.includes('--ordinary');
  const providersOnly = prepareOnly && process.argv.includes('--providers-only');
  const providerFor = (id) => (ordinary ? id.replace(/\/scripted-reader$/, '/reader') : id);
  // A terminal check deploys a subset, so select the same defaults
  // as a standalone installation for just the providers it includes.
  const { defaultImplementors } = JSON.parse(
    readFileSync(new URL('../solutions/workspace.json', import.meta.url), 'utf8'),
  );
  const bindings = Object.fromEntries(
    Object.entries(defaultImplementors).filter(([, id]) => targets.includes(id)),
  );
  const namespace = 'demo-' + label + '-' + randomUUID().slice(0, 8);
  await cli('namespace', 'create', namespace);
  console.log('Demo namespace', namespace);
  const selected = [...new Set(Object.values(bindings).map(providerFor))];
  if (selected.length) await cli('deploy', '-n', namespace, '--no-ask', '-q', ...selected);
  for (const [key, provider] of Object.entries(bindings)) {
    await cli('config', '-n', namespace, key, 'default=' + providerFor(provider));
  }
  // Demo identities, feeds and accounting choices belong to this namespace.
  const settings = {
    'solutions/supplier-invoices/desk': {
      'staff-chat': '#billing',
      'approver-id': 'lior',
      'escalation-id': 'dana',
    },
    'solutions/medical-record-release/desk': { 'staff-chat': '#records' },
    'solutions/corporate-actions/review': { 'feed-id': 'alder' },
  };
  async function configure(id, values) {
    for (const [key, value] of Object.entries(values ?? {}))
      await cli('config', '-n', namespace, id, key + '=' + value);
  }
  for (const target of targets) await configure(target, settings[target]);
  const remaining = targets.map(providerFor).filter((id) => !selected.includes(id));
  if (remaining.length && !providersOnly)
    await cli('deploy', '-n', namespace, '--no-ask', '-q', ...remaining);
  if (prepareOnly) {
    console.log(ordinary ? 'Ordinary reader' : 'Scripted reader', '· no cases submitted');
    console.log('cernanto ls -n ' + namespace);
    console.log('cernanto contract -n ' + namespace + ' solutions/shared/controls');
  }
  async function call(agent, operation, input, files = {}) {
    const args = input === undefined ? [] : ['--args', JSON.stringify(input)];
    for (const [place, path] of Object.entries(files)) {
      args.push('--file', place + '=' + (path instanceof URL ? fileURLToPath(path) : path));
    }
    const out = await cli('call', '-n', namespace, agent, operation, ...args, '-q');
    if (!out) return null;
    try {
      return JSON.parse(out);
    } catch {
      return out;
    }
  }
  async function stage(system, record, action, detail, reference = randomUUID()) {
    return call('solutions/shared/controls', 'stageEvent', {
      run: 'acme',
      system,
      record,
      reference,
      action,
      detail,
    });
  }
  async function start(worker) {
    const area = worker.slice(0, worker.lastIndexOf('/'));
    const second = {
      'solutions/supplier-invoices': 'bank-intake',
      'solutions/customer-deductions': 'payment-intake',
      'solutions/corporate-actions': 'custodian-intake',
      'solutions/loan-notices': 'cash-intake',
      'solutions/lease-recovery': 'credit-intake',
    }[area];
    const workers = second ? [worker, area + '/' + second] : [worker];
    if (area === 'solutions/supplier-invoices')
      await configure(area + '/bank-intake', {
        'accounting-period': '2026-12',
        'bank-account': 'acme',
        entity: 'Acme',
      });
    if (area === 'solutions/corporate-actions')
      for (const id of workers) await configure(id, { 'feed-id': 'alder', account: 'AC-1' });
    await cli('deploy', '-n', namespace, '--no-ask', '-q', ...workers);
    for (const id of workers) console.log('Trace: cernanto trace -n ' + namespace + ' ' + id);
    // Check the running copy's first wait. A retired worker's earlier
    // wait can still be visible after the replacement has failed.
    const sources = {
      'solutions/campaign-optimization/intake': 'solutions/campaign-optimization/office',
      'solutions/supplier-invoices/bank-intake': 'solutions/shared/bank',
      'solutions/customer-deductions/payment-intake': 'solutions/shared/receivables',
      'solutions/corporate-actions/intake': area + '/filings',
      'solutions/corporate-actions/custodian-intake': area + '/announcements',
      'solutions/loan-notices/intake': area + '/mail',
      'solutions/loan-notices/cash-intake': area + '/bank',
      'solutions/lease-recovery/intake': area + '/leases',
      'solutions/lease-recovery/credit-intake': 'solutions/shared/purchasing',
      'solutions/medical-record-release/intake': area + '/requests',
      'solutions/provider-network-corrections/intake': area + '/rosters',
    };
    const recent = async (agent) =>
      JSON.parse(await cli('calls', '-n', namespace, agent, '--limit', '40', '-o', 'json'));
    async function ready(id) {
      const source = sources[id] ?? bindings['solutions/shared/incoming-mail'];
      if (!source) throw new Error('No simulation feed for ' + id);
      const until = Date.now() + 90000;
      let failure;
      do {
        // An outgoing call can end before the new version starts. The
        // last error is useful on timeout, but cannot identify the new run.
        const [latest] = await recent(id);
        if (latest?.status === 'error') failure = latest.error;
        if (latest?.status === 'running') {
          const waits = await recent(source);
          if (
            waits.some(
              (w) =>
                w.parentCallId === latest.callId &&
                w.callerAgentId === id &&
                w.status === 'running' &&
                w.function.startsWith('waitFor'),
            )
          ) {
            const [current] = await recent(id);
            if (current?.callId === latest.callId && current.status === 'running') return;
          }
        }
        await delay(500);
      } while (Date.now() < until);
      const reason = failure ? '. Last worker error was ' + failure : '';
      throw new Error(id + ' did not start waiting on ' + source + ' in ' + namespace + reason);
    }
    await Promise.all(workers.map(ready));
  }
  async function atPause(run, name, submit, intervene) {
    const controls = 'solutions/shared/controls';
    const gate = { run, name };
    await call(controls, 'armPause', gate);
    const result = Promise.resolve().then(submit);
    try {
      const reached = await Promise.race([
        call(controls, 'waitForPause', {
          ...gate,
          deadline: new Date(Date.now() + 20000).toISOString(),
        }),
        result.then((value) => {
          throw new Error(name + ' finished before the pause. Received ' + JSON.stringify(value));
        }),
      ]);
      if (!reached) throw new Error('Did not reach ' + name + ' in namespace ' + namespace);
      await intervene();
    } finally {
      await call(controls, 'releasePause', gate);
    }
    return result;
  }
  return { namespace, call, stage, start, atPause, prepareOnly };
}
