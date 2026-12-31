// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import { PACKAGE_TESTS_DIR, isLoopTarget } from '@cernanto/package-format';
import type { CernPackage } from '@cernanto/package-format';

import { folderOfTarget, readSeams } from './agent-package.js';
import type { ReadSeams } from './agent-package.js';
import { fail, outputOf } from './output.js';
import type { OutputOptions } from './output.js';

// `cernanto tests <agent-id | file.cern | name[@version]>`: the tests
// the compile wrote for an agent, every file under a heading with its
// path in the package; a deploy runs them live. The argument is read
// as `contract` reads it: a deployed agent, a package file, or a
// package in the registry.

/**
 * Explain why a package has no test files. Interfaces rely on their implementations for tests.
 * Workers have none, and loop agents keep the test instructions in the source.
 */
export function noTestsWords(pkg: CernPackage): string {
  const { name, type } = pkg.manifest;
  if (isLoopTarget(pkg.manifest.target)) {
    return `${name} is a loop agent. Its source keeps the Tests section, but the package has no runnable tests.`;
  }
  if (type === 'interface') {
    return `${name} is an interface. Look for tests in the agents that implement it.`;
  }
  if (type === 'worker') return `${name} is a worker. Workers have no packaged tests.`;
  return `The package for ${name} contains no tests.`;
}

/** The tests of the package an argument names, as text or json. */
export function testsOf(target: string, options: OutputOptions, seams: ReadSeams): Promise<string> {
  return folderOfTarget(target, PACKAGE_TESTS_DIR, options, seams, noTestsWords);
}

export function registerTests(program: Command): void {
  program
    .command('tests')
    .argument(
      '<agent-id-or-package>',
      'a deployed agent ID, a .cern file or a registry package (name or name@version)',
    )
    .option('-o, --output <format>', 'text or json, with each file identified by path')
    .description("show an agent's generated tests, grouped by file")
    .action(async (target: string, options: { output?: string }) => {
      try {
        process.stdout.write(await testsOf(target, outputOf(options), readSeams()));
      } catch (error) {
        fail(error);
      }
    });
}
