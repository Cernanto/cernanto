// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  asRoot,
  rootsAloneFolder,
  runPreparation,
  releaseOnExit,
  parseVersionFacts,
  MATERIALIZE_PATIENCE_MS,
  type MaterializeAsk,
  type DerivedFacts,
} from '@cernanto/runtime-lib/host';
import { AGENT_BIN } from './release-layout.js';

export async function prepare(
  ask: MaterializeAsk,
  timeoutMs: number = MATERIALIZE_PATIENCE_MS,
): Promise<DerivedFacts> {
  const { folder, release, attempt, machine } = ask;
  const parent = dirname(folder);
  if (ask.keepsPrivileges) {
    rootsAloneFolder(machine.home);
    rootsAloneFolder(parent);
  } else {
    mkdirSync(parent, { recursive: true, mode: 0o700 });
  }
  // Never empty a folder another process could still be using.
  mkdirSync(folder, { mode: 0o700 });
  try {
    // A restore reuses the absolute path. Only this attempt may remove it.
    writeFileSync(join(folder, '.owner'), attempt, { mode: 0o600, flag: 'wx' });
    const output = await runPreparation(
      process.execPath,
      [join(release, AGENT_BIN), '--materialize'],
      {
        env: process.env,
        timeoutMs,
        input: JSON.stringify(ask),
      },
    );
    return JSON.parse(output) as DerivedFacts;
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

// A restore is prepared by a separate command. Only a serving process
// registers this exit hook. The host reaps processes killed without it.
export async function prepareForProcess(ask: MaterializeAsk): Promise<DerivedFacts> {
  const ready = await prepare(ask);
  releaseOnExit(ask);
  return ready;
}

/** `cernanto-agent --materialize`: lays out the folder that the ask on
 * the standard input names, and leaves. An ask that is none is refused
 * in words. As root it lays out a privileged copy's folder alone: the
 * materialize runs a closure's install scripts, and an author's are
 * never run as root. */
export async function materializeAsked(): Promise<void> {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk as string;
  const none = (): never => {
    throw new Error(
      '--materialize takes its ask on the standard input (the release, the machine, the folder, the facts and whether the privileges are kept), and what stands there is none',
    );
  };
  let asked: unknown;
  try {
    asked = JSON.parse(text);
  } catch {
    asked = undefined;
  }
  if (typeof asked !== 'object' || asked === null) none();
  const { release, machine, folder, facts, keepsPrivileges, attempt } =
    asked as Partial<MaterializeAsk>;
  if (
    typeof release !== 'string' ||
    typeof folder !== 'string' ||
    typeof machine?.root !== 'string' ||
    typeof machine.home !== 'string' ||
    typeof machine.store !== 'string' ||
    typeof attempt !== 'string' ||
    typeof keepsPrivileges !== 'boolean'
  )
    return none();
  const ask: MaterializeAsk = {
    release,
    machine,
    folder,
    attempt,
    facts: parseVersionFacts(facts),
    keepsPrivileges,
  };
  if (asRoot() && !keepsPrivileges)
    throw new Error(
      `the folder of ${ask.facts.agentId} is not laid out as root: its copy lays it out as the plane's user (the launcher starts it through its drop)`,
    );
  const closures = ask.keepsPrivileges
    ? join(ask.machine.home, 'closures')
    : join(ask.machine.root, 'closures');
  mkdirSync(closures, { recursive: true, mode: 0o700 });
  if (ask.keepsPrivileges) process.env['npm_config_ignore_scripts'] = 'true';
  // THE MATERIALIZE IS LOADED HERE, where a folder is laid out, and
  // by no import at the top of this module: it brings the compiler
  // with it, and a process keeps what it loaded for as long as it
  // runs.
  const { materializeVersion } = await import('./layout/version.js');
  // The steps are said when the materialize fails; a folder laid out
  // says nothing of how.
  const lines: string[] = [];
  const derived = await materializeVersion({
    facts: ask.facts,
    storeUrl: ask.machine.store,
    ...(ask.machine.address === undefined ? {} : { callAddress: ask.machine.address }),
    releaseDir: release,
    workingDir: folder,
    closures,
    keepsPrivileges: ask.keepsPrivileges,
    log: (line) => {
      lines.push(line);
    },
  }).catch((error: unknown) => {
    for (const line of lines) process.stderr.write(`materialize: ${line}\n`);
    throw error;
  });
  const ready = derived ?? { digest: ask.facts.digest, composition: ask.facts.composition ?? {} };
  process.stdout.write(JSON.stringify(ready));
}
