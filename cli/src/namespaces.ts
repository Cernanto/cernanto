// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';
import {
  CernantoError,
  DEFAULT_NAMESPACE,
  deleteNamespace,
  NAMESPACE_FORM,
  NAMESPACE_PATTERN,
} from '@cernanto/package-format';
import type { NamespaceDeletePlane } from '@cernanto/package-format';

import { currentPlane } from './gateway-client.js';
import type { Plane } from './gateway-client.js';
import type { NamespaceLine } from './gateway/types.gen.js';
import { keptNamespace } from './namespace.js';
import { fail, outputOf, render } from './output.js';
import type { OutputOptions } from './output.js';
import { ServerClient } from './server-client.js';

// `cernanto namespace`: the plane's namespaces. With no
// word it lists them, each with the count of its agents, the one a
// bare command acts in marked. `create <name>` makes one. `delete
// <name>` removes a namespace and everything in it.
// THE CLI DOES THE DELETE, with the operations a person already has,
// by the steps the client kit holds for the cli and the web UI alike
// (`deleteNamespace`): the plane itself removes a namespace only when
// nothing stands under it.

/** The listing: each namespace with the count of its agents, the one a
 * bare command acts in marked.
 * @param namespaces - The plane's namespaces, as it answers them.
 * @param current - The namespace a bare command acts in.
 * @param options - The output's form.
 * @returns The text.
 * @example namespaceList(await client.namespaces(), 'default', {});
 */
export function namespaceList(
  namespaces: NamespaceLine[],
  current: string,
  options: OutputOptions,
): string {
  if (options.output === 'json') return `${JSON.stringify({ namespaces }, null, 2)}\n`;
  return render(
    namespaces,
    {
      headers: ['', 'NAMESPACE', 'AGENTS'],
      rows: namespaces.map((one) => [
        one.name === current ? '*' : '',
        one.name,
        `${String(one.agents)} agent${one.agents === 1 ? '' : 's'}`,
      ]),
    },
    { ...options, noHeaders: true },
  );
}

/** The plane a delete of a namespace speaks to, over the gateway. */
function deletePlane(plane: Plane): NamespaceDeletePlane {
  const own = new ServerClient(plane);
  return {
    namespaces: () => own.namespaces(),
    namespaceDelete: (name) => own.namespaceDelete(name),
    of: (namespace) => {
      const client = new ServerClient(plane, namespace);
      return {
        entries: () => client.entries(),
        agentDelete: (agentId, force, life) => client.agentDelete(agentId, force, life),
        configList: () => client.configList(),
        configSet: (key, value) => client.configSet(key, value),
        auth: () => client.auth(),
        authLogout: (agent, name) => client.authLogout(agent, name),
        notebooks: () => client.notebooks(),
        workspaceFiles: () => client.workspaceFiles(),
        workspaceFileRemove: (path, expected) => client.workspaceFileRemove(path, expected),
        notebookRemove: (name, expected) => client.notebookRemove(name, expected),
      };
    },
  };
}

export function registerNamespace(program: Command): void {
  const namespace = program
    .command('namespace')
    .option('-o, --output <format>', 'table or json')
    .description(
      'list namespaces on the plane, create a namespace or delete one and all its contents',
    )
    .action(async (options: { output?: string }) => {
      try {
        process.stdout.write(
          namespaceList(
            await new ServerClient().namespaces(),
            keptNamespace() ?? DEFAULT_NAMESPACE,
            outputOf(options),
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  namespace
    .command('create')
    .argument('<name>', NAMESPACE_FORM)
    .description('create a namespace')
    .action(async (name: string) => {
      try {
        if (!NAMESPACE_PATTERN.test(name)) {
          throw new CernantoError({
            kind: 'terminal',
            message: `"${name}" is no namespace's name: ${NAMESPACE_FORM}`,
          });
        }
        await new ServerClient().namespaceCreate(name);
        process.stdout.write(`namespace "${name}" made\n`);
      } catch (error) {
        fail(error);
      }
    });
  namespace
    .command('delete')
    .argument('<name>', 'the namespace to delete')
    .description(
      'delete the namespace and all its agents, notebooks, workspace files, settings and logins',
    )
    .action(async (name: string) => {
      try {
        await deleteNamespace(deletePlane(currentPlane()), name, (line) => {
          process.stdout.write(line);
        });
      } catch (error) {
        fail(error);
      }
    });
}
