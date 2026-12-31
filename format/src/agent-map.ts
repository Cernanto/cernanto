// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { parseSourceLabels } from './source-labels.js';
import { usesLoopModule } from './naming.js';

/** The part of a deployed agent or package that describes its connections. */
export interface MapEntry {
  agentId: string;
  type?: string;
  uses: readonly string[];
  links?: readonly string[];
  implements?: readonly { id: string }[];
  form?: string;
}

export interface MapVersion {
  agentId?: string;
  version: number;
  composition?: Record<string, string>;
}

export interface AgentMap {
  agentId: string;
  type: string;
  uses: string[];
  links: string[];
  usedBy: string[];
  implements: string[];
  implementedBy: string[];
  /** Modules can also run inside agents that reach them through an interface. */
  composedInto: string[];
}

export function isTesterAgent(agentId: string): boolean {
  return /-tester-[^/]+-r\d+$/.test(agentId);
}

/** Read only the newest version of each host, including a version that dropped a module. */
export function carriersByComposition(versions: readonly MapVersion[]): Map<string, string[]> {
  const newest = new Map<string, MapVersion>();
  for (const version of versions) {
    if (version.agentId === undefined) continue;
    const known = newest.get(version.agentId);
    if (!known || version.version > known.version) newest.set(version.agentId, version);
  }
  const carriers = new Map<string, string[]>();
  for (const [agentId, version] of newest) {
    for (const moduleId of Object.keys(version.composition ?? {})) {
      carriers.set(moduleId, [...(carriers.get(moduleId) ?? []), agentId]);
    }
  }
  for (const list of carriers.values()) list.sort();
  return carriers;
}

/** The CLI and notebook use the same direct dependencies. A grant says what
 * an agent can call. Traces tell the Map which calls actually ran. */
export function agentMap(
  entry: MapEntry,
  entries: readonly MapEntry[],
  versions: readonly MapVersion[] = [],
  source?: string,
): AgentMap {
  const { agentId } = entry;
  const others = entries.filter(
    (one) =>
      one.agentId !== agentId &&
      one.form !== 'test' &&
      one.form !== 'tester' &&
      !isTesterAgent(one.agentId),
  );
  const type = usesLoopModule(entry.uses) ? 'loop' : (entry.type ?? 'service');
  const labels = source === undefined ? undefined : parseSourceLabels(source).head;
  const resources = labels?.uses.filter((item) => /^(npm|file|openapi|mcp):/.test(item)) ?? [];
  const documents = labels?.implements.filter((item) => item.startsWith('openapi:')) ?? [];
  // A package or landed entry can name a module only under uses.
  // Resolve its type from the same listing, never from indirect composition.
  const modules = new Set(others.filter((one) => one.type === 'module').map((one) => one.agentId));
  const links = new Set([...(entry.links ?? []), ...entry.uses.filter((id) => modules.has(id))]);
  const ids = (list: readonly MapEntry[]): string[] =>
    [...new Set(list.map((one) => one.agentId))].sort();
  return {
    agentId,
    type,
    uses: [...new Set([...entry.uses.filter((id) => !links.has(id)), ...resources])],
    links: [...links],
    usedBy: ids(others.filter((one) => one.uses.includes(agentId) || one.links?.includes(agentId))),
    implements: [...new Set([...(entry.implements ?? []).map((face) => face.id), ...documents])],
    implementedBy:
      type === 'interface'
        ? ids(others.filter((one) => one.implements?.some((face) => face.id === agentId)))
        : [],
    composedInto:
      type === 'module'
        ? (carriersByComposition(versions).get(agentId) ?? []).filter((id) =>
            others.some((one) => one.agentId === id),
          )
        : [],
  };
}
