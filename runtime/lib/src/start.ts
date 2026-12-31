// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { callNamed } from './language/core.js';
import type { ExecutionModel } from './models.js';
import { setProcessFacts, type ProcessFacts } from './kernel/facts.js';
import { LAUNCH_WORD } from './kernel/commands.js';
import { serveAgent, type ServeOptions } from './kernel/boot.js';

// The launcher supplies facts specific to this process. The child has
// already written the version's bindings into its private folder.
export interface Launch extends Pick<
  ServeOptions,
  'holding' | 'machineNow' | 'run' | 'traces' | 'versionDir'
> {
  workingDir: string;
  facts: ProcessFacts & { attempt: string };
  beside?: (call: typeof callNamed) => void;
}
export type Wiring = Pick<
  ProcessFacts,
  'contractHash' | 'implements' | 'form' | 'testOf' | 'target' | 'callsAs'
>;
type Entry = () => Promise<{ agent: ExecutionModel; document?: ServeOptions['document'] }>;

// This import belongs to the runtime linked into the version. Only
// load() may evaluate the agent, after hooks and storage are ready.
export async function start(launch: Launch, wiring: Wiring, load: Entry): Promise<void> {
  const { facts, beside, ...options } = launch;
  process.chdir(launch.workingDir);
  process.env[LAUNCH_WORD] = facts.attempt;
  const { contractHash, implements: stamps, form, testOf, target, callsAs } = wiring;
  setProcessFacts({
    ...facts,
    contractHash,
    implements: stamps ?? {},
    form,
    testOf,
    target,
    callsAs,
  });
  process.on('unhandledRejection', (reason) => {
    console.error(
      `unhandled rejection kept off the process: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
    );
  });
  await serveAgent(async () => {
    const ready = await load();
    beside?.(callNamed);
    return ready;
  }, options);
}
