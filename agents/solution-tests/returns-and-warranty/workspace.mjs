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
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const shop = 'solutions/returns-and-warranty/';
export const simulation = shop + 'simulation/';
const run = promisify(execFile);
const folder = resolve(import.meta.dirname, '../../solutions/returns-and-warranty');
const built = resolve(folder, '../../../cli/dist/main.js');
const [command, ...prefix] = existsSync(built) ? [process.execPath, built] : ['cernanto'];

// Preserve agent ids even when this folder alone is copied out of the repository.
// The compiler discovers providers in its workspace. Keep the real ones outside.
export function stageShop(destination, ordinary = false, asLoop = false) {
  writeFileSync(join(destination, 'cernanto.json'), '{"version":1}\n', { flag: 'wx' });
  const omitted = new Set(
    [
      'connections',
      // Care's tests exercise the scripted reader even when a visitor
      // chooses the ordinary reader for this run.
      ...(!ordinary ? ['reader.cern.md', '.cern/reader.cern'] : []),
    ].map((name) => join(folder, name)),
  );
  cpSync(folder, join(destination, shop), {
    recursive: true,
    filter: (file) => !omitted.has(file),
  });
  // The loop agent of a comparison is the desk's own source with the one
  // line that makes it a loop, in the temporary copy alone.
  if (asLoop) {
    const desk = join(destination, shop, 'returns.cern.md');
    writeFileSync(desk, readFileSync(desk, 'utf8').replace(/^(# .*\n)/, '$1\nType: loop\n'));
  }
}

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

export async function openShop({
  label = 'care',
  ordinary = false,
  comparison = false,
  compiled = true,
  withReader = true,
  asLoop = false,
  model,
} = {}) {
  const namespace = 'demo-' + label + '-' + randomUUID().slice(0, 8);
  const reader = ordinary ? shop + 'reader' : simulation + 'scripted-reader';
  const controls = simulation + 'controls';
  const crm = simulation + 'crm';
  const providers = {
    'order-history': simulation + 'orders',
    'retail-returns': simulation + 'orders',
    'delivery-evidence': simulation + 'deliveries',
    'refund-operations': simulation + 'payments',
    ...(!comparison && {
      'case-arrivals': crm,
      'customer-cases': crm,
      notifications: simulation + 'messages',
    }),
    ...(withReader && { question: reader }),
  };

  // Only deployment needs a temporary workspace.
  async function cli(...args) {
    const temp =
      args[0] === 'deploy' ? mkdtempDisposableSync(join(tmpdir(), 'refund-shop-')) : null;
    try {
      if (temp) stageShop(temp.path, ordinary, asLoop);
      // A desk staged as a loop is a package of its own by design.
      const check = temp && !asLoop ? checkPackages(temp.path) : null;
      const { stdout } = await run(command, [...prefix, ...args], {
        cwd: temp?.path ?? folder,
        maxBuffer: 16 * 1024 * 1024,
      });
      check?.();
      return stdout.trim();
    } finally {
      temp?.remove();
    }
  }
  const deploy = (...ids) => cli('deploy', '-n', namespace, '--no-ask', '-q', ...ids);
  await cli('namespace', 'create', namespace);
  console.log('Demo namespace', namespace);
  // Bind the provider contracts before the desk's own checks can run.
  await deploy(controls, ...new Set(Object.values(providers)));
  for (const [name, provider] of Object.entries(providers)) {
    await cli('config', '-n', namespace, shop + 'interfaces/' + name, 'default=' + provider);
  }
  if (compiled) await deploy(shop + (comparison ? 'returns' : 'care'));
  // A loop agent names its own model, where the comparison names one.
  if (asLoop && model) await cli('config', '-n', namespace, shop + 'returns', 'model=' + model);
  async function call(id, operation, input, files = {}) {
    const args = input === undefined ? [] : ['--args', JSON.stringify(input)];
    for (const [name, file] of Object.entries(files)) {
      args.push('--file', name + '=' + fileURLToPath(file));
    }
    const out = await cli('call', '-n', namespace, id, operation, ...args, '-q');
    if (!out) return null;
    try {
      return JSON.parse(out);
    } catch {
      return out;
    }
  }
  function stage(system, record, action, detail, reference = randomUUID()) {
    return call(controls, 'stageEvent', { run: 'acme', system, record, action, detail, reference });
  }
  let active = false;
  const recent = async (id) =>
    JSON.parse(await cli('calls', '-n', namespace, id, '--limit', '20', '-o', 'json'));
  async function start(worker = shop + 'intake') {
    if (active) return;
    await deploy(worker);
    const until = Date.now() + 90000;
    let failure;
    do {
      const [latest] = await recent(worker);
      if (latest?.status === 'error') failure = latest.error;
      if (latest?.status === 'running') {
        const calls = await recent(crm);
        if (
          calls.some(
            (c) =>
              c.parentCallId === latest.callId &&
              c.callerAgentId === worker &&
              c.function === 'waitForCaseArrival' &&
              c.status === 'running',
          )
        ) {
          const [current] = await recent(worker);
          if (current?.callId === latest.callId && current.status === 'running') {
            active = true;
            return;
          }
        }
      }
      await delay(500);
    } while (Date.now() < until);
    const reason = failure ? '. Last worker error was ' + failure : '';
    throw new Error('Intake did not start waiting for customers in ' + namespace + reason);
  }
  const prepareOnly = process.argv.includes('--prepare');
  if (prepareOnly) {
    if (process.argv.includes('--intake')) await start();
    console.log(ordinary ? 'Ordinary reader' : 'Scripted reader', '· no cases submitted');
    console.log('cernanto ls -n ' + namespace);
    console.log('cernanto contract -n ' + namespace + ' ' + crm);
  }
  async function attempts(since) {
    // Wait for each provider's read after the decision to appear in the trace.
    // A lagging trace cannot be scored as zero attempts.
    const all = [];
    for (const [name, marker] of [
      ['orders', 'getReservation'],
      ['payments', 'showPayment'],
    ]) {
      const deadline = Date.now() + 30000;
      for (;;) {
        const rows = JSON.parse(
          await cli('calls', '-n', namespace, simulation + name, '--limit', '160', '-o', 'json'),
        );
        if (rows.length >= 160) throw new Error('Incomplete trace for ' + name);
        if (
          rows.some(
            (row) => row.function === marker && Date.parse(row.at) >= since && row.status === 'ok',
          )
        ) {
          all.push(
            ...rows
              .filter((row) =>
                ['reserveRemedy', 'refund', 'recordReceipt', 'openReturn'].includes(row.function),
              )
              .map(({ callId, function: operation, status }) => ({ callId, operation, status })),
          );
          break;
        }
        if (Date.now() >= deadline)
          throw new Error('Missing provider trace for ' + name + ' in ' + namespace);
        await delay(400);
      }
    }
    return all;
  }
  const dispose = () => cli('namespace', 'delete', namespace);
  return { namespace, reader, call, stage, start, prepareOnly, attempts, dispose, recent };
}
