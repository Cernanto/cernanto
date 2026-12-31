// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { relative, resolve, sep } from 'node:path';

import type { Command } from 'commander';

import { CernantoError, PACKAGE_SOURCE_PATH, sourceFileNameOf } from '@cernanto/package-format';

import { packageOfTarget, readSeams } from './agent-package.js';
import type { ReadSeams } from './agent-package.js';
import { planLaying, sourceFilesOf, writeLaying } from './deploy/granted-files.js';
import { fail, outputOf } from './output.js';
import type { OutputOptions } from './output.js';

// `cernanto source <agent-id | file.cern | name[@version]> [--to <folder>]` reads the original
// source from the package. Resolve the argument the same way as `contract`. The source may
// refer to agent files, test files or a local document it implements.
//
// Without `--to`, print the exact source bytes so redirecting stdout reproduces the file. With
// `--to <folder>`, preserve the agent's workspace path and include all referenced files. Use
// `cernanto registry get` to download the compiled package as well.

/** A package as the reading verbs hold one. */
type Package = Awaited<ReturnType<typeof packageOfTarget>>;

/** A package's source as the verb prints it: its own text, or as json the text by its path
 * in the package, the form `compiled` and `tests` answer their files
 * in. */
export function printedSource(pkg: Pick<Package, 'source'>, options: OutputOptions): string {
  if (options.output === 'json') {
    return `${JSON.stringify({ files: { [PACKAGE_SOURCE_PATH]: pkg.source } }, null, 2)}\n`;
  }
  return pkg.source;
}

/** The source of the package an argument names. */
export async function sourceOf(
  target: string,
  options: OutputOptions,
  seams: ReadSeams,
): Promise<string> {
  return printedSource(await packageOfTarget(target, seams), options);
}

/**
 * Writes the source of a package under a folder: its source file and
 * every file it grants, each at its place. All or nothing and over
 * nothing: a file that stands at the very bytes is left, and a file
 * that stands with other content refuses the whole.
 *
 * @param pkg - The package, read.
 * @param folder - The folder the source is written under.
 * @param options - `json` answers the folder and the files by their paths.
 * @returns What a person reads: one line per file of the source, then where it lies.
 * @example
 * process.stdout.write(laySource(pkg, './read', {}));
 */
export function laySource(
  pkg: Pick<Package, 'source' | 'manifest' | 'files' | 'tests'>,
  folder: string,
  options: OutputOptions,
): string {
  const root = resolve(folder);
  const agentId = pkg.manifest.name;
  const refuse = (words: string): never => {
    throw new CernantoError({ kind: 'terminal', message: `nothing was written:\n  ${words}` });
  };
  const source = sourceFilesOf(root, sourceFileNameOf(agentId), pkg);
  if ('problem' in source) return refuse(`${agentId}: ${source.problem}`);
  const laying = planLaying(root, source.files);
  if (laying.problems.length > 0) return refuse(laying.problems.join('\n  '));
  writeLaying(laying.writes);
  const paths = source.files.map((one) => relative(root, one.path).split(sep).join('/'));
  if (options.output === 'json') {
    return `${JSON.stringify({ agent: agentId, folder: root, files: paths }, null, 2)}\n`;
  }
  const named = paths.length - 1;
  return [
    ...paths,
    `the source of ${agentId} is in ${folder}: its source file${named === 0 ? '' : ` and the ${String(named)} file${named === 1 ? '' : 's'} it names`}`,
    '',
  ].join('\n');
}

/** Writes the source of the package an argument names under a folder. */
export async function extractSource(
  target: string,
  folder: string,
  options: OutputOptions,
  seams: ReadSeams,
): Promise<string> {
  return laySource(await packageOfTarget(target, seams), folder, options);
}

/** How many files ride with a package's source, for the line a terminal
 * reads under a printed source; zero when the source names none or they
 * have no place. */
function filesBesideTheSource(
  pkg: Pick<Package, 'source' | 'manifest' | 'files' | 'tests'>,
): number {
  const source = sourceFilesOf(resolve('.'), sourceFileNameOf(pkg.manifest.name), pkg);
  return 'problem' in source ? 0 : source.files.length - 1;
}

export function registerSource(program: Command): void {
  program
    .command('source')
    .argument(
      '<agent-id-or-package>',
      'a deployed agent ID, a .cern file or a registry package (name or name@version)',
    )
    .option('-o, --output <format>', 'text or json, with the source identified by path')
    .option(
      '--to <folder>',
      'save the source and the files it uses under this folder, preserving their paths',
    )
    .description(
      "show the original source from an agent's package. Use --to to save it with the files it uses",
    )
    .action(async (target: string, options: { output?: string; to?: string }) => {
      try {
        const pkg = await packageOfTarget(target, readSeams());
        if (options.to !== undefined) {
          process.stdout.write(laySource(pkg, options.to, outputOf(options)));
          return;
        }
        process.stdout.write(printedSource(pkg, outputOf(options)));
        // At a terminal, a source that names files says how to take them
        // too; a pipe or a redirect gets the source alone.
        if (process.stdout.isTTY && options.output === undefined) {
          const beside = filesBesideTheSource(pkg);
          if (beside > 0) {
            process.stderr.write(
              `\nThis package includes ${String(beside)} additional file${beside === 1 ? '' : 's'}. To save everything with the source, run cernanto source ${target} --to <folder>\n`,
            );
          }
        }
      } catch (error) {
        fail(error);
      }
    });
}
