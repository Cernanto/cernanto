// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import type { Command } from 'commander';

import {
  agentAddresses,
  agentWrittenIn,
  CernantoError,
  isLoopTarget,
  parseContract,
  readCernPackage,
} from '@cernanto/package-format';
import type { CernPackage, OutsideAddresses } from '@cernanto/package-format';

import { readSeams, readTarget, registryPackage } from './agent-package.js';
import type { ReadPlane, ReadSeams } from './agent-package.js';
import type { PlaneAddress } from './card.js';
import { functionLines } from './card-view.js';
import { currentPlane } from './gateway-client.js';
import { commandNamespace, pasted } from './namespace.js';
import { agentDisplayName, asNotDeployed, commandShell, fail, outputOf } from './output.js';
import type { OutputOptions } from './output.js';
import type { RegistryClient } from './registry.js';

/** Only the public calling surface, whether read from a plane or a package. */
interface ContractView {
  agentId: string;
  type: string;
  description?: string | undefined;
  contract: string;
  functions: string[];
  addresses?: OutsideAddresses;
}

function showContract(view: ContractView, options: OutputOptions): string {
  const { agentId, type, description, contract, functions, addresses } = view;
  if (options.output === 'json') {
    const served = type === 'interface' || !functions.length ? undefined : functions;
    const names = parseContract(contract, served).functions.map((fn) => fn.name);
    return JSON.stringify({ ...view, functions: names }, null, 2) + '\n';
  }
  const lines = [[agentDisplayName(agentId), agentId, type].join('   ')];
  if (description) lines.push(description);
  if (addresses)
    lines.push(
      '',
      `api    ${addresses.api}`,
      `mcp    ${addresses.mcp}`,
      `setup  ${pasted('mcp', agentId, agentId)}`,
    );
  if (type === 'worker') lines.push('', 'Workers run on their own and have no callable functions.');
  else lines.push(...functionLines({ agentId, type, contract, functions, shell: commandShell() }));
  return lines.join('\n') + '\n';
}

function packageContract(pkg: CernPackage, options: OutputOptions): string {
  const { manifest } = pkg;
  return showContract(
    {
      agentId: manifest.name,
      type: isLoopTarget(manifest.target) ? 'loop' : manifest.type,
      description: manifest.description,
      functions: manifest.functions,
      contract: pkg.contract ?? '',
    },
    options,
  );
}

export function contractOfFile(file: string, options: OutputOptions): string {
  return packageContract(readCernPackage(readFileSync(file)), options);
}

export async function contractOfAgent(
  client: ReadPlane,
  agentId: string,
  options: OutputOptions,
  address?: PlaneAddress,
): Promise<string> {
  const agent = await client.agentContract(agentId).catch((error: unknown) => {
    throw asNotDeployed(error, agentId, pasted('ls', '', agentId));
  });
  const { contract } = agent;
  if (contract === undefined)
    throw new CernantoError({ kind: 'terminal', message: `no recorded contract for "${agentId}"` });
  return showContract(
    {
      agentId,
      type: agent.type,
      description: agent.description,
      functions: agent.functions,
      contract,
      ...(address && agent.type !== 'interface' && !agent.form
        ? { addresses: agentAddresses(address.plane, agentWrittenIn(address.namespace, agentId)) }
        : {}),
    },
    options,
  );
}

export async function contractOfRegistry(
  registry: RegistryClient,
  ref: string,
  options: OutputOptions,
): Promise<string> {
  return packageContract((await registryPackage(registry, ref)).pkg, options);
}

export function contractTarget(
  target: string,
  options: OutputOptions,
  seams: ReadSeams,
  address?: PlaneAddress,
): Promise<string> {
  return readTarget(target, seams, {
    file: (path) => contractOfFile(path, options),
    registry: (registry, ref) => contractOfRegistry(registry, ref, options),
    plane: (plane, agentId) => contractOfAgent(plane, agentId, options, address),
  });
}

export function registerContract(program: Command): void {
  program
    .command('contract')
    .argument(
      '<agent-id-or-package>',
      'a deployed agent ID, a .cern file or a registry package (name or name@version)',
    )
    .option('-o, --output <format>', 'text or json. JSON includes the TypeScript contract')
    .description('show the functions, inputs, results and example calls for an agent')
    .action(async (target: string, options: { output?: string }) => {
      try {
        process.stdout.write(
          await contractTarget(target, outputOf(options), readSeams(), {
            plane: currentPlane().baseUrl,
            namespace: commandNamespace(),
          }),
        );
      } catch (error) {
        fail(error);
      }
    });
}
