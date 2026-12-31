// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import {
  agentAddresses,
  agentMap,
  agentWrittenIn,
  isLoopTarget,
  readCernPackage,
  usesLoopModule,
} from '@cernanto/package-format';
import type { CernPackage, PackageManifest, AgentMap, MapEntry } from '@cernanto/package-format';

import { readCompiledBy } from './compiled-view.js';
import { WORKSPACE_MARKER, treePackages } from './deploy/landing.js';
import type { CardInput, CommandShell } from './card-view.js';
import type { AuthListResult, ShipEntryWire } from './gateway/types.gen.js';
import { commandShell } from './output.js';
import { pasted } from './namespace.js';

// The card's facts, gathered once for every road that prints a card:
// the deploy's ending and the compile's ending. A deployed agent is read off the plane:
// its entry, the plane's relations, the versions' compositions, the
// history's start and the auth agent's accounts. A package is read off its
// own manifest and the manifests of the packages beside it in the
// tree. The card view renders what is gathered, the same way for
// both.

/** One version as the card reads it: whose it is, its number, its
 * phase and what it composes. */
export interface CardVersion {
  agentId?: string;
  version: number;
  status: string;
  composition?: Record<string, string>;
}

/** The plane surface a card is read from; the gateway client satisfies
 * it, the proofs fake it. What a plane cannot answer, or has no
 * function for, leaves its lines off the card. */
export interface CardPlane {
  /** The plane's entries as shipped. */
  entries(): Promise<ShipEntryWire[]>;
  /** One agent as the plane describes it: its entry and the contract its
   * card renders. */
  agentContract?(agentId: string): Promise<{ contract?: string }>;
  /** The plane's versions with their compositions. */
  versions?(): Promise<CardVersion[]>;
  /** The agent's versions with their starts, newest first. */
  history?(agentId: string): Promise<{ at: string; status: string }[]>;
  /** The agent's accounts and the asks it is parked on. */
  auth?(agentId: string): Promise<AuthListResult>;
}

/** What the caller already read of the agent. */
export interface KnownAgent {
  entry: ShipEntryWire;
  contract?: string;
}

/** How the card of a deployed agent is read. */
export interface PlaneCardOptions {
  /** Read the agent description only when the caller lacks a contract. */
  known?: KnownAgent;
  /** The plane's agents as already read, so the card reads them once. */
  entries?: ShipEntryWire[];
  /** The versions as already read. */
  versions?: CardVersion[];
  /** A deploy already handled account requests and printed the compiler details. */
  afterDeploy?: boolean;
  /** The shell the `call it` line is pasted into; this machine's
   * when absent. */
  shell?: CommandShell;
  /** Where the plane is reached and the namespace the agent was named
   * in: given, the card says the two addresses the agent answers at
   * from outside. */
  address?: PlaneAddress;
}

/** A plane's own address and a namespace of it. */
export interface PlaneAddress {
  plane: string;
  namespace: string;
}

/** A read of the plane that answers undefined for whatever the plane
 * cannot say, a function it lacks included. */
async function quietly<T>(read: () => Promise<T> | undefined): Promise<T | undefined> {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

/** The lines of an agent's accounts and asks, one each, the values
 * withheld. */
function accountLines(listing: AuthListResult | undefined): string[] {
  if (listing === undefined) return [];
  return [
    ...listing.asks.map(
      (ask) =>
        `${ask.name} (${ask.provider}) waiting for ${ask.kind === 'fields' ? 'credentials' : ask.kind === 'oauth' ? 'authorization' : 'a pairing'}: ${pasted('auth login', `${ask.agent} ${ask.name}`, ask.agent)}`,
    ),
    ...listing.accounts.map(
      (account) =>
        `${account.name} (${account.provider}) logged in${account.loggedInAt === undefined ? '' : ` ${account.loggedInAt}`}${account.loggedInBy === undefined ? '' : ` by ${account.loggedInBy}`}`,
    ),
  ];
}

/** A deployment can report the module hosts. An offline package cannot. */
function cardRelations(relations: AgentMap, composition: boolean): Partial<AgentMap> {
  return {
    ...(relations.implements.length ? { implements: relations.implements } : {}),
    ...(relations.type === 'interface' ? { implementedBy: relations.implementedBy } : {}),
    ...(composition && relations.type === 'module' ? { composedInto: relations.composedInto } : {}),
    ...(relations.uses.length ? { uses: relations.uses } : {}),
    ...(relations.links.length ? { links: relations.links } : {}),
    ...(relations.usedBy.length ? { usedBy: relations.usedBy } : {}),
  };
}

/**
 * The card of a deployed agent, read off the plane. The entry is the one
 * the caller holds or the one the plane describes; the relations come
 * off the plane (who uses it, the modules it links, an interface's
 * implementors), a module's carriers off the versions, the running
 * version's start off the history and the accounts off the auth agent. What
 * the plane cannot answer leaves its lines off. Undefined when no
 * contract can be read: the agent has no card.
 *
 * @param plane - The plane the agent runs on.
 * @param agentId - The agent, by id.
 * @param options - What is already known and what to leave unread.
 * @returns The card's input for the card view, or undefined.
 * @example
 * const card = await cardOnPlane(client, 'ops/greeter');
 */
export async function cardOnPlane(
  plane: CardPlane,
  agentId: string,
  options: PlaneCardOptions = {},
): Promise<CardInput | undefined> {
  const entries = options.entries ?? (await quietly(() => plane.entries())) ?? [];
  const entry = options.known?.entry ?? entries.find((one) => one.agentId === agentId);
  const contract =
    options.known?.contract ??
    (options.known?.entry ? entry?.contract : undefined) ??
    (await quietly(() => plane.agentContract?.(agentId)))?.contract ??
    entry?.contract;
  if (entry === undefined || contract === undefined) return undefined;
  // A module's card names the agents whose newest version composes
  // it; versions that cannot be read leave the line off.
  const versions =
    entry.type === 'module'
      ? (options.versions ?? (await quietly(() => plane.versions?.())))
      : undefined;
  const relations = agentMap(entry, entries, versions);
  const deployedAt =
    options.afterDeploy === true
      ? undefined
      : await quietly(() => plane.history?.(agentId)).then(
          (entries) => entries?.find((entry) => entry.status === 'active')?.at ?? entries?.[0]?.at,
        );
  const accounts =
    options.afterDeploy === true ? [] : accountLines(await quietly(() => plane.auth?.(agentId)));
  const compiled = options.afterDeploy === true ? undefined : readCompiledBy(entry.compiled);
  // A third party's entry carries its package mark: the version and the
  // publisher the package states.
  const installed =
    entry.package === undefined
      ? undefined
      : {
          ...(entry.package.version === undefined ? {} : { version: entry.package.version }),
          ...(entry.package.publisher === undefined ? {} : { publisher: entry.package.publisher }),
        };
  // An implementor serves an interface. Verification pairs and standalone
  // copies of modules have no tools of their own, as in Agent info.
  const addresses =
    options.address === undefined || entry.type === 'interface' || entry.form !== undefined
      ? undefined
      : agentAddresses(options.address.plane, agentWrittenIn(options.address.namespace, agentId));
  return {
    agentId,
    contract,
    functions: entry.functions,
    shell: options.shell ?? commandShell(),
    ...(addresses === undefined ? {} : { addresses }),
    ...(entry.type === undefined ? {} : { type: entry.type }),
    ...cardRelations(relations, versions !== undefined),
    ...(entry.verified === undefined ? {} : { verified: entry.verified }),
    ...(usesLoopModule(entry.uses) ? { loop: true } : {}),
    ...(installed === undefined ? {} : { installed }),
    ...(deployedAt === undefined ? {} : { deployedAt }),
    ...(compiled === undefined ? {} : { compiled }),
    ...(accounts.length === 0 ? {} : { accounts }),
  };
}

/** How the card of a package is read. */
export interface PackageCardOptions {
  /** The workspace whose packages say who uses and implements the
   * agent; absent, no relations are read. */
  agentsRoot?: string;
  /** The shell the `call it` line is pasted into; this machine's
   * when absent. */
  shell?: CommandShell;
  /** The head's state: `compiled`, a package in the tree, when absent;
   * `registry`, a package read off the registry. */
  state?: 'compiled' | 'registry';
}

/** The workspace a file lies in: the nearest directory above it that
 * holds the marker; undefined outside any workspace. */
export function workspaceRootOf(file: string): string | undefined {
  let dir = dirname(resolve(file));
  for (;;) {
    if (existsSync(join(dir, WORKSPACE_MARKER))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/** The manifests of the workspace's other packages, read off the
 * tree; a package that does not read is left out. */
function manifestsBeside(agentsRoot: string, agentId: string): PackageManifest[] {
  let packages: Record<string, { path: string }>;
  try {
    packages = treePackages(agentsRoot).packages;
  } catch {
    return [];
  }
  const manifests: PackageManifest[] = [];
  for (const [id, entry] of Object.entries(packages)) {
    if (id === agentId) continue;
    try {
      manifests.push(readCernPackage(readFileSync(entry.path)).manifest);
    } catch {
      // A package that does not read says nothing of its relations.
    }
  }
  return manifests;
}

/** Local packages carry dependency IDs. Resolve their kinds against the
 * workspace, where a module can be distinguished from a remote call. */
export function packageMap(pkg: CernPackage, agentsRoot?: string): AgentMap {
  const { manifest } = pkg;
  const beside = agentsRoot ? manifestsBeside(agentsRoot, manifest.name) : [];
  const entry = (item: PackageManifest): MapEntry => ({
    agentId: item.name,
    type: isLoopTarget(item.target) ? 'loop' : item.type,
    uses: Object.keys(item.uses),
    implements: item.implements ?? [],
  });
  return agentMap(entry(manifest), beside.map(entry), [], pkg.source);
}

/**
 * The card of a package, read off its own manifest and the packages
 * beside it: what it uses and implements, what compiled it, what it
 * needs, its verified stamp when it carries one, and off the
 * workspace's other manifests who uses it and, for an interface, who
 * implements it. A package without a contract reads with no functions.
 *
 * @param pkg - The package, read and verified.
 * @param options - The workspace to read the relations from, and the shell.
 * @returns The card's input for the card view, in the compiled state.
 * @example
 * cardText(cardOfPackage(pkg, { agentsRoot }));
 */
export function cardOfPackage(pkg: CernPackage, options: PackageCardOptions = {}): CardInput {
  const { manifest } = pkg;
  const agentId = manifest.name;
  const relations = packageMap(pkg, options.agentsRoot);
  const { provenance } = manifest;
  const compiled = readCompiledBy({
    ...(provenance.assistant === undefined ? {} : { assistant: provenance.assistant }),
    ...(provenance.cernanto === undefined ? {} : { cernanto: provenance.cernanto }),
    ...(provenance.doctrine === undefined ? {} : { doctrine: provenance.doctrine }),
  });
  return {
    agentId,
    contract: pkg.contract ?? '',
    state: options.state ?? 'compiled',
    type: manifest.type,
    functions: manifest.functions,
    shell: options.shell ?? commandShell(),
    ...cardRelations(relations, false),
    ...(provenance.verified === undefined ? {} : { verified: { at: provenance.verified.at } }),
    ...(isLoopTarget(manifest.target) ? { loop: true } : {}),
    ...(compiled === undefined ? {} : { compiled }),
  };
}
