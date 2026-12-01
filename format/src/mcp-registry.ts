// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// The MCP Registry as a source's grants are searched in it, by every
// client alike. The registry searches a part of a server's name and
// answers by the alphabet, so a text is searched three ways and the
// answers are laid in the searches' order. It holds every server
// published to it, so a server is offered only in a form a source
// grants and a plane reaches: a remote one by an address the lane
// speaks to, a local one by the command that runs its npm package.

/** The registry's own address. */
export const MCP_REGISTRY = 'https://registry.modelcontextprotocol.io';

/** The address one search of the registry is read at: the newest
 * version of each server, as many as the registry answers at once. */
export function mcpSearchAddress(search: string): string {
  return `${MCP_REGISTRY}/v0.1/servers?search=${encodeURIComponent(search)}&version=latest&limit=100`;
}

/** One way to reach or run a server, as a source grants it. */
export interface McpOffer {
  /** The server's name in the registry, whole: its publisher, a slash, its own name. */
  name: string;
  /** What the server says of itself, in one line. */
  description: string;
  /** The entry a source grants it by. */
  entry: string;
  /** Whether the entry runs the server on the plane's own machines, by
   * a command, where the other kind reaches it at an address. */
  local: boolean;
  /** The place in the entry where its writer still gives a value: after
   * the first environment word the registry names no value for. Absent
   * when the entry is whole. */
  wants?: number;
}

/** The least a text holds before it is searched: the registry refuses a shorter one. */
const LEAST = 3;

/**
 * The searches a text is made by, the closest first: a publisher whose
 * name ends in the text, a server whose own name begins with it, and
 * the text anywhere in a name. None for a text that is no name: an
 * address, or a command, which holds a space or an environment word.
 */
export function searchesOf(text: string): string[] {
  const typed = text.trim();
  if (typed.length < LEAST || /[\s=]/.test(typed) || /^https?:\/\//i.test(typed)) return [];
  // A text that already holds the slash names the publisher and the server itself.
  return typed.includes('/') ? [typed] : [`.${typed}/`, `/${typed}`, typed];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** A word a command carries as it is written. */
const PLAIN = /^[A-Za-z0-9_@%+:,./~-]+$/;

/** The name of an environment word. */
const ENVIRONMENT_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A value as one word of a command: bare where it can be, between quotes where it cannot. */
function word(value: string): string {
  if (PLAIN.test(value)) return value;
  if (!value.includes("'")) return `'${value}'`;
  return `"${value.replace(/[\\"]/g, (mark) => `\\${mark}`)}"`;
}

/** The value the registry gives for a variable or an argument, when it gives one whole. */
function given(held: Record<string, unknown>): string | undefined {
  const value = text(held.value) ?? text(held.default);
  // A value with a part in braces is a form to fill, not a value.
  return value === undefined || value.includes('{') || /[\r\n]/.test(value) ? undefined : value;
}

/** The address a source grants a remote server by: one the lane speaks
 * to, whole as it stands, that demands no header but a sign-in's. */
function remoteEntry(server: Record<string, unknown>): string | undefined {
  for (const each of list(server.remotes)) {
    const remote = record(each);
    const url = text(remote?.url);
    if (remote === undefined || url === undefined) continue;
    if (text(remote.type) !== 'streamable-http') continue;
    if (!/^https?:\/\/\S+$/.test(url) || url.includes('{')) continue;
    const demands = list(remote.headers).some((one) => {
      const header = record(one);
      return header?.isRequired === true && text(header.name)?.toLowerCase() !== 'authorization';
    });
    if (!demands) return `mcp:${url}`;
  }
  return undefined;
}

/** The command a source grants a local server by: its npm package run
 * at the version the registry names, the environment it requires in
 * front, the arguments the registry fixes behind. */
function localEntry(
  server: Record<string, unknown>,
): { entry: string; wants?: number } | undefined {
  for (const each of list(server.packages)) {
    const pack = record(each);
    if (pack === undefined || text(pack.registryType) !== 'npm') continue;
    if (text(record(pack.transport)?.type) !== 'stdio') continue;
    const identifier = text(pack.identifier);
    const version = text(pack.version);
    if (identifier === undefined || !PLAIN.test(identifier)) continue;
    if (version !== undefined && !PLAIN.test(version)) continue;
    // What the runner itself is handed is the publisher's own way to start it.
    if (list(pack.runtimeArguments).length > 0) continue;

    const environment: string[] = [];
    let fits = true;
    for (const one of list(pack.environmentVariables)) {
      const variable = record(one);
      if (variable?.isRequired !== true) continue;
      const name = text(variable.name);
      if (name === undefined || !ENVIRONMENT_NAME.test(name)) {
        fits = false;
        break;
      }
      const value = given(variable);
      environment.push(`${name}=${value === undefined ? '' : word(value)}`);
    }
    const behind: string[] = [];
    for (const one of list(pack.packageArguments)) {
      const argument = record(one);
      const value = argument === undefined ? undefined : given(argument);
      // An argument is written where it stands in the command and holds what the registry fixed.
      if (argument === undefined || text(argument.type) !== 'positional' || value === undefined) {
        fits = false;
        break;
      }
      behind.push(word(value));
    }
    if (!fits) continue;

    const run = version === undefined ? identifier : `${identifier}@${version}`;
    const entry = `mcp:${[...environment, 'npx', '-y', run, ...behind].join(' ')}`;
    let at = 'mcp:'.length;
    for (const one of environment) {
      if (one.endsWith('=')) return { entry, wants: at + one.length };
      at += one.length + 1;
    }
    return { entry };
  }
  return undefined;
}

/**
 * The offers of the registry's answers, in the order the answers were
 * given, each entry once. A server that is reached and run both ways is
 * offered both ways, its address first; one the registry no longer
 * counts as standing is left out, and so is one no entry can carry.
 *
 * @param answers - What the registry answered to each search, the closest search first.
 */
export function mcpOffers(answers: unknown[]): McpOffer[] {
  const offers: McpOffer[] = [];
  const held = new Set<string>();
  for (const answer of answers) {
    for (const each of list(record(answer)?.servers)) {
      const item = record(each);
      const server = record(item?.server);
      const name = text(server?.name);
      if (server === undefined || name === undefined) continue;
      const stands = text(
        record(record(item?._meta)?.['io.modelcontextprotocol.registry/official'])?.status,
      );
      if (stands !== undefined && stands !== 'active') continue;
      const description = (text(server.description) ?? '').split(/\r?\n/)[0] ?? '';
      const remote = remoteEntry(server);
      const local = localEntry(server);
      for (const offer of [
        remote === undefined ? undefined : { entry: remote, local: false },
        local === undefined ? undefined : { ...local, local: true },
      ]) {
        if (offer === undefined || held.has(offer.entry)) continue;
        held.add(offer.entry);
        offers.push({ name, description, ...offer });
      }
    }
  }
  return offers;
}
