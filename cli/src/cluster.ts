// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';

import type { HostSummary } from './gateway/types.gen.js';
import { fail, outputOf, render } from './output.js';
import { ServerClient } from './server-client.js';

// `cernanto cluster`: the operator's words on a plane of several
// servers, a group for what such a plane alone has. `hosts` lists the
// plane's hosts, one per heartbeat, with what each has and the release
// it runs, a laptop's one host among them. `upgrade <release>` names
// the release the plane's hosts upgrade to, one host at a time, each
// draining first: the plane's release word, written through the
// gateway and the controller, which every host reads against the
// releases installed on it. `drain <host>` tells one host to let its
// copies go for the other hosts to take. A plane of one machine refuses
// both: its release is the machine's own, and nothing drains on one machine.

/** The words that refuse an empty release, else undefined: commander
 * requires the argument, and an empty string still passes. */
export function emptyReleaseWords(release: string): string | undefined {
  return release.trim() === ''
    ? 'a release is needed: cernanto cluster upgrade <release>'
    : undefined;
}

/** The words that refuse an empty host, else undefined. */
export function emptyHostWords(host: string): string | undefined {
  return host.trim() === '' ? 'a host is needed: cernanto cluster drain <host>' : undefined;
}

/** The hosts table's rows: each host's name, whether it is live, its
 * processors and its memory, its release and its pressure. */
export function hostRows(hosts: HostSummary[]): string[][] {
  return hosts.map((host) => [
    host.name,
    host.ready ? 'yes' : 'no',
    `${String(Math.round(host.cpuMillicores))}m`,
    `${String(Math.round(host.memoryMi))}Mi`,
    host.release,
    host.pressure === undefined ? '-' : `${String(Math.round(host.pressure * 100))}%`,
  ]);
}

export function registerCluster(program: Command): void {
  const cluster = program
    .command('cluster')
    .description('manage hosts and releases on a plane with several servers');
  cluster
    .command('hosts')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description("list each host's status, CPU, memory and release")
    .action(async (options: { output?: string; headers?: boolean }) => {
      try {
        const listed = await new ServerClient().hosts();
        process.stdout.write(
          render(
            listed.hosts,
            {
              headers: ['NAME', 'READY', 'CPU', 'MEMORY', 'RELEASE', 'PRESSURE'],
              rows: hostRows(listed.hosts),
            },
            outputOf(options),
          ),
        );
      } catch (error) {
        fail(error);
      }
    });
  cluster
    .command('upgrade')
    .argument('<release>')
    .description('upgrade to the specified release, one host at a time')
    .action(async (release: string) => {
      try {
        const refused = emptyReleaseWords(release);
        if (refused !== undefined) throw new Error(refused);
        const outcome = await new ServerClient().upgrade(release);
        process.stdout.write(`Hosts will upgrade to ${outcome.release} one at a time.\n`);
      } catch (error) {
        fail(error);
      }
    });
  cluster
    .command('drain')
    .argument('<host>')
    .description('drain a host by moving its agent copies to other hosts')
    .action(async (host: string) => {
      try {
        const refused = emptyHostWords(host);
        if (refused !== undefined) throw new Error(refused);
        const outcome = await new ServerClient().drainHost(host);
        process.stdout.write(
          `Draining ${outcome.host}. Its agent copies will move to other hosts.\n`,
        );
      } catch (error) {
        fail(error);
      }
    });
}
