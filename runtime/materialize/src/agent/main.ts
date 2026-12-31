// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { activate, locate, type Slot } from '@cernanto/runtime-lib/host';
import type { Launch } from '@cernanto/runtime-lib/start';
import { releaseOfProgram } from '../release-layout.js';
import { installation } from '../release-agents.js';
import { prepareForProcess } from '../prepare.js';

/** The release this program lies in: four folders over its own
 * folder, by the path it was started by (an installed release reaches
 * the file through links, and the real file lies outside it). */
export function ownRelease(): string {
  const program = process.argv[1];
  return program !== undefined && program.endsWith('bin.js')
    ? releaseOfProgram(resolve(program))
    : resolve(import.meta.dirname, '..', '..', '..', '..');
}

export async function run(slot?: Slot): Promise<void> {
  const release = installation(ownRelease());
  const target = await locate(release, slot);
  const ready = await prepareForProcess(target.layout);
  const launch = await activate(release, target, ready);
  const entry = join(launch.workingDir, 'work', 'agent', 'dist', 'main.js');
  const { main } = (await import(pathToFileURL(entry).href)) as {
    main: (launch: Launch) => Promise<void>;
  };
  await main(launch);
}
