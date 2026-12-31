// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { processFacts } from '../kernel/facts.js';
import { execute } from '../machine.js';
import type { MachineFacts } from './place.js';
import type { VersionFacts } from './version.js';

/** The inputs sent to one materializer child on its standard input. */
export interface MaterializeAsk {
  release: string;
  machine: MachineFacts;
  folder: string;
  attempt: string;
  facts: VersionFacts;
  keepsPrivileges: boolean;
}

export async function runPreparation(
  file: string,
  args: string[],
  options: { env: NodeJS.ProcessEnv; timeoutMs: number; input?: string },
): Promise<string> {
  try {
    const { stdout, stderr } = await execute(file, args, {
      ...options,
      maxBuffer: 4 * 1024 * 1024,
    });
    if (stderr !== '') process.stderr.write(stderr);
    return stdout;
  } catch (error) {
    const said = (error as { stderr?: string }).stderr?.trim();
    if (said) throw new Error(said);
    throw error;
  }
}

// Snapshot resume replaces the reservation after the hook was installed.
export function releaseOnExit({ folder, attempt }: MaterializeAsk): void {
  process.once('exit', () => {
    releaseRun(folder, processFacts().attempt ?? attempt);
  });
}

// Do not remove a newer restore's workspace after a late failure.
export function releaseRun(folder: string, attempt: string): void {
  try {
    if (readFileSync(join(folder, '.owner'), 'utf8') !== attempt) return;
    if (process.cwd() === folder) process.chdir(dirname(folder));
    rmSync(folder, { recursive: true, force: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      console.error('cannot remove launch folder', folder, error);
  }
}
