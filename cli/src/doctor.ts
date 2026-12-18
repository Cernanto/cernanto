// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { checkLocalSystem, runningLocalPlane } from './dev.js';
import { checkAssistant, checkRuntime } from './dev-checks.js';
import { whenLoopbackDown } from './gateway-client.js';
import { fail } from './output.js';

export function registerDoctor(program: Command): void {
  program
    .command('doctor')
    .description(
      'check the local runtime, UI and configured assistant without changing settings (uses provider quota)',
    )
    .action(async () => {
      const say = (line: string): void => {
        process.stdout.write(line + '\n');
      };
      try {
        whenLoopbackDown(undefined);
        checkLocalSystem(say);
        const plane = await runningLocalPlane();
        say('✓ Local runtime  ' + plane.baseUrl);
        await checkRuntime(plane, say);
        await checkAssistant(plane, say, { doctor: true });
        say('Cernanto is ready.');
      } catch (error) {
        fail(error);
      }
    });
}
