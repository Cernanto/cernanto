// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  notebookCells,
  notebookNameTrouble,
  workspaceFileTrouble,
} from '@cernanto/package-format/browser';
import { validEmbed } from '../shared/notebook-embed.js';
import { forTicket } from './investigation.js';
import { demoSession } from './session.js';
import { sha256Hex } from '../shared/sha256.js';
import {
  asset,
  base64,
  bytes,
  checkName,
  decode,
  packageFile,
  packageById,
  digest,
  empty,
  install,
  iso,
  Refusal,
  spaceOf,
  unsupported,
  textOf,
} from './model.js';
import type { Books, Catalog, Fields, Space, Workspace } from './model.js';
import type { Store } from './store.js';
import { gitEvents } from './events.js';
import { begin, startClock } from './engine.js';
import { land, stopAgent } from './deploy.js';
import { notebookDocument } from './notebook.js';

const books = new Map<string, Promise<Books>>();
async function originals(s: Space, ns: string): Promise<Books> {
  const branch = s.branch ?? (ns === 'default' ? 'default' : undefined);
  if (!branch) return { docs: [], files: [] };
  if (!books.has(branch))
    books.set(
      branch,
      asset('books-' + branch + '.json').then(async (r) => {
        const result = (await r.json()) as Books;
        const ticket = branch === 'default' && demoSession().selection.ticket;
        if (ticket) result.docs = result.docs.map((book) => forTicket(book, ticket));
        return result;
      }),
    );
  return books.get(branch) as Promise<Books>;
}
function edited(s: Space) {
  return Object.values(s.docs).filter((v) => v !== null);
}
export async function documents(
  store: Store,
  op: string,
  ns: string,
  q: URLSearchParams,
  body: Fields,
): Promise<unknown> {
  const s = spaceOf(store.snapshot, ns);
  const { docs, files } = await originals(s, ns);
  if (op.startsWith('notebook')) {
    const name = textOf(body['name'] ?? q.get('name'));
    const original = docs.find((b) => b.name === name);
    const current = Object.hasOwn(s.docs, name) ? s.docs[name] : s.branch ? original : undefined;
    if (op === 'notebooks') {
      // The API lists release documents before namespace copies. The UI
      // resolves shadowing and moves the index to the top of the sidebar.
      const visible = docs.filter((b) => !s.branch || !Object.hasOwn(s.docs, b.name));
      return [...visible, ...edited(s)]
        .sort((a, b) =>
          a.origin === b.origin
            ? a.name < b.name
              ? -1
              : a.name > b.name
                ? 1
                : 0
            : a.origin === 'release'
              ? -1
              : 1,
        )
        .map((book) => ({ ...book, text: digest(book.text) }));
    }
    if (op === 'notebook') {
      const item = q.get('origin') === 'release' && !s.branch ? original : current;
      if (!item) throw new Refusal('No notebook named ' + name, 404);
      return item;
    }
    const trouble = notebookNameTrouble(name);
    if (trouble || Object.hasOwn(Object.prototype, name))
      throw new Refusal(trouble ?? 'Invalid notebook name');
    return store.update((w) => {
      const live = spaceOf(w, ns);
      const saved = Object.hasOwn(live.docs, name)
        ? live.docs[name]
        : live.branch
          ? original
          : undefined;
      if (body['expected'] !== saved?.revision)
        throw new Refusal('This notebook changed in another tab. Reload it before saving.', 409);
      if (op === 'notebookRemove') {
        live.docs[name] = null;
        return { name, removed: true };
      }
      if (typeof body['text'] !== 'string') throw new Refusal('Missing notebook text');
      const document = notebookDocument('namespace', name, body['text'], digest);
      live.docs[name] = { ...document, writtenAt: iso() };
      return { name, revision: document.revision };
    });
  }
  const path = textOf(body['path'] ?? q.get('path'));
  const base = files.find((f) => f.path === path);
  const meta = (p: string, b: string) => {
    const raw = bytes(b);
    return { path: p, size: raw.byteLength, sha256: sha256Hex(raw), origin: 'namespace' };
  };
  if (op === 'workspaceFiles')
    return [
      ...files.filter((f) => !Object.hasOwn(s.files, f.path)),
      ...Object.entries(s.files).flatMap(([p, b]) => (b === null ? [] : [meta(p, b)])),
    ];
  const trouble = workspaceFileTrouble(path);
  if (trouble) throw new Refusal(trouble);
  if (op === 'workspaceFile') {
    const b = s.files[path];
    if (typeof b === 'string') return new Response(bytes(b));
    if (!base || b === null) throw new Refusal('Missing workspace file ' + path, 404);
    return asset('files/' + base.sha256 + '.bin');
  }
  return store.update((w) => {
    const live = spaceOf(w, ns);
    const b = live.files[path];
    const before =
      typeof b === 'string' ? meta(path, b).sha256 : b === null ? undefined : base?.sha256;
    if (op === 'workspaceFileWrite' && typeof body['bytes'] === 'string') {
      const value = meta(path, body['bytes']);
      if (before !== value.sha256 && body['expected'] !== before)
        throw new Refusal('That file has changed.', 409);
      if (value.size > 64 * 1024 * 1024) throw new Refusal('File exceeds 64 MiB', 413);
      live.files[path] = body['bytes'];
      return value;
    }
    if (op === 'workspaceFileRemove' && before && body['expected'] === before) {
      live.files[path] = null;
      return { removed: true };
    }
    throw new Refusal('File changed or missing.', 409);
  });
}

const repo = 'https://github.com/Cernanto/cernanto';
const date = '2026-12-29T00:00:00.000Z';
const revision = (branch: string) => digest(import.meta.env.BASE_URL + branch).slice(0, 40);
function changes(s: Space, cat: Catalog) {
  const before = new Set(cat.branches[s.branch ?? ''] ?? []);
  const ids = new Set([...before, ...Object.keys(s.agents)]);
  return [...ids].sort().flatMap((agentId) => {
    const current = s.agents[agentId];
    if (current?.digest === cat.packages[agentId]?.digest && before.has(agentId)) return [];
    return [{ agentId, change: !current ? 'removed' : before.has(agentId) ? 'changed' : 'new' }];
  });
}
function patch(path: string, before: string, after: string) {
  if (before === after) return '';
  const lines = (s: string) => (s ? s.replace(/\n$/, '').split('\n') : []);
  const a = lines(before),
    b = lines(after);
  let prefix = 0,
    tail = 0;
  while (prefix < a.length && a[prefix] === b[prefix]) prefix++;
  while (tail < Math.min(a.length, b.length) - prefix && a.at(-1 - tail) === b.at(-1 - tail))
    tail++;
  const start = Math.max(0, prefix - 3),
    end = Math.max(0, tail - 3);
  const range = (n: number) => String(n ? start + 1 : 0) + ',' + String(n - start - end);
  return (
    [
      '--- a/' + path,
      '+++ b/' + path,
      '@@ -' + range(a.length) + ' +' + range(b.length) + ' @@',
      ...a.slice(start, prefix).map((x) => ' ' + x),
      ...a.slice(prefix, a.length - tail).map((x) => '-' + x),
      ...b.slice(prefix, b.length - tail).map((x) => '+' + x),
      ...b.slice(b.length - tail, b.length - end).map((x) => ' ' + x),
    ].join('\n') + '\n'
  );
}
async function differences(w: Workspace, cat: Catalog, ns: string, q: URLSearchParams) {
  const s = spaceOf(w, ns);
  const pack = await originals(s, ns);
  const committed = q.get('commit');
  if (committed && !revision(s.branch ?? '').startsWith(committed))
    throw new Refusal('Unknown snapshot.');
  const files = committed
    ? (cat.branches[s.branch ?? ''] ?? []).map((agentId) => ({ agentId, change: 'new' }))
    : changes(s, cat);
  const diffs = await Promise.all(
    files
      .filter((f) => !q.has('agentId') || q.get('agentId') === f.agentId)
      .map(async ({ agentId, change }) => {
        const existing = async (id: string) =>
          decode(await packageFile(packageById(cat, id), 'agent.cern.md'));
        const d = s.agents[agentId];
        const before = change === 'new' ? '' : await existing(agentId);
        const after = committed
          ? await existing(agentId)
          : d
            ? (w.variants[d.digest]?.source ?? (await existing(d.origin)))
            : '';
        return { agentId, change, diff: patch(agentId + '.cern.md', before, after), files: [] };
      }),
  );
  const notebooks = committed
    ? []
    : Object.entries(s.docs)
        .filter(([name]) => !q.has('notebook') || q.get('notebook') === name)
        .map(([name, value]) => {
          const old = pack.docs.find((d) => d.name === name);
          return {
            name,
            change: !value ? 'removed' : old ? 'changed' : 'new',
            diff: patch('notebooks/' + name + '.md', old?.text ?? '', value?.text ?? ''),
            files: [],
          };
        });
  return q.has('toPull')
    ? { namespace: ns, diffs: [], notebooks: [] }
    : { namespace: ns, diffs, notebooks };
}
function standing(w: Workspace, namespace: string, cat: Catalog) {
  const s = spaceOf(w, namespace);
  if (!s.branch) return { namespace, connected: false };
  const notCommitted = changes(s, cat);
  const commit = revision(s.branch);
  return {
    namespace,
    connected: true,
    writes: !s.follow,
    place: 'github.com/Cernanto/cernanto',
    branch: s.branch,
    level: { commit, subject: 'Demo · ' + s.branch + ' snapshot', author: 'Cernanto', date },
    fetched: { commit, at: date },
    notCommitted,
    clean: !notCommitted.length && !Object.keys(s.docs).length,
    notebooks: {
      notCommitted: Object.keys(s.docs).map((name) => ({ name, change: 'changed' })),
      toPull: [],
      inBoth: [],
    },
    ready: true,
    toPull: [],
    inBoth: [],
    hidden: [],
    apart: [],
    notFit: [],
    starting: [],
  };
}
export function setup(w: Workspace, ns: string, branch: string, cat: Catalog, follow: boolean) {
  const ids = cat.branches[branch];
  if (!ids || !['solutions', 'examples'].includes(branch)) unsupported('this branch');
  const s = empty();
  s.branch = branch;
  s.follow = follow;
  w.spaces[ns] = s;
  if (branch === 'solutions')
    for (const [agent, value] of Object.entries(cat.defaults)) s.config[agent] = { default: value };
  for (const id of ids) install(w, cat, ns, id, id, false);
  if (branch === 'examples') startClock(w, cat, ns, 'examples/basics/clock');
}

// Only initialize sample state here. Subsequent operations, including
// calls and streams, run the same functions as in any other workspace.
export async function prepareWorkspace(store: Store, cat: Catalog) {
  const { setup, excerpt } = demoSession().selection;
  // Read prerequisites only from the bundled release. A draft or a URL
  // cannot supply instructions, arguments or extra calls to run on load.
  if (excerpt?.setup.length) {
    const { docs } = await originals(empty(), 'default');
    const book = docs.find((item) => item.name === excerpt.name);
    const cells = notebookCells(book?.text ?? '');
    if (!book || !validEmbed(excerpt, cells)) return;
    const ids = excerpt.setup.flatMap((i) => cells[i]?.command.split(' ').slice(2) ?? []);
    await store.update((w) => land(w, cat, 'default', ids));
  }
  switch (setup) {
    case 'invoice':
      return openInvoiceDesk(store, cat);
    case 'support':
      return openSupportDemo(store, cat);
    case 'helpdesk':
      return store.update((w) => {
        if (Object.hasOwn(w.spaces, 'helpdesk')) return;
        w.spaces['helpdesk'] = empty();
        const bot = 'examples/workflows/helpdesk/bot';
        land(w, cat, 'helpdesk', ['examples/sandbox/chat', 'examples/connections/slack', bot]);
        begin(w, cat, 'helpdesk', bot, 'follow', [{}]);
      });
    case 'counter':
      return store.update((w) => {
        const id = 'examples/basics/counter';
        if (!spaceOf(w, 'default').agents[id]) land(w, cat, 'default', [id]);
      });
  }
}

// Article links open at a later section. Prepare the same lesson and
// attachment as Welcome without importing the rest of the collection.
async function openSupportDemo(store: Store, cat: Catalog) {
  const ns = 'support-demo';
  if (Object.hasOwn(store.snapshot.spaces, ns)) return;
  const name = 'support-follow-up';
  const { docs, files } = await originals(empty(), 'default');
  const book = docs.find((d) => d.name === name);
  const teams = files.find((f) => f.path === 'notebooks/data/teams.json');
  if (!book || !teams)
    throw new Refusal('The support exercise is missing its notebook or team list.');
  const teamBytes = new Uint8Array(
    await (await asset('files/' + teams.sha256 + '.bin')).arrayBuffer(),
  );
  await store.update((w) => {
    if (Object.hasOwn(w.spaces, ns)) return;
    const s = empty();
    s.docs[name] = notebookDocument('namespace', name, book.text, digest);
    s.files[teams.path] = base64(teamBytes);
    w.spaces[ns] = s;
    land(w, cat, ns, ['examples/sandbox/chat', 'examples/workflows/' + name]);
  });
}
// Populate the homepage simulator once, including when a tab and the
// inline desk open together. Never replace an existing notebook or repeat
// an admission when the visitor reloads or changes namespaces.
async function openInvoiceDesk(store: Store, cat: Catalog) {
  const ns = 'invoice-demo';
  if (Object.hasOwn(store.snapshot.spaces, ns)) return;
  const { docs, files } = await originals(empty(), 'default');
  const invoice = docs.find((book) => book.name === 'invoice-approval');
  const tickets = docs.find((book) => book.name === 'people');
  if (!invoice || !tickets) throw new Refusal('The demo needs the invoice and ticket notebooks.');
  const desk = empty();
  for (const file of ['beans-mail.json', 'paper-mail.json', 'HK-77812.pdf', 'NP-2026-0417.pdf']) {
    const data = files.find((f) => f.path === 'notebooks/data/' + file);
    if (!data) throw new Refusal('Missing sample invoice file ' + file);
    const response = await asset('files/' + data.sha256 + '.bin');
    desk.files[data.path] = base64(new Uint8Array(await response.arrayBuffer()));
  }
  const lesson = [
    '# Follow the invoice through the desk',
    '',
    'The desk is waiting for a bill. Choose Run → Run all cells to send the sample PDF and Lior’s approval. Open the trace to see why the desk asked Lior about the extra €150. Find HK-77812 in the last reply. The company recorded the bill and still owes the supplier.',
    '',
    '```',
    '$ cernanto call examples/sandbox/inbox deliverMail --from notebooks/data/beans-mail.json --file mail.attachments.0=notebooks/data/HK-77812.pdf',
    '$ cernanto call examples/sandbox/chat transcript chat="@lior" minMessages:=1',
    '$ cernanto call examples/sandbox/chat send account=lior chat="@lior" text="Approved, the price rise was agreed in August."',
    '$ cernanto trace examples/workflows/invoice-approval',
    '$ cernanto call examples/sandbox/purchasing ledgerEntries invoiceNumber=HK-77812',
    '```',
    '',
    'To start again, choose Reset demo in the platform menu. This clears your changes in the invoice demo.',
  ].join('\n');
  desk.docs['index'] = notebookDocument('namespace', 'index', lesson, digest);
  desk.docs[invoice.name] = notebookDocument('namespace', invoice.name, invoice.text, digest);
  await openSupportDemo(store, cat);
  await store.update((w) => {
    if (Object.hasOwn(w.spaces, ns)) return;
    w.spaces[ns] = desk;
    const approval = 'examples/workflows/invoice-approval';
    land(w, cat, ns, ['examples/sandbox/inbox', 'examples/sandbox/chat', approval]);
    begin(w, cat, ns, approval, 'handleNextInvoice', []);
    const queue = empty();
    queue.docs[tickets.name] = notebookDocument('namespace', tickets.name, tickets.text, digest);
    w.spaces['tickets-demo'] = queue;
    land(w, cat, 'tickets-demo', ['examples/basics/usher', 'examples/basics/welcome']);
    begin(w, cat, 'tickets-demo', 'examples/basics/usher', 'greet', ['Sam']);
  });
}

export async function git(
  store: Store,
  cat: Catalog,
  op: string,
  ns: string,
  q: URLSearchParams,
  body: Fields,
  signal: AbortSignal,
): Promise<unknown> {
  const w = store.snapshot;
  if (op === 'gitStatus' && q.has('allNamespaces'))
    return { statuses: Object.keys(w.spaces).map((k) => standing(w, k, cat)) };
  const s = spaceOf(w, ns);
  if (op === 'gitStatus') return standing(w, ns, cat);
  if (op === 'gitRemote')
    return s.branch
      ? {
          namespace: ns,
          connected: true,
          connection: ns,
          address: repo,
          place: 'github.com/Cernanto/cernanto',
          writes: !s.follow,
          branch: s.branch,
          level: revision(s.branch),
          sync: { policy: 'manual', interval: 0, allowEmpty: false },
        }
      : { namespace: ns, connected: false };
  if (op === 'gitLsRemote' || op === 'gitBranches')
    return {
      namespace: ns,
      branch: s.branch ?? 'examples',
      place: repo,
      branches: ['examples', 'solutions'].map((name) => ({ name, commit: revision(name) })),
    };
  if (op === 'gitClone') {
    const branch = String(body['branch']);
    if (
      ns === 'cernanto' ||
      String(body['address'])
        .toLowerCase()
        .replace(/\.git$/, '') !== repo.toLowerCase() ||
      !['solutions', 'examples'].includes(branch)
    )
      unsupported('cloning that repository');
    const pack = await originals({ ...s, branch }, ns);
    const result = await store.update((state) => {
      const target = spaceOf(state, ns);
      if (
        target.branch ||
        Object.keys(target.agents).length ||
        Object.keys(target.docs).length ||
        Object.keys(target.files).length
      )
        throw new Refusal('Choose an empty namespace for this snapshot.');
      setup(state, ns, branch, cat, body['follow'] === true);
      return {
        namespace: ns,
        connection: ns,
        notebooks: pack.docs.map((b) => ({ name: b.name, does: 'write', done: true })),
        status: standing(state, ns, cat),
      };
    });
    return gitEvents(
      signal,
      result,
      'Demo · opened the packaged ' +
        branch +
        ' snapshot ' +
        revision(branch).slice(0, 10) +
        '. No live Git connection.',
    );
  }
  if (op === 'gitRemoteSet' || op === 'gitRemoteRemove' || op === 'gitRemoteLogin')
    unsupported('changing remote repositories or credentials');
  if (!s.branch) throw new Refusal('No repository is connected to ' + ns);
  if (s.follow && ['gitCommit', 'gitMerge', 'gitBranch', 'gitDeploy'].includes(op))
    throw new Refusal(
      ns +
        (op === 'gitDeploy'
          ? ' follows its repository, and what runs there was compiled elsewhere'
          : ' follows its repository and commits nothing'),
    );
  if (op === 'gitFetch') return standing(w, ns, cat);
  if (op === 'gitSwitch' || (op === 'gitPlan' && body['act'] === 'switch')) {
    const to = textOf(body['to']);
    if (!['examples', 'solutions'].includes(to))
      unsupported('switching to a branch outside the two sample snapshots');
    const before = cat.branches[s.branch] ?? [],
      after = cat.branches[to] ?? [];
    const removals = before.filter((id) => !after.includes(id));
    const lines = [
      ...removals.map((agentId) => ({ agentId, does: 'remove' })),
      ...after.filter((id) => !before.includes(id)).map((agentId) => ({ agentId, does: 'land' })),
    ];
    const commit = revision(to),
      from = revision(s.branch);
    const plan = digest(JSON.stringify([from, commit, ns, lines]));
    const prev = await originals(s, ns),
      next = await originals({ ...s, branch: to }, ns);
    const notebooks = [
      ...prev.docs
        .filter((doc) => !next.docs.some((n) => n.name === doc.name))
        .map((doc) => ({ name: doc.name, does: 'remove' })),
      ...next.docs.map((doc) => ({ name: doc.name, does: 'write' })),
    ];
    if (op === 'gitPlan')
      return { namespace: ns, connection: ns, plan, commit, from, lines, notebooks };
    const allowed = body['removals'];
    if (
      body['plan'] !== plan ||
      removals.some((id) => !Array.isArray(allowed) || !allowed.includes(id))
    )
      throw new Refusal('Review the current switch plan and its removals first.', 409);
    const status = await store.update((state) => {
      const current = spaceOf(state, ns);
      if (
        current.branch !== s.branch ||
        !standing(state, ns, cat).clean ||
        Object.keys(current.files).length
      )
        throw new Refusal(
          'The snapshot has local changes. Keep them in a practice copy before switching.',
          409,
        );
      if (to !== current.branch) {
        for (const id of Object.keys(current.agents)) stopAgent(state, ns, id);
        setup(state, ns, to, cat, current.follow === true);
      }
      return standing(state, ns, cat);
    });
    return gitEvents(
      signal,
      { namespace: ns, commit, lines, notebooks, status },
      'Demo · opened the packaged ' + to + ' snapshot.',
    );
  }
  if (op === 'gitLog')
    return {
      namespace: ns,
      commits: [{ ...standing(w, ns, cat).level, parents: [], agents: [], notebooks: [] }],
      from: [],
    };
  if (op === 'gitDiff') return differences(w, cat, ns, q);
  if (op === 'gitPlan')
    return { namespace: ns, connection: ns, plan: revision(s.branch), lines: [], notebooks: [] };
  if (['gitRestore', 'gitNotebookRestore', 'gitSync', 'gitPull'].includes(op)) {
    if (body['plan'] && body['plan'] !== revision(s.branch))
      throw new Refusal('The plan has changed.', 409);
    const status = await store.update((state) => {
      const current = spaceOf(state, ns);
      if (op === 'gitNotebookRestore') Reflect.deleteProperty(current.docs, textOf(body['name']));
      if (op === 'gitRestore') {
        if (body['way'] !== 'discard')
          throw new Refusal(ns + ' follows its repository and commits nothing');
        const id = checkName(String(body['agentId']));
        stopAgent(state, ns, id);
        if (cat.branches[current.branch ?? '']?.includes(id)) {
          install(state, cat, ns, id, id, false);
          startClock(state, cat, ns, id);
        } else Reflect.deleteProperty(current.agents, id);
      }
      return standing(state, ns, cat);
    });
    if (op === 'gitNotebookRestore') return { namespace: ns, name: body['name'], status };
    const result =
      op === 'gitRestore'
        ? { namespace: ns, agentId: body['agentId'], way: body['way'], status }
        : { namespace: ns, lines: [], notebooks: [], status };
    return gitEvents(signal, result, 'Demo · local snapshot.');
  }
  unsupported('writing to a remote repository');
}
