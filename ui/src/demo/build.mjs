// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
// Build in private staging, never in the installed UI's bundle.
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  existsSync,
  copyFileSync,
} from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import yaml from 'yaml';
import ts from 'typescript';
import { build } from 'vite';
import { commandOfLine, notebookCells } from '@cernanto/package-format/browser';
import { laidDiffers } from '../../../scripts/lay-notebooks.mjs';
import { readTar } from '../../../format/src/tar-reader.ts';
import { layRepository as examples } from '../../../scripts/examples-repository.mjs';
import { layRepository as solutions } from '../../../scripts/solutions-repository.mjs';
import { notebookDocument } from './notebook.ts';
import { lateFeePackage } from './late-fee.mjs';

const ui = resolve(import.meta.dirname, '../..');
const root = dirname(ui);
const read = (f) => readFileSync(f, 'utf8');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

const api = join(root, 'cernanto/api/openapi.yaml');
const all = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort();
const relativeTo = (dir, f) => relative(dir, f).replaceAll('\\', '/');
const sum = createHash('sha256');
const tmp = mkdtempSync(join(tmpdir(), 'cernanto-cases-'));
const stage = join(tmp, 'assets');
mkdirSync(stage);
function put(name, content) {
  const path = join(stage, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  sum.update(name).update(hash(content));
}
const json = (name, obj) => put(name, JSON.stringify(obj));
const catalog = { lessons: {}, packages: {}, branches: {}, templates: {}, routes: [], samples: {} };

// Store one response per reviewed image. Only the entry-to-file lookup is
// needed at startup. No live registry or platform is involved in a build.
function packIcons() {
  const dir = join(ui, 'demo-icons');
  const icons = {};
  const kinds = {
    png: ['image/png', '89504e470d0a1a0a'],
    jpg: ['image/jpeg', 'ffd8ff'],
    ico: ['image/x-icon', '00000100'],
  };
  for (const [file, entries] of Object.entries(JSON.parse(read(join(dir, 'index.json'))))) {
    const match = /^[a-z0-9-]+\.(png|jpg|ico)$/.exec(file);
    if (!match) throw Error('Invalid demo icon filename: ' + file);
    const [kind, signature] = kinds[match[1]];
    const bytes = readFileSync(join(dir, file));
    if (bytes.length > 128 * 1024 || !bytes.toString('hex', 0, 8).startsWith(signature))
      throw Error('Invalid demo icon: ' + file);
    const path = 'icons/' + file.replace('.', '-') + '.json';
    json(path, { kind, data: bytes.toString('base64') });
    for (const entry of entries) {
      if (Object.hasOwn(icons, entry)) throw Error('Duplicate demo icon for ' + entry);
      icons[entry] = path;
    }
  }
  return icons;
}

const packs = new Map();
const branches = {};
function add(bytes, group) {
  const members = Object.fromEntries(
    readTar(bytes)
      .filter((e) => e.kind === 'file')
      .map((e) => [e.path, e.content]),
  );
  const m = JSON.parse(members['cernanto.json'].toString());
  const id = m.name;
  // The plane store addresses the full archive, including its manifest.
  const digest = 'sha256:' + hash(bytes);
  if (group === 'examples' || group === 'solutions') (catalog.branches[group] ??= []).push(id);
  const prev = catalog.packages[id];
  if (prev) {
    if (prev.digest !== digest) throw Error('Conflicting packages for ' + id);
    return;
  }
  for (const [key, entry] of Object.entries(m.record)) {
    if (!members[key] || hash(members[key]) !== entry.sha256)
      throw Error('Package differs: ' + id + '/' + key);
  }
  const sig = {};
  const contract = members['contract.d.ts']?.toString() ?? '';
  if (group !== 'platform')
    for (const decl of ts.createSourceFile('contract.d.ts', contract, ts.ScriptTarget.Latest)
      .statements) {
      if (ts.isFunctionDeclaration(decl) && decl.name)
        sig[decl.name.text] = decl.parameters.map((p) => p.name.text);
    }
  const pkg = {
    id,
    contract,
    digest,
    type: m.type,
    description: m.description,
    functions: m.functions,
    uses: Object.keys(m.uses),
    implements: (m.implements ?? []).filter((d) => !d.id.includes(':')),
    verified: m.provenance?.verified,
    contractHash: m.contractHash,
    sourceHash: m.sourceHash,
    loop: m.target.runtime === 'loop',
    version: m.version ?? '1.0.0',
    platform: group === 'platform',
    sig,
    size: bytes.length,
  };
  catalog.packages[id] = pkg;
  packs.set(id, { m, members });
  const key = 'packages/' + digest.slice(7);
  // Only published program artifacts. The UI agent itself contains another entire app.
  if (group === 'platform') {
    json(
      key + '.json',
      Object.fromEntries(
        Object.entries(members)
          .filter(([k]) =>
            /^(agent\.cern\.md|contract\.d\.ts|cernanto\.json|code\/|tests\/)/.test(k),
          )
          .map(([k, b]) => [k, b.toString('base64')]),
      ),
    );
  } else {
    put(key + '.bin', bytes);
  }
}
function books(dir, group) {
  const docs = [],
    files = [];
  for (const file of all(dir)) {
    const p = relativeTo(dir, file);
    if (p === 'README.md') continue;
    const bytes = readFileSync(file),
      sha256 = hash(bytes);
    if (p.endsWith('.md') && !p.includes('.files/') && !p.startsWith('data/')) {
      docs.push(
        notebookDocument(
          group === 'default' ? 'release' : 'namespace',
          p.slice(0, -3),
          bytes.toString(),
          hash,
        ),
      );
    } else {
      files.push({
        path: 'notebooks/' + p,
        sha256,
        size: bytes.length,
        origin: group === 'default' ? 'release' : 'namespace',
      });
      put('files/' + sha256 + '.bin', bytes);
      catalog.samples[sha256] = p;
    }
  }
  if (group === 'default') {
    docs.push(
      notebookDocument('release', 'late-fee', read(join(ui, 'src/demo/late-fee.md')), hash),
    );
  }
  json('books-' + group + '.json', { docs, files });
  return docs;
}
function program(id, source) {
  const out = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      removeComments: true,
      alwaysStrict: true,
    },
  }).outputText;
  for (const [, name] of out.matchAll(/require\("([^"]+)"\)/g)) {
    if (
      ![
        'zod',
        'csv-parse/sync',
        'pdf-parse',
        'node:util',
        'node:fs',
        'node:fs/promises',
        'node:crypto',
        'node:events',
        './assets.js',
        './os.js',
        './mcp/deepwiki.js',
        './openapi/raw.js',
      ].includes(name) &&
      !name.startsWith('./agents/')
    )
      throw Error(id + ' uses an unreviewed import: ' + name);
  }
  return (
    'export default function(require,exports,Date,crypto,Buffer,console,setTimeout,clearTimeout,AbortSignal,fetch,Math){\n' +
    out +
    '\n}'
  );
}
// Keep scope drift visible at build time. Each case points back to its
// immutable notebook and line instead of a second, hand-edited transcript.
function coverage(lessons, deployTargets) {
  const projects = {
    examples: [
      'invoice-intake',
      'sandbox',
      'support-follow-up',
      'team-notes',
      'clock',
      'invoice-approval',
    ],
    solutions: ['supplier-invoices', 'campaign-optimization'],
  };
  const sources = ['workspace', 'gateway']
    .map((name) => read(join(ui, 'src/demo', name + '.ts')))
    .join('\n');
  const apiIds = catalog.routes.map((r) => r[2]);
  for (const name of apiIds)
    if (!sources.includes("'" + name + "'")) throw Error('Unclassified demo API operation ' + name);
  const cases = [];
  function addBook(ns, book) {
    if (!book) throw Error('Missing ' + ns + ' notebook');
    const { text, name, revision } = book;
    for (const [index, line] of text.split('\n').entries()) {
      if (!/^\$ (?:cernanto |\s*#)/.test(line)) continue;
      const kind = /^\$\s+#/.test(line)
        ? 'join'
        : /^\$ cernanto call solutions\/[^/]+\/(reader|matching-loop|policy-loop) /.test(line)
          ? 'personal-model'
          : 'run';
      cases.push({
        id: ns + '/' + name + '#' + (index + 1),
        kind,
        revision,
        command: hash(line),
        namespace: ns,
      });
    }
  }
  for (const book of lessons) addBook('default', book);
  for (const [ns, names] of Object.entries(projects))
    for (const name of names)
      addBook(
        ns,
        branches[ns].find((b) => b.name === name),
      );
  const count = (group, kind) =>
    cases.filter((c) => (c.namespace === 'default') === group && c.kind === kind).length;
  const functions = catalog.core.flatMap((id) =>
    catalog.packages[id].functions.map((fn) => id + '.' + fn),
  );
  const totals = {
    operations: new Set(apiIds).size,
    lessons: lessons.length,
    commands: count(true, 'run'),
    joins: count(true, 'join'),
    deployTargets,
    packages: catalog.core.length,
    functions: functions.length,
    projectCommands: count(false, 'run'),
    projectJoins: count(false, 'join'),
    personalModel: count(false, 'personal-model'),
    examples: catalog.branches.examples.length,
    solutions: catalog.branches.solutions.length,
  };
  const expected = {
    operations: 86,
    lessons: 18,
    commands: 155,
    joins: 9,
    deployTargets: 30,
    packages: 41,
    functions: 92,
    projectCommands: 108,
    projectJoins: 7,
    personalModel: 4,
    examples: 74,
    solutions: 237,
  };
  for (const [name, n] of Object.entries(expected))
    if (totals[name] !== n)
      throw Error(
        'Review the new demo scope for ' + name + ': ' + totals[name] + ' (was ' + n + ')',
      );
  json('coverage.json', { schema: 1, apiIds, projects, totals, cases, functions });
}
function collect() {
  const drift = laidDiffers();
  if (drift.length) throw Error('Stale release files: ' + drift.join(', '));
  examples(join(tmp, 'examples'));
  solutions(join(tmp, 'solutions'));
  const lessons = books(join(root, 'cernanto/notebooks/release'), 'default');
  if (lessons.length < 18) throw Error('The demo requires the complete onboarding release.');
  for (const d of lessons) {
    if (d.name === 'late-fee') continue;
    if (d.text !== read(join(root, 'agents/notebooks', d.name + '.md')))
      throw Error('Stale notebook ' + d.name);
  }
  for (const group of ['examples', 'solutions']) {
    const dir = join(tmp, group);
    const docs = books(join(dir, 'notebooks'), group);
    branches[group] = docs;
    for (const f of all(dir))
      if (f.endsWith('.cern') && f.includes('.cern/')) add(readFileSync(f), group);
  }
  for (const f of all(join(root, 'cernanto')))
    if (f.endsWith('.cern') && f.includes('.cern/')) add(readFileSync(f), 'platform');
  for (const cap of [10, 15]) add(lateFeePackage(cap), 'demo');
  const defaults = JSON.parse(read(join(tmp, 'solutions/cernanto.json'))).defaultImplementors;
  catalog.defaults = defaults;
  // Only reviewed packages can run in the browser. Inline cells are
  // programs, so their flags must never be treated as registry targets.
  const targets = new Set();
  const prepared = {
    'practice/support-follow-up': ['examples/workflows/support-follow-up'],
    'practice/bakery': ['examples/basics/bakery'],
    'practice/counter': ['examples/basics/counter-100'],
    'practice/reviewer': ['examples/basics/bill-reviewer', 'examples/basics/bill-reviewer-after'],
    'practice/invoice-intake': [
      'examples/workflows/invoice-intake',
      'examples/workflows/invoice-intake-task',
    ],
    'practice/late-fee': ['demo/late-fee-10'],
  };
  for (const book of lessons) {
    for (const cell of notebookCells(book.text)) {
      const command = commandOfLine(cell.command);
      if (command.kind === 'refused') throw Error(book.name + ': ' + command.why);
      if (command.kind !== 'deploy' && command.kind !== 'compile') continue;
      if (!command.inline) {
        for (const target of command.targets) targets.add(target);
        continue;
      }
      const { agentId, text } = command.inline;
      const origin = prepared[agentId]?.shift();
      if (!origin) throw Error('Review the inline program for ' + agentId);
      if (
        origin === 'demo/late-fee-10' &&
        packs.get(origin).members['agent.cern.md'].toString() !== text
      )
        throw Error('The late fee exercise no longer matches its prepared rule');
      if (
        agentId === 'practice/invoice-intake' &&
        packs.get(origin).members['agent.cern.md'].toString().split('## License')[0].trim() !==
          text.trim()
      )
        throw Error('The invoice exercise no longer matches its prepared rule');
      if (agentId === 'practice/support-follow-up') {
        const expected = packs
          .get(origin)
          .members['agent.cern.md'].toString()
          .replace('file:support-follow-up/teams.json', 'file:/notebooks/data/teams.json')
          .replace(
            'same channel.',
            'same channel and tell the\ntriage channel that the ticket is still open.',
          );
        if (expected.trim() !== text.trim()) throw Error('Unexpected support practice edit');
      }
      catalog.lessons[origin] = text;
      targets.add(origin);
    }
  }
  if (Object.values(prepared).some((remaining) => remaining.length))
    throw Error('Missing a prepared lesson program');
  // The price edit also uses the original, fully documented €3 example.
  targets.add('examples/basics/bakery-after');
  const revisedFee = 'demo/late-fee-15';
  targets.add(revisedFee);
  catalog.lessons[revisedFee] = packs.get(revisedFee).members['agent.cern.md'].toString();
  const dependencies = (set, bindings = {}) => {
    for (const id of set) {
      const pkg = catalog.packages[id];
      if (!pkg) throw Error('Missing demo package ' + id);
      for (const dep of [...pkg.uses, ...pkg.implements.map((d) => d.id)])
        if (!dep.startsWith('cernanto/')) {
          set.add(dep);
          if (bindings[dep]) set.add(bindings[dep]);
        }
    }
  };
  const deployTargets = targets.size;
  dependencies(targets);
  catalog.core = [...targets];
  const running = new Set([
    ...targets,
    'examples/sandbox/crm',
    'examples/sandbox/orders',
    'examples/workflows/refund-desk',
    'examples/sandbox/purchasing',
    'examples/sandbox/chat',
    'examples/basics/team-notes',
    'examples/basics/clock',
    'examples/workflows/helpdesk/bot',
    'examples/workflows/invoice-approval',
    'examples/workflows/support-follow-up',
  ]);
  dependencies(running);
  const project = new Set([
    'solutions/supplier-invoices/desk',
    'solutions/supplier-invoices/receipt-balance',
    'solutions/shared/inbox',
    'solutions/campaign-optimization/rehearsal',
    'solutions/campaign-optimization/export-review',
    'solutions/campaign-optimization/replay',
  ]);
  dependencies(project, defaults);
  for (const id of project) running.add(id);
  const reviewed = JSON.parse(read(join(ui, 'src/demo/programs.json')));
  for (const id of running) {
    const { members, m } = packs.get(id);
    if (m.type === 'interface' || m.target.runtime === 'loop') continue;
    const code = members['code/index.ts'];
    if (hash(code) !== reviewed[id])
      throw Error('Review the browser program before including ' + id);
    const pkg = catalog.packages[id];
    pkg.program = hash(code);
    put('programs/' + pkg.program + '.js', program(id, code.toString()));
    const alternate = (key, changed) => {
      if (changed === code.toString()) throw Error('Template changed: ' + id);
      const programId = hash(changed);
      put('programs/' + programId + '.js', program(id, changed));
      catalog.templates[key] = programId;
    };
    if (id === 'examples/basics/bakery') {
      for (let i = 1; i <= 20; i++)
        if (i !== 2)
          alternate(
            'price' + i,
            code.toString().replace('PRICE_EUROS = 2;', 'PRICE_EUROS = ' + i + ';'),
          );
    }
    if (id === 'examples/basics/counter-100')
      alternate('even', code.toString().replace('upcoming += 1', 'upcoming += 2'));
    if (id === 'examples/basics/clock')
      alternate(
        'ten',
        code.toString().replace('tick <= 6', 'tick <= 3').replace('sleep(5000)', 'sleep(10000)'),
      );
    if (id === 'examples/workflows/support-follow-up')
      alternate(
        'triage',
        code
          .toString()
          .replace(
            "return { ...result, outcome: 'reminder' };",
            "await tell('#triage', 'Ticket '+id+' is still open: '+team.name+' was reminded on '+team.channel+'.'); return { ...result, outcome: 'reminder' };",
          ),
      );
  }
  for (const [path, ops] of Object.entries(yaml.parse(read(api)).paths))
    for (const [verb, op] of Object.entries(ops))
      if (op.operationId) catalog.routes.push([verb.toUpperCase(), path, op.operationId]);
  coverage(lessons, deployTargets);
  put('start.js', read(join(ui, 'src/demo/start.js')));
  put(
    'links.js',
    ts.transpileModule(read(join(ui, 'src/demo/links.ts')), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  put('openapi.yaml', read(api));
  // Send non-lesson source declarations only on the first listing in
  // the relevant namespace. This keeps the initial notebook read small.
  const declarations = { platform: {}, projects: {} };
  for (const pkg of Object.values(catalog.packages)) {
    if (targets.has(pkg.id)) continue;
    const group = pkg.platform ? 'platform' : 'projects';
    declarations[group][pkg.id] = pkg.contract;
    delete pkg.contract;
  }
  for (const [group, contracts] of Object.entries(declarations))
    json('contracts-' + group + '.json', contracts);
  catalog.icons = packIcons();
  json('catalog.json', catalog);
  for (const input of [join(ui, 'src'), join(ui, 'public')])
    for (const f of all(input))
      if (!f.includes('/gateway/')) sum.update(relativeTo(root, f)).update(hash(readFileSync(f)));
  for (const f of [
    'agents/examples/comparison/invoice-intake/replay.json',
    'ui/index.html',
    'ui/vite.config.ts',
    'pnpm-lock.yaml',
  ])
    sum.update(hash(readFileSync(join(root, f))));
  return sum.copy().digest('hex').slice(0, 24);
}

try {
  const id = collect();
  const site = resolve(process.argv[2] ?? join(ui, 'dist/demo'));
  const base = '/assets/site/ui/' + id + '/';
  const out = join(site, base);

  const dist = join(tmp, 'vite');
  await build({ root: ui, mode: 'demo', base, logLevel: 'warn', build: { outDir: dist } });
  for (const f of all(dist)) put(relativeTo(dist, f), readFileSync(f));
  const html = read(join(stage, 'index.html'));
  const scripts = Array.from(
    html.matchAll(/<script([^>]+?)src="([^"]+)"([^>]*)><\/script>/g),
    (m) => [m[2], m[0].includes('module')],
  );
  const css = Array.from(html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g), (m) => m[1]);
  if (!scripts.some((s) => s[1]) || !css.length) throw Error('Vite did not emit a demo entry');
  rmSync(join(stage, 'index.html'));
  json('entry.json', { scripts, css });
  mkdirSync(out, { recursive: true });
  for (const f of all(stage)) {
    const to = join(out, relativeTo(stage, f));
    if (existsSync(to)) {
      if (!readFileSync(to).equals(readFileSync(f)))
        throw Error('Immutable demo file changed: ' + to);
      continue;
    }
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(f, to);
  }
  const entry = html
    .replace(/<script[^>]+><\/script>|<link rel="(?:stylesheet|modulepreload)"[^>]*>/g, '')
    .replace('</body>', '<script type="module" src="' + base + 'start.js"></script></body>');
  writeFileSync(join(site, 'ui.html'), entry);
  // An article always uses the matching release. Do not run the console's
  // workspace pinning, reset or session bootstrap in an embedded exercise.
  mkdirSync(join(site, 'ui'), { recursive: true });
  writeFileSync(
    join(site, 'ui/embed.html'),
    html.replace('<html ', '<html data-notebook-embed="' + id + '" '),
  );
  writeFileSync(
    join(site, 'ui-reset.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Reset demo · Cernanto</title><script type="module" src="${base}start.js"></script></head><body><main><h1>Reset the Cernanto demo</h1><p>Copy any drafts and export the sources you want to keep. Other demo tabs will also reset.</p><p>This removes demo agents, notebook edits, local files and calls. Your other platforms are unaffected.</p><button data-reset-demo>Reset demo</button> <a href="/ui">Go back</a><output></output></main></body></html>`,
  );
  writeFileSync(
    join(site, 'ui-reset.md'),
    '# Reset your Cernanto demo\n\nSave your work first. Other demo tabs will also reset. [Open the reset page](https://cernanto.com/ui-reset) to confirm. Saved platform links stay in this browser.\n',
  );
  writeFileSync(
    join(site, 'ui.md'),
    '# Cernanto interactive demo\n\n[Open Welcome](https://cernanto.com/ui#/notebooks/release/index) · [Install locally](https://cernanto.com/install)\n\nThis browser demo uses sample data and simulated model decisions.\n',
  );
  console.log(
    'Demo ' +
      id +
      ': ' +
      catalog.core.length +
      ' core agents, ' +
      catalog.routes.length +
      ' API operations',
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
