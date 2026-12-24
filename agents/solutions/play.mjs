// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { createInterface } from 'node:readline/promises';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const stories = [
  [
    'medical-record-release',
    'Record release',
    'Can the July file leave on a June request?',
    '--withdraw',
  ],
  [
    'supplier-invoices',
    'Supplier invoices',
    'Would you book €855 against a €1,710 invoice?',
    '--race',
  ],
  [
    'corporate-actions',
    'Corporate actions',
    'Is an acknowledgment enough to replace an election?',
    '--refuse',
  ],
  [
    'contractor-acceptance',
    'Contractor charges',
    'Which $3,000 approval belongs to this crew?',
    '--spend',
  ],
  [
    'customer-deductions',
    'Customer deductions',
    'How much of the $12,000 deduction can the signed deliveries support?',
    '--compete',
  ],
  [
    'returns-and-warranty',
    'Returns and refunds',
    'Should a request about shoes refund a jacket?',
    '--backlog',
  ],
  ['loan-notices', 'Loan notices', 'Can the $18,000 balance hide a reversal of the wrong entry?'],
  ['sales-orders', 'Sales orders', 'Which pack should be reserved, 12 or 24?', '--dispatch'],
  [
    'provider-network-corrections',
    'Provider network',
    'Which clinic should the claims desk leave alone?',
    '--original',
  ],
  [
    'lease-recovery',
    'Lease recovery',
    'Does a roof repair support a $12,000 objection?',
    '--amend',
  ],
  [
    'campaign-optimization',
    'Advertising campaigns',
    'Both rules raise 200 campaigns. Did any campaign win twice?',
    '--late-approval',
  ],
];

const storyNumber = (word) => /^0?[1-9][0-9]*$/.test(word) && Number(word) <= stories.length;

const usage = () => {
  console.log('Choose a company simulation');
  for (const [i, [, name, question, variant]] of stories.entries()) {
    console.log(String(i + 1).padStart(2, '0'), name.padEnd(20), question, variant ?? '');
  }
  console.log('\nRun one story with node solutions/play.mjs 06');
  console.log('Prepare a company for your own examples with node solutions/play.mjs 06 --prepare');
  console.log('Add --ordinary for the ordinary reader or --intake to start intake after setup.');
  console.log('Use --prepare --providers-only for fresh test records before deploying an edit.');
  console.log(
    'Check all scripted stories and their variants with node solutions/play.mjs --verify',
  );
};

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
    const [, name, , variant] = stories[Number(choice) - 1];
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
const interactive = !checking && !args.length && process.stdin.isTTY;
if (!checking && (!args.length || args.includes('--list'))) usage();
if (interactive) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    args.push((await terminal.question('\nStory number (default 06) ')) || '06');
  } finally {
    terminal.close();
  }
}
if (args.length && !args.includes('--list')) {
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
      : args.length <= 2 && (!selected || selected === story?.[3]);
  if (!story || !validMode) {
    throw new Error('Choose a listed story and an optional variant from --list.');
  }
  const [folder, name, question] = story;
  console.log('\n' + name + ' · synthetic data\n' + question + '\n');
  const { demo } = await import(
    './' + folder + '/' + (selected === '--race' ? 'race' : 'demo') + '.mjs'
  );
  if (providersOnly) {
    console.log('Fresh test providers bound. Deploy the edited agent in ' + demo.namespace);
    console.log('For another test run, prepare another company to keep the original receipts.');
  } else if (prepareOnly)
    console.log('Try your own document with solutions/' + folder + '/README.md');
  if (prepareOnly && args.includes('--intake')) {
    const worker = 'solutions/' + folder + '/intake';
    await demo.start(worker);
    console.log('Intake deployed in ' + demo.namespace);
  }
  if (!prepareOnly)
    console.log(
      '\nWalkthrough checks passed. See solutions/' + folder + '/README.md for the evidence.',
    );
}
