// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type {
  AgentEntry,
  CompileRequest,
  CompileProgressResponse,
  CompileStepRecord,
  LandResult,
  VersionSummary,
} from '../gateway/types.gen.js';
import {
  checkName,
  bytes,
  decode,
  digest,
  identified,
  install,
  iso,
  members,
  packageById,
  Refusal,
  spaceOf,
  uid,
  unsupported,
  words,
} from './model.js';
import type { Catalog, Deployment, Variant, Workspace } from './model.js';
import type { Store } from './store.js';
import { normalize } from './decisions.js';
import { cancel, startClock } from './engine.js';

export function entry(
  w: Workspace,
  cat: Catalog,
  ns: string,
  id: string,
  d: Deployment,
): AgentEntry {
  const p = identified(w, cat, d);
  return {
    namespace: ns,
    agentId: id,
    life: d.life,
    digest: d.digest,
    functions: p.functions,
    uses: p.uses,
    type: p.type,
    implements: p.implements,
    ...(d.registry
      ? { package: { digest: p.digest, version: p.version, publisher: 'Cernanto' } }
      : {}),
    ...(p.contract !== undefined ? { contract: p.contract } : {}),
    ...(p.description ? { description: p.description } : {}),
    ...(p.sourceHash ? { sourceHash: p.sourceHash } : {}),
    ...(p.verified && !w.variants[d.digest] ? { verified: p.verified } : {}),
  };
}
export function version(ns: string, id: string, d: Deployment): VersionSummary {
  return {
    namespace: ns,
    agentId: id,
    digest: d.digest,
    version: d.version,
    port: d.port,
    status: 'active',
    createdAt: d.at,
  };
}
export function land(
  w: Workspace,
  cat: Catalog,
  ns: string,
  targets: string[],
  deps = true,
): LandResult {
  const space = spaceOf(w, ns);
  if (!targets.length || ns === 'cernanto') unsupported('this installation');
  const answer: LandResult = { landed: [], resolved: [], warnings: [] };
  const visiting = new Set<string>();
  function add(name: string, parent?: string) {
    const [path, range, extra] = name.split('@');
    const id = checkName(path ?? '');
    if (
      extra !== undefined ||
      (range !== undefined && !['*', 'latest', cat.packages[id]?.version].includes(range))
    )
      unsupported('installing another package version');
    if (id.startsWith('cernanto/')) {
      if (!parent) unsupported('installing platform agents');
      return;
    }
    if (Object.hasOwn(space.agents, id) || visiting.has(id)) return;
    const pkg = packageById(cat, id);
    if (pkg.platform) unsupported('installing platform agents');
    visiting.add(id);
    if (deps) for (const next of [...pkg.uses, ...pkg.implements.map((i) => i.id)]) add(next, id);
    install(w, cat, ns, id);
    startClock(w, cat, ns, id);
    (parent ? answer.resolved : answer.landed).push({
      namespace: ns,
      agentId: id,
      digest: pkg.digest,
      version: pkg.version,
      ...(parent ? { neededBy: parent } : {}),
    });
  }
  for (const target of targets) add(target);
  return answer;
}
export function stopAgent(w: Workspace, ns: string, id: string) {
  for (const r of Object.values(w.calls))
    if (r.call.namespace === ns && r.call.agentId === id && r.call.status === 'running')
      cancel(w, r.call.callId, 'Agent restarted.');
}
function canonical(text: string) {
  return text
    .replace(/^# [^\n]*/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
function diff(source: string, base: string) {
  const left = canonical(source),
    right = canonical(base);
  let start = 0,
    end = 0;
  while (start < left.length && left[start] === right[start]) start++;
  while (
    start + end < Math.min(left.length, right.length) &&
    left.at(-1 - end) === right.at(-1 - end)
  )
    end++;
  return left.slice(start, left.length - end);
}
const basics = 'examples/basics/';
const workflows = 'examples/workflows/';
const allowed = [
  ...[
    'bakery',
    'bakery-after',
    'counter',
    'counter-100',
    'bill-reviewer',
    'bill-reviewer-after',
    'clock',
  ].map((x) => basics + x),
  workflows + 'support-follow-up',
];
interface Match {
  origin: string;
  price?: number;
  step?: number;
  interval?: number;
  triage?: boolean;
}
const badTest = (expected: string): never => {
  throw new Refusal(
    'The example test does not match the rule. Expected ' +
      expected +
      '. The deployed version is unchanged.',
  );
};
const plain = (v: string) => v.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const money = (v: string) => normalize(v).replace(/\b(\d+)\s*(?:euros?|eur)\b/g, '€$1');
export function lessonMatch(source: string, originals: Record<string, string>): Match {
  const text = canonical(source);
  for (const [origin, base] of Object.entries(originals))
    if (text === canonical(base)) return { origin };
  const [body = '', tests = '', unexpected] = text.split('## tests');
  if (unexpected !== undefined) unsupported('extra test sections');
  const allows = (id: string) => originals[id] !== undefined;
  for (const origin of [basics + 'bakery', basics + 'bakery-after']) {
    const original = originals[origin];
    if (!original) continue;
    const [base = '', bt = ''] = canonical(original).split('## tests');
    const rule = money(body).replace(
      /\b(?:at|for) (?:a price of )?€(\d+) (?:each|per croissant)/,
      'at €$1 each',
    );
    const n = Number(/at €(\d+) each/.exec(rule)?.[1]);
    const replace = (v: string) =>
      v.replace(/at €\d+ each/, 'at €_ each').replace(/total €\d+/, 'total €_');
    if (!Number.isInteger(n) || n < 1 || n > 20 || replace(rule) !== replace(money(base))) continue;
    const testTemplate = (v: string) => plain(money(v)).replace(/cost €\d+/, 'cost €_');
    if (testTemplate(tests) !== testTemplate(bt)) continue;
    const expected = money(bt).replace(/cost €\d+/, 'cost €' + String(n * 2));
    if (!rule.includes('total €' + String(n * 2) + '”'))
      badTest('€' + String(n * 2) + ' in the example ticket');
    if (plain(money(tests)) !== plain(expected))
      badTest('€' + String(n * 2) + ' for two croissants');
    return { origin: basics + 'bakery', price: n };
  }
  const counter = basics + 'counter-100';
  if (
    allows(counter) &&
    body.includes('type: service') &&
    !/(skip|except|odd|reset|unless|instead|but|minus|only if|\buses:|after 10[024])/i.test(body)
  ) {
    const rule = normalize(body).replace(/^type: service /, '');
    const numbers: string[] = rule.match(/\d+/g) ?? [];
    const other = rule.replace(
      /\b(?:only|an?|of|from|one|the|a|this|same|it|its|at|start|starting|starts|count|step|steps|in|by|increase|increment|add|each|new|every|second|when|next|then|even|and|or|numbers?|queue|tickets?|hand|out|give|return|issue|calls?|gets?|keeps?|for|everyone|who|agent|so|on|never|twice|arrive|together|sequential|positive|integers?|with|go|up|always|plus|advance|advances|increments)\b|[\s\d.,:;!?()]/g,
      '',
    );
    if (
      !other &&
      numbers.includes('100') &&
      numbers.every((x) => ['1', '2', '100', '102', '104'].includes(x)) &&
      (/\beven\b|(?:by|step|add) 2/.test(rule) || /100\D+102\D+104/.test(rule))
    ) {
      if (!/100\D+102\D+104/.test(tests) || /\b101\b/.test(tests)) badTest('100, 102 and 104');
      const baseTests = canonical(originals[counter] ?? '').split('## tests')[1] ?? '';
      if (tests.replace(/100\D+102\D+104/, '#') === baseTests.replace(/100\D+101\D+102/, '#'))
        return { origin: counter, step: 2 };
    }
  }
  const support = workflows + 'support-follow-up';
  if (
    allows(support) &&
    text ===
      canonical(originals[support] ?? '').replace(
        'same channel.',
        'same channel and tell the triage channel that the ticket is still open.',
      )
  )
    return { origin: support, triage: true };
  const clock = basics + 'clock';
  if (
    allows(clock) &&
    text === canonical(originals[clock] ?? '').replaceAll('five seconds', 'ten seconds')
  )
    return { origin: clock, interval: 10 };
  const reviewer = basics + 'bill-reviewer';
  if (
    allows(reviewer) &&
    body.includes('more than €150') &&
    diff(body, canonical(originals[reviewer] ?? '').split('## tests')[0] ?? '') === 'more than'
  )
    badTest('buyer at exactly €150');
  unsupported('compiling this change. The last deployed version is unchanged');
}
/** Match the editable lessons against the exact English shipped with the
 * demo. A changed grant or unrelated sentence must not select a template. */
export function matchWorkshop(source: string, lessons: Record<string, string>): Match | undefined {
  const text = canonical(source);
  for (const [origin, original] of Object.entries(lessons)) {
    const template = canonical(original);
    if (text === template)
      return origin === workflows + 'support-follow-up' ? { origin, triage: true } : { origin };
    if (origin === basics + 'bakery') {
      const price = Number(/charge €(\d+) each/.exec(text)?.[1]);
      if (!Number.isInteger(price) || price < 1 || price > 20) continue;
      const revised = template
        .replace('charge €2 each', 'charge €' + String(price) + ' each')
        .replace('cost €4', 'cost €' + String(price * 2));
      if (text === revised) return { origin, price };
      if (text.split('## tests')[0] === revised.split('## tests')[0])
        badTest('€' + String(price * 2) + ' for two croissants');
    }
    if (origin === basics + 'counter-100') {
      const even = template
        .replace('hand out consecutive numbers', 'hand out only even numbers')
        .replace('100, 101 and 102', '100, 102 and 104');
      if (text === even) return { origin, step: 2 };
      if (text.startsWith(even.split('## tests')[0] ?? even)) badTest('100, 102 and 104');
    }
  }
  return undefined;
}
export async function prepare(cat: Catalog, request: CompileRequest): Promise<Variant[]> {
  if (
    request.seeds ||
    request.newContract ||
    request.recompile ||
    request.assistant ||
    request.runtimeAssistant
  )
    unsupported('custom compiler settings or uploaded code');
  const originals: Record<string, string> = {};
  await Promise.all(
    allowed.map(async (name) => {
      const p = cat.packages[name];
      if (!p) return;
      originals[name] = decode((await members(p))['agent.cern.md'] ?? new Uint8Array());
    }),
  );
  const results: Variant[] = [];
  for (const target of request.targets) {
    const id = checkName(target);
    if (id.startsWith('cernanto/')) unsupported('modifying the platform');
    const source = decode(bytes(request.files[id + '.cern.md'] ?? ''));
    const match = matchWorkshop(source, cat.lessons) ?? lessonMatch(source, originals);
    const p = packageById(cat, match.origin);
    const files = await members(p);
    const get = (key: string) => decode(files[key] ?? new Uint8Array());
    const rewrite = (s: string) => {
      let t = s
        .replaceAll(match.origin, id)
        .replaceAll(match.origin.replaceAll('/', '-') + '.js', id.replaceAll('/', '-') + '.js');
      if (match.step)
        t = t
          .replace('upcoming += 1', 'upcoming += 2')
          .replaceAll('100, 101 and 102', '100, 102 and 104')
          .replaceAll('100, 101, 102', '100, 102, 104')
          .replaceAll('the next 101, then 102', 'the next 102, then 104');
      if (match.price) {
        const unit = String(match.price);
        t = t
          .replace('PRICE_EUROS = 2;', 'PRICE_EUROS = ' + unit + ';')
          .replaceAll('€2 each', '€' + unit + ' each')
          .replace(/assertTicket\((\w+), (\d+) \* 2\)/g, 'assertTicket($1, $2 * ' + unit + ')')
          .replace(
            /total €(4|6)/g,
            (_, total: string) => 'total €' + String((Number(total) / 2) * Number(unit)),
          );
      }
      if (match.interval)
        t = t
          .replace('tick <= 6', 'tick <= 3')
          .replace('sleep(5000)', 'sleep(10000)')
          .replaceAll('five seconds', 'ten seconds')
          .replace('six announcements', 'three announcements');
      if (match.triage)
        t = t.replace(
          "return { ...result, outcome: 'reminder' };",
          "await tell('#triage', 'Ticket '+id+' is still open: '+team.name+' was reminded on '+team.channel+'.'); return { ...result, outcome: 'reminder' };",
        );
      return t;
    };
    const tests = Object.fromEntries(
      Object.keys(files)
        .filter((k) => k.startsWith('tests/') && k.endsWith('.ts'))
        .map((k) => [k, rewrite(get(k))]),
    );
    const code = rewrite(get('code/index.ts')),
      contract = rewrite(get('contract.d.ts'));
    const supplied = request.contracts?.[id];
    if (supplied && supplied !== contract) unsupported('compiling against a different contract');
    const signature = digest(JSON.stringify([p.digest, id, source, code, contract, tests]));
    results.push({
      id,
      ...match,
      source,
      digest: 'sha256:' + signature,
      kind: p.type as Variant['kind'],
      code,
      contract,
      tests,
    });
  }
  if (!results.length) unsupported('an empty compile');
  for (const [path, value] of Object.entries(request.files)) {
    if (results.some((x) => path === x.id + '.cern.md')) continue;
    const ok = await Promise.all(
      results.map(async (x) => {
        const prefix = x.id + '/';
        if (x.triage && path === 'notebooks/data/teams.json') {
          const teams = (await members(packageById(cat, x.origin)))['files/teams.json'];
          return teams !== undefined && decode(teams) === decode(bytes(value));
        }
        if (!path.startsWith(prefix)) return false;
        const file = (await members(packageById(cat, x.origin)))[
          'files/' + path.slice(prefix.length)
        ];
        return file !== undefined && decode(file) === decode(bytes(value));
      }),
    );
    if (!ok.includes(true)) unsupported('compiling changed dependencies');
  }
  return results;
}
export function commitCompile(
  w: Workspace,
  cat: Catalog,
  ns: string,
  variants: Variant[],
  deploy: boolean,
  record: CompileProgressResponse,
) {
  spaceOf(w, ns);
  const entries: AgentEntry[] = [];
  for (const v of variants) {
    const pkg = packageById(cat, v.origin);
    const deps = pkg.uses.filter((x) => !x.startsWith('cernanto/'));
    if (deps.length && deploy) land(w, cat, ns, deps);
    w.variants[v.digest] = v;
    if (deploy) {
      stopAgent(w, ns, v.id);
      const d = install(w, cat, ns, v.id, v.origin, false, v);
      entries.push(entry(w, cat, ns, v.id, d));
      startClock(w, cat, ns, v.id);
    }
  }
  record.status = 'done';
  for (const v of variants)
    record.steps.push({
      ...step(record, 'agent', 'Prepared ' + v.id),
      subject: v.id,
      state: 'end',
      ok: true,
      result: 'compiled',
      verification: 'none',
    });
  record.steps.push({ ...step(record, 'done', 'Demo compile complete.'), state: 'end', ok: true });
  record.answer = {
    protocol: 0,
    namespace: ns,
    status: 'ok',
    issues: [],
    agents: variants.map((v) => ({
      agentId: v.id,
      status: 'compiled',
      attempts: 1,
      triageCount: 0,
      costUsd: 0,
      digest: v.digest,
    })),
    entries,
    ...(deploy
      ? { shipped: { agents: variants.map((v) => v.id), converged: true, notes: [] } }
      : {}),
  };
}
export function step(
  record: CompileProgressResponse,
  what: CompileStepRecord['step'],
  detail: string,
): CompileStepRecord {
  return {
    attemptId: record.compileId,
    seq: record.steps.length + 1,
    at: iso(),
    step: what,
    state: 'note',
    detail,
  };
}
export function progress(compileId: string): CompileProgressResponse {
  const result: CompileProgressResponse = {
    compileId,
    callId: 'cernanto/compile:c-' + uid(),
    status: 'running',
    steps: [],
  };
  result.steps.push({
    ...step(result, 'plan', 'Demo · Reading the submitted source for a simulated compile.'),
    state: 'end',
    ok: true,
  });
  return result;
}

// The admission, phase transitions and activation each commit atomically.
// A reload can lose a wake-up timer but never the work or its intended target.
const phases = [
  ['prepare', 'Reading the matching example'],
  ['check code', 'Checking the prepared implementation'],
  ['check tests', 'Checking the example tests'],
] as const;
export function driveCompiles(store: Store, cat: Catalog) {
  const scheduled = new Set<string>();
  const check = (w: Workspace) => {
    for (const [id, job] of Object.entries(w.jobs)) {
      if (scheduled.has(id)) continue;
      scheduled.add(id);
      const at = job.started + 300 * (job.phase + 1);
      setTimeout(
        () => {
          scheduled.delete(id);
          void store
            .update((state) => {
              const current = state.jobs[id],
                b = state.compiles[id];
              if (!current || b?.status !== 'running' || job.phase !== current.phase) return;
              const phase = phases[current.phase++];
              if (phase) b.steps.push(step(b, phase[0], phase[1]));
              if (current.phase < phases.length) return;
              const agents = spaceOf(state, current.namespace).agents;
              if (
                current.variants.some(
                  (v) => (agents[v.id]?.version ?? 0) !== current.versions[v.id],
                )
              )
                throw new Refusal(
                  'This agent changed during compilation. Reload before trying again.',
                  409,
                );
              commitCompile(state, cat, current.namespace, current.variants, current.deploy, b);
              Reflect.deleteProperty(state.jobs, id);
            })
            .catch((error: unknown) =>
              store.update((state) => {
                const b = state.compiles[id];
                if (b?.status === 'running') {
                  b.status = 'failed';
                  b.error = { kind: 'terminal', message: words(error) };
                }
                Reflect.deleteProperty(state.jobs, id);
              }),
            )
            .catch(() => {
              /* Next durable read can retry the uncommitted phase. */
            });
        },
        Math.max(0, at - Date.now()),
      );
    }
  };
  store.watch(check);
  check(store.snapshot);
}
