// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  heldNotebooks,
  notebookGet,
  notebookPut,
  notebookRm,
  notebookRows,
  putNotebookTarget,
} from './notebook.js';
import type { NotebookClient } from './notebook.js';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0xff]);

/** A plane that holds one notebook of its own, and takes saves and a removal. */
function plane(): {
  client: NotebookClient;
  saved: Parameters<NotebookClient['notebookWrite']>[0][];
  removed: { name: string; expected: string }[];
} {
  const saved: Parameters<NotebookClient['notebookWrite']>[0][] = [];
  const removed: { name: string; expected: string }[] = [];
  const client: NotebookClient = {
    notebooks: () =>
      Promise.resolve([
        {
          origin: 'release',
          name: 'counter',
          title: 'The counter',
          revision: 'a'.repeat(64),
          text: 'c'.repeat(64),
        },
        {
          origin: 'namespace',
          name: 'team/refunds',
          title: 'Refunds',
          revision: 'b'.repeat(64),
          text: 'd'.repeat(64),
          writtenAt: '2026-12-14T10:00:00.000Z',
        },
      ]),
    notebook: (origin, name) =>
      Promise.resolve({
        origin,
        name,
        title: 'Refunds',
        revision: 'b'.repeat(64),
        text: '# Refunds\n',
      }),
    notebookWrite: (body) => {
      saved.push(body);
      return Promise.resolve({ name: body.name, revision: 'c'.repeat(64) });
    },
    notebookRemove: (name, expected) => {
      removed.push({ name, expected });
      return Promise.resolve({ name, revision: expected });
    },
  };
  return { client, saved, removed };
}

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), 'cli-notebook-'));
  writeFileSync(join(root, 'cernanto.json'), '{}\n');
  return root;
}

test('the list reads as a reader reads it: the name, where it comes from, the title, the revision cut short, and when it was saved', () => {
  assert.deepEqual(
    notebookRows([
      {
        origin: 'release',
        name: 'counter',
        title: 'The counter',
        revision: 'a'.repeat(64),
        text: 'c'.repeat(64),
      },
      {
        origin: 'namespace',
        name: 'refunds',
        title: 'Refunds',
        revision: 'b'.repeat(64),
        text: 'd'.repeat(64),
        writtenAt: '2026-12-14T10:00:00.000Z',
      },
    ]),
    [
      ['counter', 'release', 'The counter', 'a'.repeat(12), '-'],
      ['refunds', 'namespace', 'Refunds', 'b'.repeat(12), '2026-12-14T10:00:00.000Z'],
    ],
  );
});

test('get brings only the Markdown into the workspace, and prints the revision it read', async () => {
  const root = workspace();
  try {
    const printed = await notebookGet(plane().client, 'team/refunds', 'namespace', root);
    assert.equal(printed, `wrote notebooks/team/refunds.md\nrevision ${'b'.repeat(64)}\n`);
    assert.equal(readFileSync(join(root, 'notebooks/team/refunds.md'), 'utf8'), '# Refunds\n');
    assert.throws(() => readFileSync(join(root, 'notebooks/team/refunds.files/invoice.pdf')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('get refuses a text that is no notebook’s name before it asks the plane', async () => {
  const root = workspace();
  try {
    await assert.rejects(notebookGet(plane().client, 'Not A Name', 'namespace', root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('put saves only Markdown and leaves adjacent files in place', async () => {
  const root = workspace();
  try {
    mkdirSync(join(root, 'notebooks/team/refunds.files/data'), { recursive: true });
    mkdirSync(join(root, 'notebooks/team/other.files'), { recursive: true });
    writeFileSync(join(root, 'notebooks/team/refunds.md'), '# Refunds\n');
    writeFileSync(join(root, 'notebooks/team/refunds.files/invoice.pdf'), PDF);
    writeFileSync(join(root, 'notebooks/team/refunds.files/data/case.json'), '{"id":1}');
    writeFileSync(join(root, 'notebooks/team/other.files/not-mine.txt'), 'x');
    const held = heldNotebooks('notebooks/team/refunds.md', root);
    assert.deepEqual(held, [{ name: 'team/refunds', text: '# Refunds\n' }]);
    const { client, saved } = plane();
    const printed = await notebookPut(client, held, undefined);
    assert.equal(printed, `saved team/refunds\nrevision ${'c'.repeat(64)}\n`);
    assert.equal(saved.length, 1);
    assert.equal(saved[0]?.expected, undefined);
    assert.deepEqual(saved, held);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('put with --over names the revision it writes over, and takes one notebook', async () => {
  const root = workspace();
  try {
    mkdirSync(join(root, 'notebooks'), { recursive: true });
    writeFileSync(join(root, 'notebooks/a.md'), '# A\n');
    writeFileSync(join(root, 'notebooks/b.md'), '# B\n');
    const { client, saved } = plane();
    await notebookPut(client, heldNotebooks('notebooks/a.md', root), 'b'.repeat(64));
    assert.equal(saved[0]?.expected, 'b'.repeat(64));
    // A folder is every notebook under it.
    const both = heldNotebooks('notebooks', root);
    assert.deepEqual(
      both.map((book) => book.name),
      ['a', 'b'],
    );
    await assert.rejects(notebookPut(client, both, 'b'.repeat(64)), /one notebook/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('put refuses a markdown file that lies outside the workspace’s notebooks folder, and a folder that holds none', () => {
  const root = workspace();
  try {
    writeFileSync(join(root, 'README.md'), '# Read me\n');
    mkdirSync(join(root, 'empty'), { recursive: true });
    assert.throws(() => heldNotebooks('README.md', root), /is not a workspace notebook/);
    assert.throws(() => heldNotebooks('empty', root), /No Markdown notebooks found/);
    assert.throws(() => heldNotebooks('nowhere.md', root), /no file or folder/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rm removes a notebook at the revision the plane held it at when it was read', async () => {
  const { client, removed } = plane();
  const printed = await notebookRm(client, 'team/refunds');
  assert.deepEqual(removed, [{ name: 'team/refunds', expected: 'b'.repeat(64) }]);
  assert.equal(printed, `removed team/refunds\nrevision ${'b'.repeat(64)}\n`);
});

test('URL put uses one platform download and preserves revision and links', async () => {
  const { client, saved } = plane();
  const url = 'https://example.org/Fast%20Start.md?version=4';
  const fetched: string[] = [];
  const text = '# Quick start\n\n[Next](two.md)\n';
  const remote = {
    ...client,
    importFile: (input: string, target: string) => {
      fetched.push(input);
      assert.equal(target, 'notebook');
      return Promise.resolve({ kind: 'notebook' as const, file: 'Fast Start.md', text });
    },
  };
  await putNotebookTarget(remote, url, 'base');
  assert.deepEqual(fetched, [url]);
  assert.deepEqual(saved, [{ name: 'fast-start', text, expected: 'base' }]);
  await assert.rejects(putNotebookTarget(remote, 'https://example.org/book.cern.md'), /notebook/);
  assert.equal(fetched.length, 1);
});
