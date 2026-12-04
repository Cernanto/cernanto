// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  mcpSearchAddress,
  npmSearchAddress,
  OPENAPI_DIRECTORY,
  OPENAPI_DIRECTORY_LIST,
} from '@cernanto/package-format';
import type { PackagesSummary } from '@cernanto/package-format';

import { askedOf, renderFound, search, unreadWords, usableAgents } from './search.js';
import type { SearchReads } from './search.js';

// `cernanto search` over five lists that answer in process: the plane's
// agents, the registry's summary and, by their addresses, the MCP
// Registry, the directory of OpenAPI documents and npm. The proofs hold
// what the words after the verb ask, which lists a search reads, the
// order and the number of what it prints, and what it says of a list
// that did not answer.

const FOLDER = `${OPENAPI_DIRECTORY}refs/heads/main/apis/openapi/`;

/** The agents the plane runs. */
const AGENTS = [
  { id: 'billing/refunds', description: 'Refund a charge on the Stripe account.' },
  { id: 'shop/counter', description: 'Hand out queue numbers from one count.' },
  { id: 'shop/silent' },
];

const SUMMARY: PackagesSummary = {
  indexFormat: 1,
  generatedAt: '2026-11-29T00:00:00.000Z',
  packages: ['stripe', 'slack', 'hubspot'].map((name) => ({
    name: `connectors/${name}`,
    description: `${name}, reached with an account.`,
    keywords: [],
    latest: '0.9.2',
    downloads: 0,
    stars: 0,
    publishedAt: '2026-11-27T00:00:00.000Z',
  })),
};

const server = (name: string, url: string): unknown => ({
  server: {
    name,
    description: `${name} over the wire`,
    remotes: [{ type: 'streamable-http', url }],
  },
  _meta: { 'io.modelcontextprotocol.registry/official': { status: 'active' } },
});

/** What the MCP Registry answers to each search of `stripe`. */
const MCP: Record<string, unknown> = {
  [mcpSearchAddress('.stripe/')]: { servers: [server('com.stripe/mcp', 'https://mcp.stripe.com')] },
  [mcpSearchAddress('/stripe')]: {
    servers: [server('com.insightfulpipe/stripe', 'https://stripe.insightfulmcp.com/')],
  },
  [mcpSearchAddress('stripe')]: {
    servers: [
      server('com.stripe/mcp', 'https://mcp.stripe.com'),
      {
        server: {
          name: 'io.github.a/stripe-local',
          description: 'Stripe, on this machine',
          packages: [
            {
              registryType: 'npm',
              identifier: 'stripe-local-mcp',
              version: '1.0.1',
              transport: { type: 'stdio' },
              environmentVariables: [{ name: 'STRIPE_SECRET_KEY', isRequired: true }],
            },
          ],
        },
      },
    ],
  },
};

const DIRECTORY = {
  include: [
    {
      name: 'soundstripe.com:main@1.0.0 - Soundstripe API',
      url: `${FOLDER}soundstripe.com/main/1.0.0/apis.json`,
    },
    {
      name: 'stripe.com:main@2025-03-31.basil - Stripe API',
      url: `${FOLDER}stripe.com/main/2025-03-31.basil/apis.json`,
    },
  ],
};

const NPM = {
  objects: [
    { package: { name: 'stripe', version: '17.4.0', description: 'Stripe API wrapper' } },
    { package: { name: '@stripe/stripe-js', version: '5.2.0', description: 'Stripe.js loader' } },
  ],
};

/** The reads of a search, answered in process; what was read is kept. */
function reads(
  silent: string[] = [],
  agents: { id: string; description?: string }[] = AGENTS,
): { reads: SearchReads; read: string[] } {
  const read: string[] = [];
  return {
    read,
    reads: {
      agents: () => {
        read.push('agents');
        if (silent.includes('agents')) {
          return Promise.reject(new Error('the local plane is not running'));
        }
        return Promise.resolve(agents);
      },
      summary: () => {
        read.push('registry');
        if (silent.includes('registry')) return Promise.reject(new Error('no answer'));
        return Promise.resolve(SUMMARY);
      },
      read: (address) => {
        read.push(address);
        const host = new URL(address).host;
        if (silent.includes(host)) return Promise.reject(new Error(`${host} answered 503`));
        if (address in MCP) return Promise.resolve(MCP[address]);
        if (address === OPENAPI_DIRECTORY_LIST) return Promise.resolve(DIRECTORY);
        if (address.startsWith(npmSearchAddress('stripe', 0).split('&size=')[0] ?? '')) {
          return Promise.resolve(NPM);
        }
        return Promise.resolve({});
      },
    },
  };
}

test('a first word that names a list, with a text after it, searches that list alone', () => {
  assert.deepEqual(askedOf(['mcp', 'jira']), { list: 'mcp', text: 'jira' });
  assert.deepEqual(askedOf(['registry', 'slack']), { list: 'registry', text: 'slack' });
  assert.deepEqual(askedOf(['openapi', 'google', 'calendar']), {
    list: 'openapi',
    text: 'google calendar',
  });
  assert.deepEqual(askedOf(['npm', 'dayjs']), { list: 'npm', text: 'dayjs' });
  assert.deepEqual(askedOf(['agents', 'refund']), { list: 'agents', text: 'refund' });
});

test('any other words are the text, so a lone word is always a text', () => {
  assert.deepEqual(askedOf(['stripe']), { text: 'stripe' });
  assert.deepEqual(askedOf(['npm']), { text: 'npm' });
  assert.deepEqual(askedOf(['google', 'calendar']), { text: 'google calendar' });
  assert.deepEqual(askedOf(['mcp', 'npm']), { list: 'mcp', text: 'npm' });
  assert.deepEqual(askedOf(['agents']), { text: 'agents' });
});

test('a search of every list answers each in the order to reach for, the entry to write first', async () => {
  const { reads: lists } = reads();
  const answer = await search(lists, askedOf(['stripe']));
  assert.deepEqual(answer.unread, []);
  assert.deepEqual(
    answer.found.map((one) => [one.list, one.uses]),
    [
      ['agents', 'billing/refunds'],
      ['registry', 'connectors/stripe'],
      ['mcp', 'mcp:https://mcp.stripe.com'],
      ['mcp', 'mcp:https://stripe.insightfulmcp.com/'],
      ['mcp', 'mcp:STRIPE_SECRET_KEY= npx -y stripe-local-mcp@1.0.1'],
      ['openapi', `openapi:${FOLDER}stripe.com/main/2025-03-31.basil/openapi.json`],
      ['openapi', `openapi:${FOLDER}soundstripe.com/main/1.0.0/openapi.json`],
      ['npm', 'npm:stripe@^17'],
      ['npm', 'npm:@stripe/stripe-js@^5'],
    ],
  );
  // An agent the plane runs is found by what its package says it does.
  assert.deepEqual(answer.found[0], {
    list: 'agents',
    uses: 'billing/refunds',
    name: 'billing/refunds',
    description: 'Refund a charge on the Stripe account.',
  });
  assert.deepEqual(answer.found[1], {
    list: 'registry',
    uses: 'connectors/stripe',
    name: 'connectors/stripe',
    description: 'stripe, reached with an account.',
    version: '0.9.2',
  });
  assert.equal(
    renderFound(answer.found.slice(0, 3), askedOf(['stripe']), {}),
    [
      'USES                        DESCRIPTION',
      'billing/refunds             Refund a charge on the Stripe account.',
      'connectors/stripe           stripe, reached with an account.',
      'mcp:https://mcp.stripe.com  com.stripe/mcp over the wire',
      '',
    ].join('\n'),
  );
});

test("the plane's agents are searched by id and by description, the id's hits first", async () => {
  const found = await search(reads().reads, askedOf(['agents', 'counter queue']));
  assert.deepEqual(
    found.found.map((one) => [one.uses, one.description]),
    [['shop/counter', 'Hand out queue numbers from one count.']],
  );
  // An agent with no description is found by its id, and prints its id alone.
  const silent = await search(reads().reads, askedOf(['agents', 'silent']));
  assert.equal(
    renderFound(silent.found, askedOf(['agents', 'silent']), { noHeaders: true }),
    'shop/silent\n',
  );
  const none = await search(reads().reads, askedOf(['agents', 'nothing-like-it']));
  assert.equal(
    renderFound(none.found, askedOf(['agents', 'nothing-like-it']), {}),
    'nothing found for "nothing-like-it" in the plane\'s agents\n',
  );
});

test("one of the platform's own agents is found by its id alone, and prints what it does", async () => {
  const plane = [
    { id: 'cernanto/compile/plan', description: 'Decide what a compile settles before a model.' },
    { id: 'cernanto/llm', description: "The plane's language-model agent." },
    { id: 'shop/pricing', description: 'Ask a model for the price of an order.' },
  ];
  // A word of their descriptions finds the reader's own agent and none of the platform's.
  const byWord = await search(reads([], plane).reads, askedOf(['agents', 'model']));
  assert.deepEqual(
    byWord.found.map((one) => one.uses),
    ['shop/pricing'],
  );
  // Its id finds it, with its description on the line.
  const byId = await search(reads([], plane).reads, askedOf(['agents', 'llm']));
  assert.deepEqual(
    byId.found.map((one) => [one.uses, one.description]),
    [['cernanto/llm', "The plane's language-model agent."]],
  );
});

test('a package the plane runs is told once by a search of every list, and by its own list still', async () => {
  const running = [
    { id: 'connectors/stripe', description: 'A Stripe sandbox, reached with a restricted key.' },
  ];
  const every = await search(reads([], running).reads, askedOf(['stripe']));
  assert.deepEqual(
    every.found.filter((one) => one.uses === 'connectors/stripe').map((one) => one.list),
    ['agents'],
  );
  const registry = await search(reads([], running).reads, askedOf(['registry', 'stripe']));
  assert.deepEqual(
    registry.found.map((one) => [one.list, one.uses]),
    [['registry', 'connectors/stripe']],
  );
  // The registry's list is not cut short by what it leaves out: the next ones are listed.
  const many = await search(reads([], running).reads, askedOf(['reached account']));
  assert.deepEqual(
    many.found.filter((one) => one.list === 'registry').map((one) => one.uses),
    ['connectors/slack', 'connectors/hubspot'],
  );
});

test('the agents a source can use are every entry but a pair of a compile and a worker', () => {
  const entry = (
    agentId: string,
    more: object = {},
  ): Parameters<typeof usableAgents>[0][number] => ({
    namespace: 'default',
    agentId,
    digest: `sha256:${'a'.repeat(64)}`,
    functions: [],
    uses: [],
    ...more,
  });
  assert.deepEqual(
    usableAgents([
      entry('shop/usher', { type: 'task', description: 'Greet the visitor.' }),
      entry('shop/clock', { type: 'worker', description: 'Announce the time.' }),
      entry('shop/formal', { type: 'module' }),
      entry('shop/counter', { description: 'Hand out queue numbers.' }),
      entry('shop/usher-under-test-b1-r1', { form: 'test', description: 'Greet the visitor.' }),
      entry('shop/usher-tester-b1-r1', { form: 'tester', type: 'task' }),
      entry('shop/formal-standalone', { form: 'standalone' }),
    ]),
    [
      { id: 'shop/counter', description: 'Hand out queue numbers.' },
      { id: 'shop/formal' },
      { id: 'shop/formal-standalone' },
      { id: 'shop/usher', description: 'Greet the visitor.' },
    ],
  );
});

test('a search of one list reads that list and no other', async () => {
  const mcp = reads();
  const found = await search(mcp.reads, askedOf(['mcp', 'stripe']));
  assert.deepEqual(
    found.found.map((one) => one.list),
    ['mcp', 'mcp', 'mcp'],
  );
  assert.deepEqual(mcp.read, [
    mcpSearchAddress('.stripe/'),
    mcpSearchAddress('/stripe'),
    mcpSearchAddress('stripe'),
  ]);

  const registry = reads();
  await search(registry.reads, askedOf(['registry', 'stripe']));
  assert.deepEqual(registry.read, ['registry']);

  const npm = reads();
  const packages = await search(npm.reads, askedOf(['npm', 'stripe']));
  assert.deepEqual(npm.read, [npmSearchAddress('stripe', 20)]);
  assert.deepEqual(
    packages.found.map((one) => [one.uses, one.version]),
    [
      ['npm:stripe@^17', '17.4.0'],
      ['npm:@stripe/stripe-js@^5', '5.2.0'],
    ],
  );
});

test('a search of every list prints a few of each, a search of one list more of it', async () => {
  const many: SearchReads = {
    agents: () => Promise.resolve([]),
    summary: () => Promise.resolve(SUMMARY),
    read: (address) =>
      Promise.resolve(
        address === OPENAPI_DIRECTORY_LIST
          ? {
              include: Array.from({ length: 30 }, (_, at) => ({
                name: `stripe.com:api-${String(at).padStart(2, '0')}@1.0 - Stripe part`,
                url: `${FOLDER}stripe.com/api-${String(at).padStart(2, '0')}/1.0/apis.json`,
              })),
            }
          : {},
      ),
  };
  const every = await search(many, askedOf(['stripe']));
  assert.equal(every.found.filter((one) => one.list === 'openapi').length, 5);
  const one = await search(many, askedOf(['openapi', 'stripe']));
  assert.equal(one.found.length, 20);
});

test('several words are searched in the MCP Registry as one name', async () => {
  const lists = reads();
  await search(lists.reads, askedOf(['mcp', 'google', 'calendar']));
  assert.deepEqual(lists.read, [
    mcpSearchAddress('.google-calendar/'),
    mcpSearchAddress('/google-calendar'),
    mcpSearchAddress('google-calendar'),
  ]);
});

test('a list that does not answer is named, and the others still answer', async () => {
  const lists = reads(['registry.modelcontextprotocol.io']);
  const answer = await search(lists.reads, askedOf(['stripe']));
  assert.deepEqual(
    [...new Set(answer.found.map((one) => one.list))],
    ['agents', 'registry', 'openapi', 'npm'],
  );
  assert.equal(
    unreadWords(answer),
    'could not read the MCP Registry: registry.modelcontextprotocol.io answered 503\n',
  );
  // A plane that does not answer is one more list not read: the public
  // lists answer, and the registry's leaves nothing out.
  const parked = await search(reads(['agents']).reads, askedOf(['stripe']));
  assert.deepEqual(
    [...new Set(parked.found.map((one) => one.list))],
    ['registry', 'mcp', 'openapi', 'npm'],
  );
  assert.equal(
    unreadWords(parked),
    "could not read the plane's agents: the local plane is not running\n",
  );
  const none = await search(reads(['registry']).reads, askedOf(['registry', 'stripe']));
  assert.deepEqual(none.found, []);
  assert.equal(unreadWords(none), 'could not read the registry: no answer\n');
});

test('an entry is printed whole: a long one runs past the column and moves no other line', async () => {
  const answer = await search(reads().reads, askedOf(['stripe']));
  const lines = renderFound(answer.found, askedOf(['stripe']), {}).split('\n');
  const document = `openapi:${FOLDER}stripe.com/main/2025-03-31.basil/openapi.json`;
  assert.equal(lines[0], `${'USES'.padEnd(48)}  DESCRIPTION`);
  assert.equal(lines[1], `${'billing/refunds'.padEnd(48)}  Refund a charge on the Stripe account.`);
  assert.equal(lines[2], `${'connectors/stripe'.padEnd(48)}  stripe, reached with an account.`);
  assert.ok(lines.includes(`${document}  Stripe API`), 'the address of a document is whole');
  assert.equal(lines.at(-2), `${'npm:@stripe/stripe-js@^5'.padEnd(48)}  Stripe.js loader`);
  const bare = renderFound(answer.found, askedOf(['stripe']), { noHeaders: true }).split('\n');
  assert.equal(bare[0], lines[1]);
});

test('nothing found says so in words, and is an empty list as json', async () => {
  const answer = await search(reads().reads, askedOf(['openapi', 'nothing-like-it']));
  assert.equal(
    renderFound(answer.found, askedOf(['openapi', 'nothing-like-it']), {}),
    'nothing found for "nothing-like-it" in Jentic\'s directory of OpenAPI documents\n',
  );
  assert.equal(renderFound([], askedOf(['zzz']), {}), 'nothing found for "zzz"\n');
  assert.equal(renderFound([], askedOf(['zzz']), { output: 'json' }), '[]\n');
});

test('json carries everything found, as it was found', async () => {
  const answer = await search(reads().reads, askedOf(['npm', 'stripe']));
  assert.deepEqual(
    JSON.parse(renderFound(answer.found, askedOf(['npm', 'stripe']), { output: 'json' })),
    [
      {
        list: 'npm',
        uses: 'npm:stripe@^17',
        name: 'stripe',
        description: 'Stripe API wrapper',
        version: '17.4.0',
      },
      {
        list: 'npm',
        uses: 'npm:@stripe/stripe-js@^5',
        name: '@stripe/stripe-js',
        description: 'Stripe.js loader',
        version: '5.2.0',
      },
    ],
  );
});
