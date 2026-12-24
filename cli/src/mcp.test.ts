// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { cardLines } from './card-view.js';
import { overrideContext, saveContext } from './context.js';
import { currentPlane } from './gateway-client.js';
import { asHome } from './home.fixture.js';
import { mcpText } from './mcp.js';
import { commandNamespace, nameNamespace } from './namespace.js';

const plane = 'http://127.0.0.1:7434';

test('each local terminal client gets a single command, including on a non-default plane port', () => {
  const url = 'http://localhost:8092/mcp/staging/ops/greeter';
  for (const [client, start] of [
    ['claude-code', 'claude mcp add --transport http staging_ops_greeter'],
    ['codex', 'codex mcp add staging_ops_greeter --url'],
    ['agy', 'agy mcp add --type http staging_ops_greeter'],
  ] as const) {
    assert.equal(
      mcpText('http://localhost:8092/', 'staging', 'ops/greeter', client),
      `${start} ${url}\n`,
    );
  }
});

test('namespace setup keeps the final slash and platform agents take their own namespace once', () => {
  assert.equal(
    mcpText(plane, 'staging', undefined, 'codex'),
    `codex mcp add cernanto-staging --url ${plane}/mcp/staging/\n`,
  );
  assert.equal(
    mcpText(plane, 'staging', 'cernanto/api', 'codex'),
    `codex mcp add cernanto_api --url ${plane}/mcp/cernanto/api\n`,
  );
  for (const id of ['', 'ops/', '../ops', 'ops/greeter;pwd', 'a b']) {
    assert.throws(() => mcpText(plane, 'default', id), /agent id/);
  }
});

test('the card and the guide carry the context and namespace through a paste without printing the token', async () => {
  await asHome(mkdtempSync(join(tmpdir(), 'cern-mcp-')), () => {
    try {
      saveContext('team', { server: 'https://plane.example.org', token: 'never-print-this' });
      overrideContext('team');
      nameNamespace('qa');
      const card = cardLines({
        agentId: 'ops/mail',
        contract: '',
        addresses: { mcp: 'url', api: 'url' },
      });
      assert.ok(card.includes('setup  cernanto --context team mcp -n qa ops/mail'));
      const text = mcpText(currentPlane().baseUrl, commandNamespace(), 'ops/mail');
      assert.match(text, /https:\/\/plane\.example\.org\/mcp\/qa\/ops\/mail/);
      assert.match(text, /cernanto --context team mcp -n qa ops\/mail --client chatgpt/);
      assert.match(text, /full access/);
      assert.doesNotMatch(text, /never-print-this/);
    } finally {
      nameNamespace(undefined);
      overrideContext(undefined);
    }
  });
});

test('the overview points to the client instructions and remote HTTP offers no credential command', () => {
  const local = mcpText(plane, 'default', 'sales');
  for (const command of ['claude mcp add', 'codex mcp add', 'agy mcp add', '--client chatgpt']) {
    assert.ok(local.includes(command));
  }
  assert.match(mcpText(plane, 'default', 'sales', 'chatgpt'), /Streamable HTTP.*URL/);
  assert.throws(() => mcpText('http://plane.example.org', 'default', 'sales', 'codex'), /HTTPS/);
});
