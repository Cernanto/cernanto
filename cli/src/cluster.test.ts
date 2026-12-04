// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Command } from 'commander';

import { emptyHostWords, emptyReleaseWords, hostRows, registerCluster } from './cluster.js';

// The `cluster` group's words: hosts with nothing, the plane's hosts as
// a table; upgrade with one release, the one the hosts upgrade to;
// drain with one host, told to let its copies go.

test('cluster is a group of three verbs: hosts, upgrade with a release and drain with a host', () => {
  const program = new Command('cernanto');
  registerCluster(program);
  const group = program.commands.find((command) => command.name() === 'cluster');
  assert.ok(group !== undefined, 'cluster registers');
  assert.equal(group.description(), "the operator's words on a plane of several servers");
  assert.deepEqual(
    group.commands.map((command) => command.name()),
    ['hosts', 'upgrade', 'drain'],
  );
  const hosts = group.commands.find((command) => command.name() === 'hosts');
  assert.ok(hosts !== undefined);
  assert.deepEqual(hosts.registeredArguments, []);
  assert.deepEqual(
    hosts.options.map((option) => option.long),
    ['--output', '--no-headers'],
  );
  const upgrade = group.commands.find((command) => command.name() === 'upgrade');
  assert.ok(upgrade !== undefined);
  assert.deepEqual(
    upgrade.registeredArguments.map((arg) => [arg.name(), arg.required]),
    [['release', true]],
  );
  assert.equal(upgrade.description(), 'name the release the hosts upgrade to, one host at a time');
  assert.deepEqual(upgrade.options, []);
  const drain = group.commands.find((command) => command.name() === 'drain');
  assert.ok(drain !== undefined);
  assert.deepEqual(
    drain.registeredArguments.map((arg) => [arg.name(), arg.required]),
    [['host', true]],
  );
  assert.equal(
    drain.description(),
    'tell one host to let its copies go for the other hosts to take',
  );
  assert.deepEqual(drain.options, []);
  // The verbs live in the group alone: no root verb duplicates them.
  assert.ok(
    !program.commands.some((command) => ['hosts', 'upgrade', 'drain'].includes(command.name())),
  );
});

// A host's row says whether it is live, its processors in millicores,
// its memory in Mi, its release, and its pressure as a share of its
// memory when it measures one.
test("the hosts table reads each host in the operator's words", () => {
  assert.deepEqual(
    hostRows([
      {
        name: 'core-a',
        ready: true,
        cpuMillicores: 4000,
        memoryMi: 8192,
        release: '0.9.4',
        pressure: 0.374,
      },
      { name: 'core-b', ready: false, cpuMillicores: 2000, memoryMi: 4096.4, release: '0.9.3' },
    ]),
    [
      ['core-a', 'yes', '4000m', '8192Mi', '0.9.4', '37%'],
      ['core-b', 'no', '2000m', '4096Mi', '0.9.3', '-'],
    ],
  );
  assert.deepEqual(hostRows([]), []);
});

// The verbs refuse an empty argument in words, before any request.
test('an empty release or host is refused in words before any request', () => {
  assert.equal(emptyReleaseWords(' '), 'a release is needed: cernanto cluster upgrade <release>');
  assert.equal(emptyReleaseWords('0.3.0'), undefined);
  assert.equal(emptyHostWords(''), 'a host is needed: cernanto cluster drain <host>');
  assert.equal(emptyHostWords('core-a'), undefined);
});
