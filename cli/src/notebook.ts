// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import type { Command } from 'commander';

import {
  CernantoError,
  NOTEBOOKS_FOLDER,
  notebookNameTrouble,
  notebookOfPath,
  notebookPath,
  upgradeNotebookInputs,
  fileURL,
  importAddress,
  importedNotebookName,
} from '@cernanto/package-format';

import { agentsRootOf, assertWorkspace } from './deploy/landing.js';
import { fail, outputOf, render } from './output.js';
import { ServerClient } from './server-client.js';

// `cernanto notebook ls|get|put|rm`: the notebooks of a namespace, from
// a terminal. A notebook is a markdown file of commands in the
// workspace's `notebooks` folder, `notebooks/<name>.md`. `get` brings one
// into the workspace and prints the revision it read; `put` saves one
// as the namespace's own, over nothing, or with `--over` over the revision
// named; `rm` removes one. Each is one operation of the plane's API,
// the ones the web UI's Notebooks screen speaks.

function refuse(message: string): never {
  throw new CernantoError({ kind: 'terminal', message });
}

/** What the plane's client offers a notebook's verbs. */
export type NotebookClient = Pick<
  ServerClient,
  'notebooks' | 'notebook' | 'notebookWrite' | 'notebookRemove'
>;

/** One notebook of the list. */
type Listed = Awaited<ReturnType<NotebookClient['notebooks']>>[number];

/** The rows of the list, in a reader's words. */
export function notebookRows(listed: readonly Listed[]): string[][] {
  return listed.map((one) => [
    one.name,
    one.origin === 'release' ? 'release' : 'namespace',
    one.title,
    one.revision.slice(0, 12),
    one.writtenAt ?? '-',
  ]);
}

/** A path of a workspace as the machine writes it, under a root. */
function onDisk(root: string, path: string): string {
  return join(root, ...path.split('/'));
}

/** Every file under a folder, each by its path from the folder, parts joined by `/`. */
function filesUnder(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) out.push(relative(folder, path).split(sep).join('/'));
    }
  };
  if (existsSync(folder)) walk(folder);
  return out.sort();
}

/**
 * Brings one notebook into a workspace: its markdown at
 * `notebooks/<name>.md`. Existing workspace files are left alone.
 *
 * @param client - The plane's client.
 * @param name - The notebook's name.
 * @param origin - Where it comes from: the namespace's own, or the release.
 * @param root - The workspace's root.
 * @returns The lines to print: each path written, and the revision that was read.
 */
export async function notebookGet(
  client: NotebookClient,
  name: string,
  origin: 'release' | 'namespace',
  root: string,
): Promise<string> {
  const refused = notebookNameTrouble(name);
  if (refused !== undefined) refuse(refused);
  const read = await client.notebook(origin, name);
  const path = notebookPath(name);
  const place = onDisk(root, path);
  mkdirSync(dirname(place), { recursive: true });
  writeFileSync(place, upgradeNotebookInputs(read.text));
  return `wrote ${path}\nrevision ${read.revision}\n`;
}

/** A notebook as a workspace holds it: its name and its text. */
interface Held {
  name: string;
  text: string;
}

/**
 * Reads what a `put` names: a notebook's markdown file, or a folder
 * that holds notebooks. A file's name is its path under the workspace's
 * `notebooks` folder.
 *
 * @param argument - A markdown file, or a folder.
 * @param cwd - The folder the command runs from.
 * @returns The notebooks.
 */
export function heldNotebooks(argument: string, cwd: string = process.cwd()): Held[] {
  const target = resolve(cwd, argument);
  if (!existsSync(target)) refuse(`no file or folder "${argument}"`);
  const root = agentsRootOf(dirname(target));
  const one = (file: string): Held => {
    const path = relative(root, file).split(sep).join('/');
    const name = notebookOfPath(path);
    if (name === undefined) {
      refuse(
        `"${path}" is no notebook of this workspace: a notebook is a markdown file under the workspace's ${NOTEBOOKS_FOLDER}/ folder, ${NOTEBOOKS_FOLDER}/<name>.md`,
      );
    }
    return { name, text: upgradeNotebookInputs(readFileSync(file, 'utf8')) };
  };
  if (statSync(target).isFile()) return [one(target)];
  const books = filesUnder(target)
    .filter(
      (rest) =>
        notebookOfPath(relative(root, join(target, rest)).split(sep).join('/')) !== undefined,
    )
    .map((rest) => one(join(target, ...rest.split('/'))));
  if (books.length === 0) refuse(`"${argument}" holds no notebook: a notebook is a markdown file`);
  return books;
}

/**
 * Saves notebooks as the namespace's own. A save creates: over a notebook
 * that the namespace holds it names, with `over`, the revision it was made
 * from, the one `get` printed.
 *
 * @param client - The plane's client.
 * @param held - The notebooks.
 * @param over - The revision to write over, for one notebook.
 * @returns The lines to print: each notebook saved, with its new revision.
 */
export async function notebookPut(
  client: NotebookClient,
  held: readonly Held[],
  over: string | undefined,
): Promise<string> {
  if (over !== undefined && held.length !== 1) {
    refuse('--over names the revision of one notebook: put one notebook with it');
  }
  let out = '';
  for (const book of held) {
    const saved = await client.notebookWrite({
      name: book.name,
      text: book.text,
      ...(over === undefined ? {} : { expected: over }),
    });
    out += `saved ${saved.name}\nrevision ${saved.revision}\n`;
  }
  return out;
}

/**
 * Removes a notebook of the namespace's own, at the revision the plane
 * holds it at when the command reads it: a save made in between is
 * refused by the plane, and nothing is removed.
 *
 * @param client - The plane's client.
 * @param name - The notebook's name.
 * @returns The line to print.
 */
export async function notebookRm(client: NotebookClient, name: string): Promise<string> {
  const read = await client.notebook('namespace', name);
  const gone = await client.notebookRemove(name, read.revision);
  return `removed ${gone.name}\nrevision ${gone.revision}\n`;
}

// The plane reads the URL. Preserve the same revision guard as a local put.
/** Save Markdown from a workspace or a single public notebook link. */
export async function putNotebookTarget(
  client: NotebookClient & Pick<ServerClient, 'importFile'>,
  target: string,
  over?: string,
): Promise<string> {
  if (!fileURL(target)) return notebookPut(client, heldNotebooks(target), over);
  const input = importAddress(target, 'notebook');
  const result = await client.importFile(input.url, 'notebook');
  if (result.kind !== 'notebook' || result.text === undefined || result.file !== input.file)
    refuse('The platform did not return the requested notebook.');
  const name = importedNotebookName(result.file);
  const invalid = notebookNameTrouble(name);
  if (invalid !== undefined) refuse(invalid);
  return notebookPut(client, [{ name, text: upgradeNotebookInputs(result.text) }], over);
}

export function registerNotebook(program: Command): void {
  const notebook = program
    .command('notebook')
    .description(
      'the notebooks of a namespace: walkthroughs that run, each a markdown file of commands',
    );
  notebook
    .command('ls')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description("the notebooks of a namespace: its own, and in default the release's before them")
    .action(async (options: { output?: string; headers?: boolean }) => {
      try {
        const listed = await new ServerClient().notebooks();
        process.stdout.write(
          render(
            listed,
            {
              headers: ['NAME', 'FROM', 'TITLE', 'REVISION', 'SAVED'],
              rows: notebookRows(listed),
            },
            outputOf(options),
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  notebook
    .command('get')
    .argument('<name>', "the notebook's name")
    .option('--release', "the release's notebook of that name, not the namespace's own")
    .description(
      'bring a notebook into this workspace, as notebooks/<name>.md and print the revision that was read',
    )
    .action(async (name: string, options: { release?: boolean }) => {
      try {
        const root = agentsRootOf();
        assertWorkspace(root);
        process.stdout.write(
          await notebookGet(
            new ServerClient(),
            name,
            options.release === true ? 'release' : 'namespace',
            root,
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  notebook
    .command('put')
    .argument(
      '<target>',
      'a notebook Markdown file, a folder of notebooks, or a public HTTP or HTTPS Markdown URL',
    )
    .option(
      '--over <revision>',
      "write over the namespace's own notebook of that name at this revision, the one `get` printed",
    )
    .description(
      'save Markdown in this namespace. A URL imports one notebook using its filename. Without --over the save creates',
    )
    .action(async (target: string, options: { over?: string }) => {
      try {
        process.stdout.write(await putNotebookTarget(new ServerClient(), target, options.over));
      } catch (error) {
        fail(error);
      }
    });
  notebook
    .command('rm')
    .argument('<name>', "the notebook's name")
    .description("remove a notebook of the namespace's own; what its cells did stays done")
    .action(async (name: string) => {
      try {
        process.stdout.write(await notebookRm(new ServerClient(), name));
      } catch (error) {
        fail(error);
      }
    });
}
