// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { readSeams } from './agent-package.js';
import { saveContext } from './context.js';
import { whenLoopbackDown } from './gateway-client.js';
import { asHome } from './home.fixture.js';
import {
  RegistryClient,
  authorizeUrlOf,
  loadRegistryAuth,
  registryClient,
  registryEndpoints,
  registryHosts,
  registryTokenLogin,
  saveRegistryAuth,
  unverifiedPublishWords,
} from './registry.js';
import { hasUsers } from './machine.fixture.js';
import { ServerClient } from './server-client.js';

// The registry client's own rules, provable without the gate. The
// protocol round trips (publish, search, resolve, the login flow) are
// proven against the real gate in the maintainers' test tiers.

test("the registry hosts are the plane's settings, the public registry's otherwise", async () => {
  // No plane at hand, or one without the settings: the public hosts.
  const endpoints = await registryEndpoints();
  assert.match(endpoints.gateUrl, /^https:\/\/[^/]+$/);
  assert.match(endpoints.indexUrl, /^https:\/\/[^/]+$/);
  const unset = await registryEndpoints({ configGet: () => Promise.resolve({ value: null }) });
  assert.deepEqual(unset, endpoints);
  const silent = await registryEndpoints({
    configGet: () => Promise.reject(new Error('no plane')),
  });
  assert.deepEqual(silent, endpoints);
  // A plane that names the hosts steers the cli, a trailing slash
  // trimmed; the same setting steers the plane's own landing.
  const asked: unknown[] = [];
  const configured = await registryEndpoints({
    configGet: (key) => {
      asked.push(key);
      return Promise.resolve({
        value:
          key === 'cernanto/controller/install/registry-gate'
            ? 'http://127.0.0.1:7001/'
            : 'http://127.0.0.1:7002',
      });
    },
  });
  assert.deepEqual(configured, {
    gateUrl: 'http://127.0.0.1:7001',
    indexUrl: 'http://127.0.0.1:7002',
  });
  assert.deepEqual(asked, [
    'cernanto/controller/install/registry-gate',
    'cernanto/controller/install/registry-index',
  ]);
  const url = authorizeUrlOf(
    'https://github.com/login/oauth/authorize',
    'cid',
    'http://x/cb',
    's1',
  );
  assert.match(url, /client_id=cid/);
  assert.match(url, /state=s1/);
});

test('a registry command starts no parked plane: it takes the registry a running plane names, and the public one otherwise', async () => {
  const own = { gateUrl: 'http://127.0.0.1:7001', indexUrl: 'http://127.0.0.1:7002' };
  // A plane that names a registry of its own, parked until it is started.
  const plane = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
    });
    request.on('end', () => {
      const { key } = JSON.parse(body) as { key: string };
      response.setHeader('content-type', 'application/json');
      response.end(
        JSON.stringify({ value: key.endsWith('/registry-gate') ? own.gateUrl : own.indexUrl }),
      );
    });
  });
  plane.unref();
  const listen = (port: number): Promise<number> =>
    new Promise((resolve) => {
      plane.listen(port, '127.0.0.1', () => {
        resolve((plane.address() as AddressInfo).port);
      });
    });
  const port = await listen(0);
  await new Promise<void>((resolve) => {
    plane.close(() => {
      resolve();
    });
  });
  await asHome(mkdtempSync(join(tmpdir(), 'registry-parked-')), async () => {
    saveContext('local', { server: `http://127.0.0.1:${String(port)}`, token: 'operator' });
    let starts = 0;
    whenLoopbackDown(async () => {
      starts += 1;
      await listen(port);
      return true;
    });
    try {
      // Every registry command, and a read of a package by its version,
      // opens the registry one of these ways.
      const open = await registryEndpoints();
      assert.deepEqual(await registryHosts(), open);
      assert.equal((await registryClient(false)).gateUrl, open.gateUrl);
      assert.equal((await readSeams().registry()).indexHost, open.indexUrl);
      assert.equal(starts, 0);
      // A deploy needs the plane: it starts it, and reads both settings off it.
      assert.deepEqual(await registryEndpoints(ServerClient.ofDeploy()), own);
      assert.equal(starts, 1);
      // The plane runs now, and the registry it names is the one taken.
      assert.deepEqual(await registryHosts(), own);
      assert.equal((await registryClient(false)).gateUrl, own.gateUrl);
      assert.equal((await readSeams().registry()).indexHost, own.indexUrl);
      assert.equal(starts, 1);
    } finally {
      whenLoopbackDown(undefined);
      plane.close();
    }
  });
});

test("the registry sign-in is kept under its owner's mode and read back by its gate", () => {
  const file = join(mkdtempSync(join(tmpdir(), 'registry-auth-')), 'registry-auth.json');
  const auth = { token: 'registry-token', publisher: { publisherId: 'p-1', login: 'acme' } };
  saveRegistryAuth('https://registry.example.com', auth, file);
  assert.deepEqual(loadRegistryAuth('https://registry.example.com', file), auth);
  if (hasUsers) assert.equal(statSync(file).mode & 0o777, 0o600);
  saveRegistryAuth('https://registry.example.com', undefined, file);
  assert.equal(loadRegistryAuth('https://registry.example.com', file), undefined);
});

test('the token sign-in asks the gate who the token is and saves it as the sign-in; a token of another shape is refused', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'registry-token-')), 'registry-auth.json');
  const seen: string[] = [];
  const fetchImpl = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    seen.push(`${init?.method ?? 'GET'} ${url} ${headers['authorization'] ?? ''}`);
    assert.equal(url, 'https://registry.example.com/v1/whoami');
    return Promise.resolve(
      new Response(JSON.stringify({ publisherId: 'p-ci', login: 'ci-bot' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as typeof fetch;
  const endpoints = {
    gateUrl: 'https://registry.example.com',
    indexUrl: 'https://packages.example.com',
  };
  const who = await registryTokenLogin(
    new RegistryClient(endpoints, 'cern_abc', fetchImpl),
    endpoints.gateUrl,
    'cern_abc',
    file,
  );
  assert.deepEqual(who, { publisherId: 'p-ci', login: 'ci-bot' });
  assert.deepEqual(seen, ['GET https://registry.example.com/v1/whoami Bearer cern_abc']);
  assert.deepEqual(loadRegistryAuth(endpoints.gateUrl, file), {
    token: 'cern_abc',
    publisher: { publisherId: 'p-ci', login: 'ci-bot' },
  });
  await assert.rejects(
    registryTokenLogin(
      new RegistryClient(endpoints, 'ghp_x', fetchImpl),
      endpoints.gateUrl,
      'ghp_x',
      file,
    ),
    /a registry token starts with cern_/,
  );
});

test('publish refuses a package without a verified stamp unless asked', () => {
  const unstamped = { name: 'acme/greeter', provenance: {} };
  const stamped = {
    name: 'acme/greeter',
    provenance: { verified: { at: '2026-10-15T00:00:00.000Z' } },
  };
  assert.match(
    unverifiedPublishWords(unstamped, false) ?? '',
    /acme\/greeter carries no verified stamp: deploy it first \(cernanto deploy acme\/greeter\), or publish it as it is with --unverified/,
  );
  assert.equal(unverifiedPublishWords(stamped, false), undefined);
  assert.equal(unverifiedPublishWords(unstamped, true), undefined);
});
