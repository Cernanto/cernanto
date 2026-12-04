// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import {
  directoryDocuments,
  foundDocuments,
  mcpOffers,
  mcpSearchAddress,
  npmPackages,
  npmSearchAddress,
  OPENAPI_DIRECTORY_LIST,
  PLATFORM_NAMESPACE,
  searchAgents,
  searchesOf,
  searchSummary,
} from '@cernanto/package-format';
import type { PackagesSummary, SearchedAgent } from '@cernanto/package-format';
import type { Command } from 'commander';

import { isPlatformAgent } from './deploy/landing.js';
import { currentPlane, gatewayClients, unwrap } from './gateway-client.js';
import * as gateway from './gateway/sdk.gen.js';
import type { AgentEntry } from './gateway/types.gen.js';
import { fail, outputOf, render } from './output.js';
import type { OutputOptions } from './output.js';
import { registryClient } from './registry.js';
import { commandNamespace } from './namespace.js';

// `cernanto search`: what a source can use, found by a text. The agents
// the plane runs are searched first, then four public lists, in the
// order a service is best reached by: the registry's agents, the MCP
// Registry's servers, a directory of OpenAPI documents and npm's
// packages. Each line found starts with the entry to write on a `Uses:`
// line. The plane is asked for its agents as any listing asks it; the
// public lists are read by the cli itself, as the registry always was,
// and nothing of the plane goes with such a read. What a text finds in
// each, and the entry it is granted by, are the client kit's, so the
// web UI answers the same text alike.

/** The lists a search reads, in the order their answers are printed. */
export const SEARCH_LISTS = ['agents', 'registry', 'mcp', 'openapi', 'npm'] as const;

/** One of the lists. */
export type SearchList = (typeof SEARCH_LISTS)[number];

/** What a list is called in a sentence. */
const LIST_WORDS: Record<SearchList, string> = {
  agents: "the plane's agents",
  registry: 'the registry',
  mcp: 'the MCP Registry',
  openapi: "Jentic's directory of OpenAPI documents",
  npm: 'npm',
};

/** How many answers of each list a search of every list prints. */
const OF_EACH = 5;

/** How many answers a search of one list prints. */
const OF_ONE = 20;

/** How long a read of a list waits: the lists are public and small. */
const PATIENCE_MS = 10_000;

/** One thing a source can use, as a search found it. */
export interface Found {
  list: SearchList;
  /** The entry to write on a `Uses:` line. */
  uses: string;
  /** What the list calls it. */
  name: string;
  /** What it says of itself, in one line. */
  description: string;
  /** The version found, where the list names one. */
  version?: string;
}

/** What a search reads the lists with. */
export interface SearchReads {
  /** The agents the plane runs that a source can use, each with what
   * its package says it does. */
  agents: () => Promise<SearchedAgent[]>;
  /** The registry's summary of every package. */
  summary: () => Promise<PackagesSummary>;
  /** The json a public list answers at an address. */
  read: (address: string) => Promise<unknown>;
}

/** What a search was asked: a text, and the one list to search it in when one was named. */
export interface Asked {
  list?: SearchList;
  text: string;
}

/** What a search found, and the lists that could not be read. */
export interface SearchAnswer {
  found: Found[];
  unread: { list: SearchList; why: string }[];
}

/**
 * What the words after the verb ask. A first word that names a list,
 * followed by a text, searches that list alone; any other words are the
 * text, searched in every list, so a lone word is always a text.
 */
export function askedOf(words: string[]): Asked {
  const [first, ...rest] = words;
  const list = SEARCH_LISTS.find((name) => name === first);
  if (list !== undefined && rest.length > 0) return { list, text: rest.join(' ').trim() };
  return { text: words.join(' ').trim() };
}

/**
 * The agents of a plane a source can use, by id: every entry but the two
 * of a pair a compile proves an agent with, which are the compile's own
 * and leave with it, and a worker, which no source is granted.
 *
 * @param entries - The plane's entries as shipped.
 * @example
 * usableAgents([{ agentId: 'shop/counter', digest: 'sha256:ab', functions: ['next'], uses: [] }]);
 * // => [{ id: 'shop/counter' }]
 */
export function usableAgents(entries: readonly AgentEntry[]): SearchedAgent[] {
  return entries
    .filter((entry) => entry.form !== 'test' && entry.form !== 'tester' && entry.type !== 'worker')
    .map((entry) => ({
      id: entry.agentId,
      ...(entry.description === undefined ? {} : { description: entry.description }),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The reads a search makes from this machine: the plane's agents by
 * its gateway, the registry by its client, the other lists by their
 * addresses. */
export function listReads(): SearchReads {
  return {
    agents: async () => {
      // What a source of this namespace can use: the namespace's own
      // agents and the platform's, and no agent of another namespace.
      const clients = gatewayClients(currentPlane());
      const read = await gateway.agents({
        client: clients.within(PATIENCE_MS),
        query: { allNamespaces: 'true' },
      });
      const here = commandNamespace();
      return usableAgents(
        unwrap(read, '/v1/agents').agents.filter(
          (entry) => entry.namespace === here || entry.namespace === PLATFORM_NAMESPACE,
        ),
      );
    },
    summary: async () => (await registryClient(false)).client.summary(),
    read: async (address) => {
      const response = await fetch(address, { signal: AbortSignal.timeout(PATIENCE_MS) });
      if (!response.ok) {
        throw new Error(`${new URL(address).host} answered ${String(response.status)}`);
      }
      return response.json();
    },
  };
}

function inAgents(agents: readonly SearchedAgent[], text: string, most: number): Found[] {
  // One of the platform's own is found by its id, as the web UI's grant
  // field finds it: their descriptions are long and would answer most
  // words ahead of the reader's own agents. What it does is printed all
  // the same.
  const searched = agents.map((agent) => (isPlatformAgent(agent.id) ? { id: agent.id } : agent));
  const described = new Map(agents.map((agent) => [agent.id, agent.description]));
  return searchAgents(searched, text)
    .slice(0, most)
    .map((agent) => ({
      list: 'agents',
      uses: agent.id,
      name: agent.id,
      description: described.get(agent.id) ?? '',
    }));
}

async function inRegistry(
  reads: SearchReads,
  text: string,
  most: number,
  running: ReadonlySet<string> = new Set(),
): Promise<Found[]> {
  return searchSummary(await reads.summary(), text)
    .filter((entry) => !running.has(entry.name))
    .slice(0, most)
    .map((entry) => ({
      list: 'registry',
      uses: entry.name,
      name: entry.name,
      description: entry.description ?? '',
      version: entry.latest,
    }));
}

async function inMcp(reads: SearchReads, text: string, most: number): Promise<Found[]> {
  // The registry searches a part of one name: several words are one name's, joined as names join them.
  const searches = searchesOf(text.split(/\s+/).join('-'));
  const answers = await Promise.allSettled(
    searches.map((search) => reads.read(mcpSearchAddress(search))),
  );
  const failed = answers.find((answer) => answer.status === 'rejected');
  if (failed !== undefined && answers.every((answer) => answer.status === 'rejected')) {
    throw failed.reason;
  }
  return mcpOffers(
    answers.map((answer) => (answer.status === 'fulfilled' ? answer.value : undefined)),
  )
    .slice(0, most)
    .map((offer) => ({
      list: 'mcp',
      uses: offer.entry,
      name: offer.name,
      description: offer.description,
    }));
}

async function inOpenApi(reads: SearchReads, text: string, most: number): Promise<Found[]> {
  return foundDocuments(
    directoryDocuments(await reads.read(OPENAPI_DIRECTORY_LIST)),
    text,
    most,
  ).map((document) => ({
    list: 'openapi',
    uses: document.entry,
    name: document.api === 'main' ? document.provider : `${document.provider}/${document.api}`,
    description: document.title,
    version: document.version,
  }));
}

async function inNpm(reads: SearchReads, text: string, most: number): Promise<Found[]> {
  return npmPackages(await reads.read(npmSearchAddress(text, most)), text)
    .slice(0, most)
    .map((pack) => ({
      list: 'npm',
      uses: pack.entry,
      name: pack.name,
      description: pack.description,
      version: pack.version,
    }));
}

/**
 * Searches the lists asked for, all at once, and answers what each
 * found in the lists' own order. A list that could not be read is named
 * with the reason, and the others still answer. A search of every list
 * tells a package the plane runs once, by the plane's own line: the
 * registry's line of the same id would read the same.
 */
export async function search(reads: SearchReads, asked: Asked): Promise<SearchAnswer> {
  const lists = asked.list === undefined ? [...SEARCH_LISTS] : [asked.list];
  const most = asked.list === undefined ? OF_EACH : OF_ONE;
  // The plane's agents are read once, for their own list and for what
  // the registry's list of a search of every list leaves out. That list
  // is read after the plane answered, since it asks the plane too, for
  // the registry's address: of two requests that meet a local plane
  // that is not running, one starts it and the other is told it is not
  // running.
  const plane = lists.includes('agents') ? reads.agents() : undefined;
  const running = async (): Promise<ReadonlySet<string>> => {
    if (plane === undefined || asked.list !== undefined) return new Set();
    return new Set(
      await plane.then(
        (agents) => agents.map((agent) => agent.id),
        () => [],
      ),
    );
  };
  const reading: Record<SearchList, () => Promise<Found[]>> = {
    agents: async () => inAgents((await plane) ?? [], asked.text, most),
    registry: async () => inRegistry(reads, asked.text, most, await running()),
    mcp: () => inMcp(reads, asked.text, most),
    openapi: () => inOpenApi(reads, asked.text, most),
    npm: () => inNpm(reads, asked.text, most),
  };
  const answers = await Promise.allSettled(lists.map((list) => reading[list]()));
  const answer: SearchAnswer = { found: [], unread: [] };
  answers.forEach((one, at) => {
    const list = lists[at];
    if (list === undefined) return;
    if (one.status === 'fulfilled') answer.found.push(...one.value);
    else {
      const reason: unknown = one.reason;
      answer.unread.push({ list, why: reason instanceof Error ? reason.message : String(reason) });
    }
  });
  return answer;
}

/** The widest the entries' column is laid: a longer entry, the address
 * of a document, runs past it on its own line and moves no other. */
const USES_WIDTH = 48;

/** What a search prints: a line for each thing found, the entry to
 * write on `Uses:` first, whole; or, as json, everything found. */
export function renderFound(found: Found[], asked: Asked, options: OutputOptions): string {
  if (options.output === 'json') return render(found, { headers: [], rows: [] }, options);
  if (found.length === 0) {
    const where = asked.list === undefined ? '' : ` in ${LIST_WORDS[asked.list]}`;
    return `nothing found for "${asked.text}"${where}\n`;
  }
  const rows = [
    ...(options.noHeaders === true ? [] : [['USES', 'DESCRIPTION']]),
    ...found.map((one) => [one.uses, one.description]),
  ];
  const width = Math.min(USES_WIDTH, Math.max(...rows.map(([uses]) => (uses ?? '').length)));
  return rows
    .map(([uses, description]) => `${(uses ?? '').padEnd(width)}  ${description ?? ''}`.trimEnd())
    .join('\n')
    .concat('\n');
}

/** One line for each list that could not be read. */
export function unreadWords(answer: SearchAnswer): string {
  return answer.unread
    .map(({ list, why }) => `could not read ${LIST_WORDS[list]}: ${why}\n`)
    .join('');
}

/** Registers the verb. */
export function registerSearch(program: Command, open: () => SearchReads = listReads): void {
  program
    .command('search')
    .usage('[agents|registry|mcp|openapi|npm] <text...>')
    .argument(
      '<text...>',
      'what to search for; a first word that names a list (agents, registry, mcp, openapi, npm) searches that list alone',
    )
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description(
      "find what a source can use: the plane's agents, the registry's, MCP servers, OpenAPI documents and npm packages, each as the entry to write on Uses:",
    )
    .action(async (words: string[], options: { output?: string; headers?: boolean }) => {
      try {
        const asked = askedOf(words);
        const answer = await search(open(), asked);
        const lists = asked.list === undefined ? SEARCH_LISTS.length : 1;
        if (answer.unread.length === lists) throw new Error(unreadWords(answer).trimEnd());
        process.stdout.write(renderFound(answer.found, asked, outputOf(options)));
        if (answer.unread.length > 0) {
          process.stderr.write(unreadWords(answer));
          // Found, with a list missing: the exit a script tells from a whole answer.
          process.exitCode = 3;
        }
      } catch (error) {
        fail(error);
      }
    });
}
