// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Parse the `cernanto-agent` arguments from bin.ts. The host job reads the last stderr line as the
// failure reason, so print the stack first and repeat the reason on its own line. Invalid
// arguments get one usage line. Send the full `--help` text to stdout.

import {
  HOST_AGENT,
  detach,
  hostJobAlone,
  prepareRestore,
  stopHost,
} from '@cernanto/runtime-lib/host';
import { prepare, materializeAsked } from '../prepare.js';
import { installation } from '../release-agents.js';
import { ownRelease, run } from './main.js';
import { MACHINE_USAGE } from './words.js';

const USAGE = `cernanto-agent <version> <copy> <attempt> | ${HOST_AGENT} | --detach <what to run> | --prepare <version> <copy> | --materialize | --stop [--grace <ms>] | ${MACHINE_USAGE}`;

const HELP = `cernanto-agent: runs one package as one process

  cernanto-agent <version> <copy> <attempt>      Start the copy assigned to this slot.
  cernanto-agent ${HOST_AGENT}                   Run the host job from the installed release.
  cernanto-agent --detach <what to run>          Start either of the above in a separate process.
  cernanto-agent --prepare <version> <copy>      Prepare a copy's folder for a restore.
  cernanto-agent --materialize                   Read a launch request from standard input,
                                                 prepare a private folder and exit.
  cernanto-agent --stop [--grace <ms>]           Stop the host job, then its remaining copies.
                                                 The default grace period is 40 seconds.
  cernanto-agent --measure                       Read process records from standard input and
                                                 report usage for each process and its children.
  cernanto-agent --end [--at-once | --left-only] <pid> <start> <boot> [<word>]
                                                 Stop a recorded process and clean up any
                                                 processes left by its launch.
  cernanto-agent --end --many                    Read stop requests from standard input and
                                                 report a result for each one.
  cernanto-agent --toolbox <folder> <program> ...
                                                 Create or update a coding assistant's toolbox.
`;

/** Print the `cernanto-agent` usage line for unsupported arguments. */
class WrongUse extends Error {}

/** Allow 40 seconds for copies to stop unless the caller overrides the grace period. */
const STOP_GRACE_MS = 40_000;

const whole = (word: string | undefined): number | undefined =>
  word !== undefined && /^\d+$/.test(word) ? Number(word) : undefined;

async function main(words: string[]): Promise<void> {
  const [first, second, third, fourth] = words;
  if (first === undefined) throw new WrongUse();
  if (first === '--stop') {
    let grace = STOP_GRACE_MS;
    if (second !== undefined) {
      const named = whole(third);
      if (second !== '--grace' || named === undefined || fourth !== undefined) throw new WrongUse();
      grace = named;
    }
    await stopHost(installation(ownRelease()), grace);
    // Give the response time to flush, then exit. An open connection could otherwise keep this
    // command alive past the caller's deadline.
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
    process.exit(0);
  }
  if (first === '--detach') {
    if (second === undefined || fourth !== undefined) throw new WrongUse();
    await detach(installation(ownRelease()), words.slice(1));
    return;
  }
  if (first === '--materialize') {
    if (second !== undefined) throw new WrongUse();
    await materializeAsked();
    return;
  }
  if (first === '--prepare') {
    const version = whole(second);
    const copy = whole(third);
    if (version === undefined || copy === undefined || fourth !== undefined) throw new WrongUse();
    const attempt = await prepareRestore(installation(ownRelease()), version, copy, prepare);
    process.stdout.write(JSON.stringify({ attempt }) + '\n');
    return;
  }
  if (first.startsWith('-')) throw new WrongUse();
  const version = whole(first);
  if (version !== undefined) {
    const copy = whole(second);
    if (copy === undefined || third === undefined || third === '' || fourth !== undefined)
      throw new WrongUse();
    await run({ version, copy, attempt: third });
    return;
  }
  if (second !== undefined) throw new WrongUse();
  hostJobAlone(first);
  await run();
}

/** The host job reads the last nonblank stderr line as the failure reason. */
function wordsOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message.split('\n').filter((line) => line.trim() !== '');
  return lines.at(-1)?.trim() ?? (error instanceof Error ? error.name : 'failed');
}

/** Run the requested `cernanto-agent` command. */
export function runForm(given: string[]): void {
  if (given[0] === '--help' || given[0] === '-h') {
    // Wait for stdout to flush before exiting, including when help is piped to another command.
    process.stdout.write(HELP, () => process.exit(0));
    return;
  }
  main(given).catch((error: unknown) => {
    if (error instanceof WrongUse) {
      process.stderr.write(`usage: ${USAGE}\n`, () => process.exit(1));
      return;
    }
    const trace = error instanceof Error && error.stack !== undefined ? `${error.stack}\n` : '';
    process.stderr.write(`${trace}${wordsOf(error)}\n`, () => process.exit(1));
  });
}
