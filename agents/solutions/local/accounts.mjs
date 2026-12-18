// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Only for the new local test namespace. Nothing here is an administrator login.
export function readerAccounts() {
  const dir = join(homedir(), '.local', 'share', 'cernanto', 'solution-services');
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  const settings = Object.fromEntries(
    read('apps.env')
      .trim()
      .split('\n')
      .map((line) => line.split('=')),
  );
  const host = '127.0.0.1';
  const username = 'cernanto-reader';
  return {
    sftp: {
      host,
      port: '12222',
      username: 'intake',
      privateKey: read('intake'),
      fingerprint: execFileSync('ssh-keygen', ['-lf', join(dir, 'sftp-host.pub'), '-E', 'sha256'], {
        encoding: 'utf8',
      }).split(' ')[1],
    },
    postgres: {
      host,
      port: '15432',
      database: 'solutions',
      user: 'solution_agent',
      password: read('postgres-agent').trim(),
    },
    erpnext: { baseUrl: 'http://127.0.0.1:18080', ...JSON.parse(read('erp.json')) },
    fineract: {
      baseUrl: 'http://127.0.0.1:18081/fineract-provider/api/v1',
      tenant: 'default',
      username,
      password: settings.FIN_READER,
    },
    openimis: {
      baseUrl: 'http://127.0.0.1:18083/api/api_fhir_r4',
      username,
      password: settings.IMIS_READER,
    },
  };
}
