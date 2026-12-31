// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const stories = [
  ['medical-record-release', 'Record release', '--withdraw'],
  ['supplier-invoices', 'Supplier invoices', '--race'],
  ['corporate-actions', 'Corporate actions', '--refuse'],
  ['contractor-acceptance', 'Contractor charges', '--spend'],
  ['customer-deductions', 'Customer deductions', '--compete'],
  ['returns-and-warranty', 'Returns and refunds', '--backlog'],
  ['loan-notices', 'Loan notices'],
  ['sales-orders', 'Sales orders', '--dispatch'],
  ['provider-network-corrections', 'Provider network', '--original'],
  ['lease-recovery', 'Lease recovery', '--amend'],
  ['campaign-optimization', 'Advertising campaigns', '--late-approval'],
];

const storyNumber = (word) => /^0?[1-9][0-9]*$/.test(word) && Number(word) <= stories.length;

const args = process.argv.slice(2);
if (args[0] === '--verify') {
  const script = fileURLToPath(import.meta.url);
  const run = promisify(execFile);
  const summary = [];
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  // Only remove a namespace after its creator has exited. Retire one
  // at a time while the next story runs and finish before returning.
  let cleanup = Promise.resolve();
  const requested = args.slice(1).filter((s) => s !== '--keep');
  const choices = requested.length ? requested : stories.map((_, i) => String(i + 1));
  const cli = fileURLToPath(new URL('../../cli/dist/main.js', import.meta.url));
  const command = existsSync(cli) ? [process.execPath, cli] : ['cernanto'];
  if (choices.some((choice) => !storyNumber(choice)))
    throw new Error('Use --verify with optional story numbers from 01 to ' + stories.length + '.');
  for (const choice of choices) {
    const [, name, variant] = stories[Number(choice) - 1];
    for (const mode of variant ? ['', variant] : ['']) {
      if (controller.signal.aborted) break;
      const started = performance.now();
      let stdout,
        passed = true;
      try {
        ({ stdout } = await run(process.execPath, [script, choice, ...(mode ? [mode] : [])], {
          env: { ...process.env, CERNANTO_CHECK_PACKAGES: '1' },
          signal: controller.signal,
          maxBuffer: 8 * 1024 * 1024,
        }));
      } catch (error) {
        stdout = error.stdout ?? '';
        passed = false;
        process.exitCode = 1;
        console.error(stdout, error.stderr || error.message);
      }
      const namespace = stdout.match(/^Demo namespace (demo-[a-z0-9-]+-[a-f0-9]{8})$/m)?.[1];
      if (!namespace) {
        passed = false;
        process.exitCode = 1;
      } else if (!args.includes('--keep')) {
        cleanup = cleanup.then(async () => {
          const invoke = (...args) =>
            run(command[0], [...command.slice(1), ...args], { timeout: 180000 });
          try {
            await invoke('namespace', 'delete', namespace);
          } catch (error) {
            // A reply can be lost after the agents have stopped. Check
            // the record before finishing an empty trial namespace.
            try {
              const { stdout } = await invoke('namespace', '-o', 'json');
              const left = JSON.parse(stdout).namespaces.find((row) => row.name === namespace);
              if (!left) return;
              if (left.agents === 0) {
                await invoke('namespace', 'delete', namespace);
                return;
              }
            } catch (retryError) {
              console.error(retryError.message);
            }
            console.error('Could not remove this trial', namespace, error.stderr || error.message);
            process.exitCode = 1;
          }
        });
      }
      const result = {
        name,
        mode: mode || 'default',
        namespace,
        passed,
        seconds: Math.round(performance.now() - started) / 1000,
      };
      summary.push(result);
      console.log(JSON.stringify(result));
    }
  }
  await cleanup;
  process.off('SIGINT', interrupt);
  process.off('SIGTERM', interrupt);
  if (controller.signal.aborted) process.exitCode = 1;
  console.table(summary);
  args.length = 0;
}
const checking = process.argv[2] === '--verify';
if (!checking && !args.length) throw new Error('Supply --verify or a numbered test case.');
if (args.length) {
  const [choice, selected] = args;
  const story = storyNumber(choice) && stories[Number(choice) - 1];
  const prepareOnly = selected === '--prepare';
  const providersOnly = prepareOnly && args.includes('--providers-only');
  const validMode = providersOnly
    ? args.length === 3
    : prepareOnly
      ? args
          .slice(2)
          .every(
            (option, i, options) =>
              ['--ordinary', '--intake'].includes(option) && options.indexOf(option) === i,
          )
      : args.length <= 2 && (!selected || selected === story?.[2]);
  if (!story || !validMode) {
    throw new Error('Unknown test case or variant.');
  }
  const [folder, name] = story;
  console.log('Verifying', name);
  const { demo } = await import(
    './' + folder + '/' + (selected === '--race' ? 'race' : 'scenario') + '.mjs'
  );
  if (prepareOnly && args.includes('--intake')) {
    const worker = 'solutions/' + folder + '/intake';
    await demo.start(worker);
    console.log('Intake deployed in ' + demo.namespace);
  }
}
