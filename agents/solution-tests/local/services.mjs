// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { docker, prepareState, state } from './docker.mjs';
import { fixtures } from './files.mjs';
import { seedDatabase, verifyDatabase } from './database.mjs';
import { seedFhir, verifyFhir, waitForFhir } from './fhir.mjs';

const root = import.meta.dirname;
const samples = resolve(root, '../../solutions');
const project = 'cernanto-solutions-local';
function compose(args, options) {
  return docker(
    ['compose', '--project-name', project, '-f', join(root, 'compose.yaml'), ...args],
    options,
  );
}

function prepare() {
  const volume = project + '_database';
  if (docker(['volume', 'ls', '-q']).split('\n').includes(volume)) {
    for (const key of [
      'postgres-admin',
      'postgres-agent',
      'spring.datasource.password',
      'intake',
      'intake.pub',
      'sftp-host',
      'sftp-host.pub',
    ]) {
      if (!existsSync(join(state, key)))
        throw new Error(
          'Restore ' + key + ' from the original private state before reusing the volume.',
        );
    }
  }
  prepareState();
  // Only the private directory's owner can reach these files. Docker mounts
  // individual secrets read-only for the different container users.
  for (const name of ['postgres-admin', 'postgres-agent', 'spring.datasource.password']) {
    const path = join(state, name);
    if (!existsSync(path))
      writeFileSync(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o444 });
  }
  for (const key of ['sftp-host', 'intake']) {
    const file = join(state, key);
    if (!existsSync(file))
      execFileSync('ssh-keygen', [
        '-q',
        '-t',
        'ed25519',
        '-N',
        '',
        '-C',
        project + '-' + key,
        '-f',
        file,
      ]);
  }
  chmodSync(join(state, 'sftp-host'), 0o444);
  const publicKey = (key) => readFileSync(join(state, key + '.pub'), 'utf8').trim();
  writeFileSync(join(state, 'known_hosts'), '[127.0.0.1]:12222 ' + publicKey('sftp-host') + '\n');
  writeFileSync(
    join(state, 'reader.json'),
    JSON.stringify({
      users: [
        {
          username: 'intake',
          status: 1,
          home_dir: '/srv/sftpgo/data/intake',
          public_keys: [publicKey('intake')],
          permissions: { '/': ['list', 'download'] },
        },
      ],
    }),
  );
  for (const name of fixtures) {
    const file = join(state, 'incoming', name);
    mkdirSync(dirname(file), { recursive: true, mode: 0o755 });
    if (!existsSync(file)) copyFileSync(join(samples, name), file);
    chmodSync(file, 0o644);
  }
}

function verifySftp() {
  const scratch = mkdtempDisposableSync(join(tmpdir(), 'cernanto-sftp-'));
  try {
    const args = [
      '-F',
      '/dev/null',
      '-b',
      '-',
      '-P',
      '12222',
      '-i',
      join(state, 'intake'),
      '-o',
      'BatchMode=yes',
      '-o',
      'IdentitiesOnly=yes',
      '-o',
      'IdentityAgent=none',
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      'GlobalKnownHostsFile=/dev/null',
      '-o',
      'UserKnownHostsFile="' + join(state, 'known_hosts') + '"',
      'intake@127.0.0.1',
    ];
    const options = {
      cwd: scratch.path,
      encoding: 'utf8',
      timeout: 25000,
      env: { ...process.env, LC_ALL: 'C' },
    };
    const commands = fixtures.map((src, index) => 'get /' + src + ' ' + index);
    execFileSync('sftp', args, { ...options, input: commands.join('\n') + '\n' });
    for (const [index, name] of fixtures.entries()) {
      assert.deepEqual(
        readFileSync(join(scratch.path, String(index))),
        readFileSync(join(samples, name)),
        name,
      );
    }
    const refused = spawnSync('sftp', args, {
      ...options,
      input: 'put 0 /probe-' + randomUUID() + '.pdf\n',
    });
    if (refused.error) throw refused.error;
    assert.notEqual(refused.status, 0, 'The intake user must be read-only');
    assert.match(refused.stderr, /permission denied|read-only file system/i);
    console.log(
      'SFTPGo · ' + fixtures.length + ' original files matched and the upload was refused',
    );
  } finally {
    scratch.remove();
  }
}

function verifyPorts() {
  for (const [service, internal, port] of [
    ['postgres', 5432, 15432],
    ['sftp', 2022, 12222],
    ['fhir', 8080, 8090],
  ]) {
    const actual = compose(['port', service, String(internal)]).trim();
    assert.equal(
      actual,
      '127.0.0.1:' + port,
      service + ' must be published on the local machine only',
    );
  }
}

const cli = process.argv[2] ?? 'status';
if (cli === 'up' || cli === 'check') {
  if (cli === 'up') {
    prepare();
    compose(['up', '-d', '--wait', '--wait-timeout', '90'], { stdio: 'inherit' });
  }
  verifyPorts();
  if (cli === 'up') seedDatabase(compose, samples);
  verifyDatabase(compose);
  verifySftp();
  await waitForFhir();
  if (cli === 'up') await seedFhir(samples);
  await verifyFhir(samples);
  console.log('Local solution services ready. Private state: ' + state);
} else if (cli === 'stop') {
  compose(['stop'], { stdio: 'inherit' });
} else if (cli === 'status') {
  compose(['ps', '-a', '--format', '{{.Service}}  {{.Status}}  {{.Ports}}'], { stdio: 'inherit' });
} else if (cli === 'sql') {
  compose(
    [
      'exec',
      'postgres',
      'sh',
      '-ec',
      'export PGPASSWORD="$(cat /run/secrets/postgres-agent)"\nexec psql -X -h 127.0.0.1 -U solution_agent -d solutions',
    ],
    { stdio: 'inherit' },
  );
} else {
  throw new Error('Choose up, check, sql, status or stop.');
}
