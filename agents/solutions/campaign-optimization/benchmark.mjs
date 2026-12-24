// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { appendFileSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { generate } from './comparison/fixtures.mjs';
import { cli, identity, local, replay } from './evaluate.mjs';

const { values: v } = parseArgs({
  options: {
    plan: { type: 'boolean' },
    'live-model': { type: 'boolean' },
    provider: { type: 'string' },
    'max-judgments': { type: 'string' },
    seed: { type: 'string', default: '1040' },
    namespace: { type: 'string', default: 'campaigns' },
    repeat: { type: 'string', default: '10' },
    run: { type: 'string' },
    report: { type: 'string' },
    out: { type: 'string' },
  },
});
const s = 'solutions/campaign-optimization/';
const expected = { raise: 200, lower: 200, keep: 200, defer: 300, hold: 100 };
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const save = (row) => appendFileSync(join(v.out, 'runs.jsonl'), JSON.stringify(row) + '\n');
function shuffled(source, seed) {
  const rows = source.slice();
  for (let i = rows.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}
function trace(id, ns) {
  const tree = local(['trace', '-n', ns, id, '--debug', '-o', 'json']);
  const own = local(['trace', '-n', ns, id, '--raw', '-o', 'json']);
  const root = own.find((r) => r.kind === 'function');
  const nodes = [];
  function visit(t) {
    nodes.push(t);
    for (const child of t.children ?? []) visit(child);
  }
  visit(tree);
  const records = nodes.flatMap((t) => t.records ?? []);
  const calls = records.filter((r) => r.kind === 'agent-call');
  const model = calls.filter((r) => r.function === 'oneShot');
  // These agents carry no model, and cernanto/config names the bound provider. Any other
  // target has to report its own use.
  const programs =
    !!root &&
    calls.length > 0 &&
    calls.every(
      ({ target }) =>
        target.startsWith(s) ||
        target.startsWith('solutions/shared/') ||
        target === 'cernanto/config',
    );
  const complete = programs || (model.length > 0 && model.every((r) => r.result?.usage));
  return {
    rootMs: root?.durationMs ?? null,
    nodes: nodes.length,
    targets: [...new Set(calls.map((r) => r.target))],
    modelCalls: complete ? model.length : null,
    inputTokens: complete ? model.reduce((n, r) => n + r.result.usage.inputTokens, 0) : null,
    outputTokens: complete ? model.reduce((n, r) => n + r.result.usage.outputTokens, 0) : null,
    costUsd:
      complete && model.every((r) => typeof r.result?.costUsd === 'number')
        ? model.reduce((n, r) => n + r.result.costUsd, 0)
        : null,
  };
}
/** The trace of a call that just answered. The plane may publish it a moment after the answer. */
async function traced(id, ns) {
  for (let n = 0; n < 8; n++) {
    try {
      const found = trace(id, ns);
      if (found.rootMs != null && found.targets.length > 0) return found;
    } catch (e) {
      if (n === 7 || !e.message.includes('no call')) throw e;
    }
    await delay(250);
  }
  return null;
}
/** The calls one function answered since an earlier look, once at least `count` of them are listed. */
async function answered(ns, id, name, before, count) {
  for (let tries = 0; ; tries++) {
    const seen = local(['calls', '-n', ns, id, '--limit', '40', '-o', 'json']).filter(
      (c) => c.function === name && !before.has(c.callId),
    );
    if (seen.length >= count || tries === 12) return seen;
    await delay(250);
  }
}
/** The ids of the calls one function has answered so far. */
const answeredIds = async (id, name) =>
  new Set((await answered(v.namespace, id, name, new Set(), 0)).map((c) => c.callId));
/** Deliver one request under a key of its own, as a sender that missed the answer repeats it. */
async function deliver(ns, pool, key) {
  const plane = /^[* ]\s*local\s+(http:\/\/127\.0\.0\.1:\d+)/m.exec(local(['context']))?.[1];
  assert(plane, 'The local context needs a plane on this machine');
  const path = `/v1/agents/${encodeURIComponent(s + 'replay')}/call/reviewPool?namespace=${ns}`;
  const response = await fetch(plane + '/api/cernanto/api' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ args: pool, idempotencyKey: key }),
  });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body).slice(0, 300));
  return { request: body.callId, ...body.result };
}
/**
 * Let the approved findings grow from none to one to ten, then supply packets over the limits.
 * The store hands out one approved packet, so more findings make no more assessments.
 */
async function findings(packet) {
  const analyst = s + 'scripted-analyst';
  const ask = (agent, name, input) =>
    local(
      ['call', '-n', v.namespace, s + agent, name, ...(input ? ['--from', '-'] : []), '-q'],
      input,
    );
  let recorded = 0,
    accepted = 0;
  for (const eligible of [0, 1, 10]) {
    const row = { size: 'findings-' + eligible, eligible, ok: false };
    try {
      for (; recorded < eligible; recorded++)
        assert(
          ask('experiments', 'recordFinding', {
            caseId: 'PROMO-' + (19 + recorded),
            summary: 'The cost per order moved after a planned promotion.',
          }),
          'This installation already holds these findings. Prepare a new one.',
        );
      const before = await answeredIds(analyst, 'suggestTest');
      const claimed = ask('experiments', 'claimAdvice');
      if (claimed) {
        const start = performance.now();
        const { result } = ask('analyst', 'assess', claimed);
        row.ms = performance.now() - start;
        assert(ask('experiments', 'recordAdvice', { id: claimed.id, result }));
        accepted++;
        row.disposition = result.disposition;
        row.packetBytes = Buffer.byteLength(JSON.stringify(claimed));
        assert.deepEqual(claimed, packet);
      }
      const asked = await answered(v.namespace, analyst, 'suggestTest', before, +!!claimed);
      Object.assign(row, { assessments: asked.length, accepted, skipped: eligible - accepted });
      assert.equal(asked.length, eligible === 1 ? 1 : 0);
      row.ok = true;
    } catch (e) {
      row.failure = e.message.slice(0, 260);
      process.exitCode = 1;
    }
    save(row);
  }
  const [note] = packet.notes;
  for (const [name, notes] of [
    ['five-notes', [...packet.notes, { ...note, id: 'P20' }]],
    ['long-note', [{ ...note, text: 'x'.repeat(401) }, ...packet.notes.slice(1)]],
  ]) {
    const row = { size: 'oversized-' + name, ok: false };
    try {
      const before = await answeredIds(analyst, 'suggestTest');
      const { result } = ask('analyst', 'assess', { ...packet, notes });
      const asked = await answered(v.namespace, analyst, 'suggestTest', before, 1);
      Object.assign(row, { disposition: result.disposition, reason: result.limitations });
      row.assessments = asked.length;
      assert.deepEqual([result.disposition, asked.length], ['insufficient_evidence', 0]);
      row.ok = true;
    } catch (e) {
      row.failure = e.message.slice(0, 260);
      process.exitCode = 1;
    }
    save(row);
  }
}
function report(dir) {
  const rows = readFileSync(join(dir, 'runs.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((t) => JSON.parse(t));
  const groups = Object.groupBy(rows, (r) => r.size);
  for (const [size, runs] of Object.entries(groups)) {
    const ok = runs.filter((r) => r.ok),
      times = ok.map((r) => r.ms).sort((a, b) => a - b);
    const mid = times.length >> 1;
    console.log(
      JSON.stringify({
        size,
        requested: runs.length,
        completed: ok.length,
        traced: ok.filter((r) => r.trace?.rootMs != null).length,
        modelCalls:
          ok.length === runs.length && ok.every((r) => r.trace?.modelCalls != null)
            ? ok.reduce((a, r) => a + r.trace.modelCalls, 0)
            : null,
        medianWallMs: times.length
          ? (times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2
          : null,
        rangeMs: [times[0], times.at(-1)],
        uniqueResults: new Set(ok.map((r) => r.resultHash)).size,
      }),
    );
  }
}
const repeat = Number(v.repeat),
  seed = Number(v.seed);
assert(Number.isSafeInteger(repeat) && repeat > 0 && repeat <= 100);
assert(Number.isSafeInteger(seed));
const live = v['live-model'] === true;
if (live) {
  assert.equal(v.run, 'advice', 'Only the advice experiment accepts a model');
  assert(!v.plan && !v.report, 'Select a single operation');
  assert.match(
    v.provider ?? '',
    /^cernanto\/assistant\/(claude-code|codex|antigravity|grok-build|opencode)$/,
    'Select the exact installed provider',
  );
  assert.equal(
    v['max-judgments'],
    '3',
    'One eligible packet needs an explicit budget of 3 logical judgments',
  );
} else assert(!v.provider && !v['max-judgments'], 'Provider and budget require --live-model');
const plan = {
  seed,
  repeat,
  sizes: [10, 1000],
  sourceObservations: 1000000,
  namespace: v.namespace,
  provider: v.provider ?? 'scripted',
  logicalJudgmentLimit: live ? 3 : 0,
  output: v.out,
};
if (v.report) report(v.report);
else if (v.plan) console.log(JSON.stringify(plan, null, 2));
else {
  assert(
    v.out && ['structured', 'outage', 'advice'].includes(v.run),
    'Use --plan, --run structured, outage or advice with --out NEW_DIR, or --report DIR',
  );
  const profile = identity(v.namespace);
  mkdirSync(v.out, { mode: 0o700 });
  writeFileSync(
    join(v.out, 'manifest.json'),
    JSON.stringify(
      {
        ...plan,
        ...profile,
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        run: v.run,
        runner: digest(readFileSync(import.meta.filename)),
      },
      null,
      2,
    ),
  );
  if (v.run === 'structured') {
    for (const n of plan.sizes) {
      const input = generate(n);
      const canonical = digest(input);
      let first;
      for (let i = 0; i < repeat; i++) {
        const row = { size: n, index: i, seed: seed + i, sourceHash: canonical };
        try {
          const start = performance.now();
          const p = generate(n, { raw: i === 1 });
          row.aggregationMs = performance.now() - start;
          assert.deepEqual(p, input);
          if (i === 1) p.campaigns.reverse();
          if (i > 1) p.campaigns = shuffled(p.campaigns, seed + i);
          const before = performance.now();
          const observed = replay(p, profile);
          row.ms = performance.now() - before;
          row.callId = observed.callId;
          row.trace = await traced(row.callId, v.namespace);
          assert(row.trace, 'Missing root trace');
          row.campaignsPerSecond = (1000 * n) / row.ms;
          row.memoryBytes = process.memoryUsage().rss;
          const r = observed.result;
          row.resultHash = digest(r);
          assert.equal(r.decisions.length, n);
          assert.equal(r.proposedCents, 10000 * n);
          assert.equal(r.roomCents, 0);
          for (const [action, count] of Object.entries(expected))
            assert.equal(r.decisions.filter((m) => m.action === action).length, (count * n) / 1000);
          for (const d of r.decisions) {
            const digit = Number(d.id.at(-1));
            assert.equal(
              d.action,
              digit < 2
                ? 'raise'
                : digit < 5
                  ? 'defer'
                  : digit < 7
                    ? 'lower'
                    : digit === 9
                      ? 'hold'
                      : 'keep',
            );
            assert.equal(
              d.targetCents,
              digit < 2 ? 11000 : digit === 5 || digit === 6 ? 9000 : 10000,
            );
          }
          if (first) assert.deepEqual(r, first);
          else {
            first = r;
            writeFileSync(join(v.out, 'decisions-' + n + '.json'), JSON.stringify(r));
          }
          assert.equal(row.trace.modelCalls, 0);
          row.ok = true;
        } catch (e) {
          row.ok = false;
          row.failure = e.message.slice(0, 360);
          process.exitCode = 1;
        }
        save(row);
      }
      // One request sent twice is one decision, however often it is delivered. It is no repeat.
      const again = { size: 'redelivery-' + n, sourceHash: canonical, ok: false };
      try {
        again.key = 'campaign-benchmark-' + digest([v.out, n]).slice(0, 16);
        const deliveries = [
          await deliver(v.namespace, input, again.key),
          await deliver(v.namespace, input, again.key),
        ];
        again.requests = deliveries.map((d) => d.request);
        again.resultHash = digest(deliveries[0].result);
        assert.equal(deliveries[0].callId, deliveries[1].callId, 'Two identities for one request');
        assert.deepEqual(deliveries[1].result, deliveries[0].result);
        assert.deepEqual(
          deliveries[0].result,
          first,
          'The redelivered request decided differently',
        );
        again.decisions = 1;
        again.ok = true;
      } catch (e) {
        again.failure = e.message.slice(0, 360);
        process.exitCode = 1;
      }
      save(again);
    }
  } else if (v.run === 'outage') {
    // The analyst loses its provider and its report stays unfinished. The scheduled reviews go on.
    const notes = s + 'note-analysis';
    const provider = JSON.parse(local(['config', '-n', v.namespace, notes, 'default']));
    const review = (n) => replay(generate(n), profile);
    const before = plan.sizes.map((n) => digest(review(n).result));
    const earlier = await answeredIds(provider, 'suggestTest');
    const bind = (id) => local(['config', '-n', v.namespace, notes, 'default=' + id]);
    bind(s + 'unavailable-analyst');
    try {
      const packet = new URL('./trial-book/data/packet.json', import.meta.url);
      const [command, ...rest] = cli;
      const assessment = promisify(execFile)(command, [
        ...[...rest, '--context', 'local', 'call', '-n', v.namespace, s + 'analyst', 'assess'],
        ...['--from', fileURLToPath(packet), '-q'],
      ]).then(
        ({ stdout }) => JSON.parse(stdout).result.disposition,
        (e) => 'failed: ' + e.stderr.trim().split('\n').at(-1).slice(0, 200),
      );
      for (const [i, n] of plan.sizes.entries()) {
        const row = { size: 'outage-' + n, ok: false };
        try {
          const start = performance.now();
          const { callId, result } = review(n);
          Object.assign(row, { ms: performance.now() - start, callId, resultHash: digest(result) });
          row.trace = await traced(callId, v.namespace);
          assert.equal(row.resultHash, before[i], 'The outage changed a decision');
          assert.equal(row.trace?.modelCalls, 0);
          row.ok = true;
        } catch (e) {
          row.failure = e.message.slice(0, 360);
          process.exitCode = 1;
        }
        save(row);
      }
      const desk = { size: 'outage-desk', caseId: 'SHADOW-19-A', ok: false };
      try {
        const reviews = await answeredIds(s + 'desk', 'review');
        const start = performance.now();
        const answer = local(['call', '-n', v.namespace, s + 'desk', 'review', desk.caseId, '-q']);
        Object.assign(desk, { ms: performance.now() - start, answer });
        assert.deepEqual([answer.status, answer.targetMicros], ['proposed', '132000000']);
        const [call] = await answered(v.namespace, s + 'desk', 'review', reviews, 1);
        desk.callId = call?.callId;
        desk.trace = await traced(desk.callId, v.namespace);
        assert.equal(desk.trace?.modelCalls, 0);
        desk.ok = true;
      } catch (e) {
        desk.failure = e.message.slice(0, 360);
        process.exitCode = 1;
      }
      save(desk);
      const outcome = await assessment;
      const reached = await answered(v.namespace, provider, 'suggestTest', earlier, 1);
      const analyst = { size: 'outage-analyst', provider, outcome, answers: reached.length };
      analyst.ok = outcome.startsWith('failed: ') && reached.length === 0;
      if (!analyst.ok) process.exitCode = 1;
      save(analyst);
    } finally {
      bind(provider);
    }
  } else {
    const id = live
      ? 'solutions/connections/campaign-analyst'
      : 'solutions/campaign-optimization/scripted-analyst';
    const binding = local(['contract', '-n', v.namespace, id, '-o', 'json']);
    assert(binding.verified);
    assert.deepEqual(
      binding.uses.slice().sort(),
      live ? ['cernanto/decision', 'cernanto/llm'] : [],
      'Unexpected analyst grants',
    );
    if (live) {
      const name = JSON.parse(local(['config', 'cernanto/assistant', 'default']));
      assert.equal(name, v.provider, 'Check the selected assistant before spending model quota');
      const source = readFileSync(
        new URL('../connections/campaign-analyst.cern.md', import.meta.url),
      );
      assert.equal(createHash('sha256').update(source).digest('hex'), binding.sourceHash);
    }
    const packet = JSON.parse(
      readFileSync(new URL('./trial-book/data/packet.json', import.meta.url)),
    );
    const early = '2026-10-08T07:14:59+02:00';
    const known = packet.notes
      .filter((n) => Date.parse(n.published) <= Date.parse(early))
      .map((n) => n.id);
    assert.deepEqual(known, ['P17']);
    save({
      size: 'early',
      cutoff: early,
      completeThrough: '2026-10-03',
      known,
      series: null,
      ok: true,
      calls: 0,
    });
    const missing = {
      ...packet,
      complete: false,
      notes: packet.notes.filter((n) => n.id !== 'P18'),
    };
    for (const trial of live ? [packet] : [missing, packet]) {
      const before = await answeredIds(id, 'suggestTest');
      const row = {
        size: live ? 'live-advice' : 'scripted-advice',
        provider: id,
        version: binding.digest,
        complete: trial.complete,
        packetHash: digest(trial),
        ok: false,
      };
      try {
        const tick = performance.now();
        const answer = local(
          ['call', '-n', v.namespace, id, 'suggestTest', '--from', '-', '-q'],
          trial,
        );
        row.ms = performance.now() - tick;
        const seen = await answered(v.namespace, id, 'suggestTest', before, 1);
        assert.equal(seen.length, 1, 'The analyst trace is missing or ambiguous');
        row.callId = seen[0].callId;
        row.trace = trace(row.callId, v.namespace);
        row.answer = answer;
        const citations = [...answer.selected, ...answer.contrary];
        assert(
          citations.every((id) => trial.notes.some((p) => p.id === id)),
          'Unknown citation',
        );
        if (trial.complete)
          assert(answer.contrary.includes('P18'), 'The result did not flag the cancellation');
        else assert.equal(answer.disposition, 'insufficient_evidence');
        row.ok = true;
      } catch (e) {
        row.failure = e.message.slice(0, 260);
        process.exitCode = 1;
      }
      save(row);
    }
    if (!live) await findings(packet);
  }
  report(v.out);
}
