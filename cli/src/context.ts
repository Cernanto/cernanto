// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { Command } from 'commander';
import { DEFAULT_NAMESPACE, NAMESPACE_FORM, NAMESPACE_PATTERN } from '@cernanto/package-format';

import { fail } from './output.js';
import { writePrivateFile } from './private-file.js';

// A context stores a plane URL, bearer token and optional default namespace. `cernanto dev`
// saves the local plane and `cernanto login` saves a connection to another plane. Use `context`
// to list or switch saved contexts and `--context <name>` to override the selection for one
// command.

export interface PlaneContext {
  server: string;
  token?: string;
  /** The namespace a command under this context acts in when it names
   * none; `default` when the context keeps none. */
  namespace?: string;
}

interface ContextsFile {
  current?: string;
  contexts: Record<string, PlaneContext>;
}

/** Where the contexts live: under the user's cernanto folder. */
export function contextsPath(): string {
  return join(homedir(), '.cernanto', 'contexts.json');
}

/** Leave the file intact if it cannot be read so the user can recover saved connections. */
function unreadable(file: string, why: string): Error {
  return new Error(
    `Cannot read the saved contexts in ${file} (${why}). The file is unchanged. Fix it or move it aside and sign in again.`,
  );
}

/** Whether a parsed value has the shape of the contexts file: a
 * mapping of planes, each with its url, and the current one's name. */
function isContextsFile(value: unknown): value is ContextsFile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  if (data['current'] !== undefined && typeof data['current'] !== 'string') return false;
  const contexts = data['contexts'];
  if (typeof contexts !== 'object' || contexts === null || Array.isArray(contexts)) return false;
  return Object.values(contexts).every((context: unknown) => {
    if (typeof context !== 'object' || context === null) return false;
    const record = context as Record<string, unknown>;
    return (
      typeof record['server'] === 'string' &&
      record['server'] !== '' &&
      (record['token'] === undefined || typeof record['token'] === 'string') &&
      (record['namespace'] === undefined || typeof record['namespace'] === 'string')
    );
  });
}

/** The contexts a file holds: none when the file is absent. A file
 * that is there and does not read as contexts is refused in words, so
 * a command neither falls back to the local plane nor writes over it. */
function read(file: string): ContextsFile {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { contexts: {} };
    throw unreadable(file, error instanceof Error ? error.message : String(error));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw unreadable(file, error instanceof Error ? error.message : String(error));
  }
  if (!isContextsFile(parsed)) {
    throw unreadable(file, 'expected a "contexts" object with a "server" for each plane');
  }
  return parsed;
}

function write(file: string, data: ContextsFile): void {
  writePrivateFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** Saves a context and makes it current. A NEW ADDRESS OR A NEW TOKEN
 * LEAVES THE KEPT NAMESPACE AS IT IS: `dev` and `login` write a
 * context's plane, and the namespace a person chose for that context
 * stays, so the command after them acts where the one before did. */
export function saveContext(
  name: string,
  context: PlaneContext,
  file: string = contextsPath(),
): void {
  const data = read(file);
  const kept = data.contexts[name]?.namespace;
  data.contexts[name] = {
    ...context,
    ...(context.namespace === undefined && kept !== undefined ? { namespace: kept } : {}),
  };
  data.current = name;
  write(file, data);
}

/** Keeps a namespace in a context, the current one when none is
 * named: the namespace a command under it acts in when it names none.
 * `default` is kept as no namespace at all, which is what a context
 * that never named one holds. Throws in words for a name that is no
 * namespace's name and for a context that is not there.
 * @param namespace - The namespace to keep.
 * @param name - The context; the current one when absent.
 * @returns The context's name and what it now holds.
 * @example keepNamespace('staging');
 */
export function keepNamespace(
  namespace: string,
  name?: string,
  file: string = contextsPath(),
): { name: string; context: PlaneContext } {
  if (!NAMESPACE_PATTERN.test(namespace)) {
    throw new Error(`"${namespace}" is no namespace's name: ${NAMESPACE_FORM}`);
  }
  const data = read(file);
  const chosen = name ?? overridden ?? data.current;
  if (chosen === undefined) {
    throw new Error(
      'No current context. Start a local plane with cernanto dev or sign in with cernanto login <url> --token <token> before setting a default namespace.',
    );
  }
  const context = data.contexts[chosen];
  if (context === undefined) {
    throw new Error(`no context named "${chosen}". Run cernanto context to list saved contexts.`);
  }
  // The context without the namespace it kept, and with the one named
  // unless that is `default`, which is kept as none.
  const rest: PlaneContext = { ...context };
  delete rest.namespace;
  const next: PlaneContext = namespace === DEFAULT_NAMESPACE ? rest : { ...rest, namespace };
  data.contexts[chosen] = next;
  write(file, data);
  return { name: chosen, context: next };
}

/** Switches the current context; throws when it does not exist. */
export function useContext(name: string, file: string = contextsPath()): PlaneContext {
  const data = read(file);
  const context = data.contexts[name];
  if (context === undefined) {
    throw new Error(
      `no context named "${name}". Create one with cernanto login <url> --token <token> --name ${name}`,
    );
  }
  data.current = name;
  write(file, data);
  return context;
}

/** Every context with the current one marked, and the namespace each
 * keeps, when it keeps one. */
export function listContexts(
  file: string = contextsPath(),
): { name: string; server: string; current: boolean; namespace?: string }[] {
  const data = read(file);
  return Object.entries(data.contexts)
    .map(([name, context]) => ({
      name,
      server: context.server,
      current: name === data.current,
      ...(context.namespace === undefined ? {} : { namespace: context.namespace }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A context named for this process only (`--context <name>`): the file
 * stays as it is. */
let overridden: string | undefined;

export function overrideContext(name: string | undefined): void {
  overridden = name;
}

/** The context this run was named for (`--context <name>`), none when
 * it runs under the current one. */
export function overriddenContext(): string | undefined {
  return overridden;
}

/** The context selected for this process, including a command-line override. */
export function currentContextName(file: string = contextsPath()): string | undefined {
  return overridden ?? read(file).current;
}

/** The current context, when one is selected. A selection that names
 * no saved context is refused, whether the command line or the file
 * made it, so a command reaches only the plane that was meant. */
export function currentContext(file: string = contextsPath()): PlaneContext | undefined {
  const data = read(file);
  const name = overridden ?? data.current;
  if (name === undefined) return undefined;
  const context = data.contexts[name];
  if (context === undefined) {
    throw new Error(
      overridden === undefined
        ? `The current context "${name}" has no plane in ${file}. Run cernanto context <name> to switch, or sign in again with cernanto login <url> --token <token> --name ${name}`
        : `no context named "${overridden}". Run cernanto context to list saved contexts.`,
    );
  }
  return context;
}

/** The name a context takes when the login names none: the plane's
 * host, with its port when it is not the usual one. */
export function contextNameOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.port === '' || parsed.port === '7434'
      ? parsed.hostname
      : `${parsed.hostname}:${parsed.port}`;
  } catch {
    return url;
  }
}

/** What a context is said to be: its plane, and the namespace it
 * keeps when it keeps one. */
function contextWords(name: string, context: PlaneContext): string {
  return `context "${name}" -> ${context.server}${context.namespace === undefined ? '' : `, namespace ${context.namespace}`} (current)\n`;
}

/** `cernanto context [name] [--namespace <name>]`: list the planes
 * this machine knows, switch to one, or keep a namespace in one. */
export function registerContext(program: Command): void {
  program
    .command('context')
    .argument('[name]', 'switch to this context. Omit the name to list contexts')
    .option('-n, --namespace <name>', 'set the default namespace for commands using this context')
    .description("list saved planes, switch contexts or set a context's default namespace")
    .action((name: string | undefined, options: { namespace?: string }) => {
      try {
        if (options.namespace !== undefined) {
          // Checked before anything is written: a switch to a context
          // whose namespace is then refused would leave the switch made.
          if (!NAMESPACE_PATTERN.test(options.namespace)) keepNamespace(options.namespace, name);
          if (name !== undefined) useContext(name);
          const kept = keepNamespace(options.namespace, name);
          process.stdout.write(contextWords(kept.name, kept.context));
          return;
        }
        if (name !== undefined) {
          process.stdout.write(contextWords(name, useContext(name)));
          return;
        }
        const contexts = listContexts();
        if (contexts.length === 0) {
          process.stdout.write('No saved contexts. Using the local plane.\n');
          return;
        }
        for (const context of contexts) {
          process.stdout.write(
            `${context.current ? '*' : ' '} ${context.name}\t${context.server}${context.namespace === undefined ? '' : `\tnamespace ${context.namespace}`}\n`,
          );
        }
      } catch (error) {
        fail(error);
      }
    });
}
