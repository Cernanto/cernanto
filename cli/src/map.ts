// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import type { Command } from 'commander';
import { agentSelection, readCernPackage } from '@cernanto/package-format';
import type { AgentMap } from '@cernanto/package-format';

import { readSeams, readTarget, registryPackage } from './agent-package.js';
import type { ReadSeams } from './agent-package.js';
import { packageMap, workspaceRootOf } from './card.js';
import { relationshipRows } from './card-view.js';
import type { AgentMapResult } from './gateway/types.gen.js';
import { pasted } from './namespace.js';
import { agentDisplayName, asNotDeployed, fail, outputOf } from './output.js';
import type { OutputOptions } from './output.js';

export function mapText(map: AgentMap): string {
  const rows = relationshipRows(map);
  const width = Math.max(0, ...rows.map(([label]) => label.length));
  return [
    [agentDisplayName(map.agentId), map.agentId, map.type].join('   '),
    ...(rows.length
      ? rows.map(([label, value]) => label.padEnd(width + 2) + value)
      : ['No direct connections.']),
    '',
  ].join('\n');
}

function graphText(graph: AgentMapResult): string {
  if (graph.agent !== undefined) {
    const center = graph.agents.find((node) => node.agentId === graph.agent);
    if (!center) throw new Error(`The map is missing the requested agent "${graph.agent}".`);
    return mapText(center);
  }
  const count = graph.agents.length;
  const title = [
    graph.namespace,
    ...graph.prefixes,
    `${count} agent${count === 1 ? '' : 's'}`,
  ].join('   ');
  return [title, ...graph.agents.map((node) => mapText(node).trimEnd())].join('\n\n') + '\n';
}

export async function mapTarget(
  targets: readonly string[],
  options: OutputOptions,
  seams: ReadSeams,
): Promise<string> {
  const selection = agentSelection(targets);
  const target = selection.agent;
  const result =
    target === undefined
      ? await seams.plane().agentMap(selection)
      : await readTarget<AgentMap | AgentMapResult>(target, seams, {
          plane: (plane, agentId) =>
            plane.agentMap({ agent: agentId, prefixes: [] }).catch((error: unknown) => {
              throw asNotDeployed(error, agentId, pasted('ls', '', agentId));
            }),
          // A file or registry package has no live namespace. Its map is local.
          file: (file) => packageMap(readCernPackage(readFileSync(file)), workspaceRootOf(file)),
          registry: async (registry, ref) => packageMap((await registryPackage(registry, ref)).pkg),
        });
  if (options.output === 'json') return JSON.stringify(result, null, 2) + '\n';
  return 'agents' in result ? graphText(result) : mapText(result);
}

export function registerMap(program: Command): void {
  program
    .command('map')
    .argument(
      '[targets...]',
      'give one agent ID, a .cern file or a registry package. End each group with / as in shop/ billing/. Omit all targets to show the namespace',
    )
    .option('-o, --output <format>', 'text or json')
    .description('show agent dependencies, callers and interfaces')
    .action(async (targets: string[], options: { output?: string }) => {
      try {
        process.stdout.write(await mapTarget(targets, outputOf(options), readSeams()));
      } catch (error) {
        fail(error);
      }
    });
}
