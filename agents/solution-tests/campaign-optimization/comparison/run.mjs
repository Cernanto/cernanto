// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import {
  copyFileSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
  realpathSync,
  existsSync,
} from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { readCernPackage } from '../../../../format/dist/index.js';
import { experiment, generate, fixture, inputForReference } from './fixtures.mjs';

const home = resolve(import.meta.dirname, '../../../solutions/campaign-optimization/comparison');
const ref = join(import.meta.dirname, '../reference/portfolio/check.mjs');
const data = (name) => JSON.parse(readFileSync(join(home, name), 'utf8'));
const s = 'solutions/campaign-optimization/';
const hash = (x) => createHash('sha256').update(x).digest('hex');

/** Run the three verified versions in one new local namespace, using only frozen synthetic data. */
export function compare(name, out, { local, replay }) {
  assert.match(
    name ?? '',
    /^campaign-trial-[a-z0-9-]{1,32}$/,
    'Choose a new namespace named campaign-trial-SUFFIX',
  );
  assert.ok(out, 'Choose a new --out directory outside Git');
  const dir = resolve(out);
  for (let p = realpathSync(dirname(dir)); ; p = dirname(p)) {
    assert(!existsSync(join(p, '.git')), 'Write results outside the repository');
    if (p === dirname(p)) break;
  }
  mkdirSync(dir, { mode: 0o700 });
  const archived = data('experiment.json');
  const versions = ['B', 'E', 'STOP'];
  const costs = data('measurements.json').compile;
  const save = (k, v) =>
    writeFileSync(join(dir, k + '.json'), JSON.stringify(v, null, 2) + '\n', { mode: 0o600 });
  const trials = JSON.parse(execFileSync(process.execPath, [ref, '--inputs']));
  const manifest = {
    name,
    experiment: 'EXP-19',
    source: 'synthetic',
    versions: {},
    inputs: {},
    compileAtRecording: costs,
    requested: versions,
    completed: [],
    calls: [],
    errors: [],
    result: 'incomplete',
  };
  const temp = mkdtempDisposableSync(join(tmpdir(), 'campaign-lab-'));
  const command = (...args) =>
    execFileSync(
      process.execPath,
      [resolve(home, '../../../../cli/dist/main.js'), '--context', 'local', ...args],
      { cwd: temp.path, encoding: 'utf8', timeout: 160000, stdio: ['ignore', 'pipe', 'pipe'] },
    );
  const workspace = join(temp.path, s);
  const projections = [];
  const scale = {};
  let created = false;
  try {
    mkdirSync(join(workspace, '.cern'), { recursive: true });
    mkdirSync(join(workspace, 'replay/data'), { recursive: true });
    writeFileSync(join(temp.path, 'cernanto.json'), '{"version":1}\n');
    for (const f of ['.cern/replay.cern', 'replay.cern.md', 'replay/data/venues.json'])
      copyFileSync(join(home, '..', f), join(workspace, f));
    command('namespace', 'create', name);
    created = true;
    for (const v of versions) {
      const bytes =
        v === 'B'
          ? readFileSync(join(home, '../.cern/policy.cern'))
          : gunzipSync(readFileSync(join(home, 'versions', v + '.cern.gz')));
      const { source, manifest: m } = readCernPackage(bytes);
      assert(m.provenance.verified && m.type === 'module' && m.name === s + 'policy');
      assert.deepEqual(Object.keys(m.uses), []);
      assert.equal(hash(source), archived.meta[v].sourceHash);
      writeFileSync(join(workspace, 'policy.cern.md'), source);
      writeFileSync(join(workspace, '.cern/policy.cern'), bytes);
      command('deploy', '-n', name, '--no-ask', '-q', s + 'policy', s + 'replay');
      assert.equal(
        hash(readFileSync(join(workspace, '.cern/policy.cern'))),
        hash(bytes),
        'The package was rebuilt',
      );
      const contract = (k) => local(['contract', '-n', name, s + k, '-o', 'json']);
      const policy = contract('policy'),
        batch = contract('replay');
      assert(policy.verified && batch.verified);
      assert.equal(policy.sourceHash, m.sourceHash);
      assert.equal(batch.sourceHash, hash(readFileSync(join(home, '../replay.cern.md'))));
      assert.deepEqual(policy.uses, []);
      assert.deepEqual(batch.uses, [s + 'policy']);
      assert.equal(batch.composition[s + 'policy'], policy.digest);
      const identity = {
        namespace: name,
        source: m.sourceHash,
        policyDigest: policy.digest,
        replayDigest: batch.digest,
      };
      manifest.versions[v] = identity;
      const run = (key, pool) => {
        const checksum = hash(JSON.stringify(pool));
        if (manifest.inputs[key]) assert.equal(manifest.inputs[key], checksum);
        else {
          manifest.inputs[key] = checksum;
          save('input-' + key, pool);
        }
        const response = replay(pool, identity);
        save(v + '-' + key, response);
        manifest.calls.push({ v, key, id: response.callId });
        return response.result;
      };
      const allocation = run('procedure', fixture('STOP'));
      assert.equal(
        allocation.decisions.find((c) => c.id === 'NORTH').targetCents,
        v === 'STOP' ? 8000 : 8800,
      );
      if (v !== 'STOP') {
        for (const variation of [false, true]) {
          const key = variation ? 'sensitivity' : 'scale';
          const pool = generate(1000, { variation });
          const forward = run(key, pool);
          pool.campaigns.reverse();
          assert.deepEqual(run(key + '-reversed', pool), forward);
          assert.equal(forward.proposedCents, 10000000);
          const rows = new Map(forward.decisions.map((row) => [row.id, row]));
          assert.equal(rows.size, 1000);
          for (let i = 0; i < 1000; i++) {
            const digit = i % 10,
              code = 'C' + String(i).padStart(4, '0');
            const promotion = variation && i === 0;
            const up =
              v === 'B'
                ? digit < 2
                : promotion || ((digit === 2 || digit === 3) && !(variation && i === 993));
            const down = digit === 5 || digit === 6;
            const eligible = digit <= 4 && (v === 'B' || digit >= 2 || promotion);
            const action = up
              ? 'raise'
              : down
                ? 'lower'
                : digit === 9
                  ? 'hold'
                  : eligible
                    ? 'defer'
                    : 'keep';
            const reason = up
              ? 'selected'
              : digit === 9
                ? 'frozen'
                : eligible
                  ? 'capacity'
                  : 'performance';
            const record = rows.get(code);
            assert.deepEqual(
              [record.action, record.reason, record.targetCents],
              [action, reason, up ? 11000 : down ? 9000 : 10000],
              v + ' ' + key + ' ' + code,
            );
          }
          if (variation) {
            if (v === 'B') scale.control = rows;
            else {
              const overlapping = forward.decisions.filter(
                (row) => row.action === 'raise' && scale.control.get(row.id).action === 'raise',
              );
              assert.deepEqual(
                overlapping.map((row) => row.id),
                ['C0000'],
              );
              assert.equal(
                forward.decisions.filter(
                  (row) => row.targetCents !== scale.control.get(row.id).targetCents,
                ).length,
                398,
              );
            }
          } else scale[v] = forward.decisions;
        }
        for (let i = 1; i <= 6; i++) {
          const choice = run('E' + i, experiment(i)).decisions[0];
          assert.equal(
            choice.targetCents,
            archived.scenarios.compareProgram[i - 1][v === 'B' ? 'base' : 'after'],
          );
          if (v === 'B')
            assert.equal(
              run('P650-' + i, experiment(i, 'P650')).decisions[0].targetCents,
              archived.scenarios.compareSetting[i - 1].after,
            );
        }
        for (const t of trials.filter((item) => item.program === v)) {
          const result = run('reference-' + t.run, inputForReference(t.input));
          const decisions = result.decisions.map(({ id, budgetId, reason, increaseCents }) => ({
            id,
            budgetId,
            reason,
            increaseCents,
          }));
          for (const id of result.missing)
            decisions.push({
              id,
              budgetId: id === 'NORTH' ? 'B-N' : 'B-R',
              reason: 'incomplete_pool',
              increaseCents: 0,
            });
          projections.push({ run: t.run, decisions });
        }
      }
      manifest.completed.push(v);
    }
    save('reference', projections);
    execFileSync(process.execPath, [ref, '--compare', join(dir, 'reference.json')]);
    const byId = new Map(scale.E.map((row) => [row.id, row]));
    const changes = scale.B.flatMap((old) => {
      const next = byId.get(old.id);
      return old.targetCents === next.targetCents
        ? []
        : [
            {
              id: old.id,
              before: old.targetCents,
              after: next.targetCents,
              from: old.reason,
              to: next.reason,
            },
          ];
    });
    assert.equal(changes.length, 400);
    save('changes', changes);
    manifest.result = 'passed';
    return {
      experiment: 'EXP-19',
      changed: changes.length,
      versions: manifest.versions,
      output: dir,
    };
  } catch (err) {
    manifest.errors.push(String(err.message).slice(0, 750));
    throw err;
  } finally {
    try {
      if (created) command('namespace', 'delete', name);
    } finally {
      save('manifest', manifest);
      temp.remove();
    }
  }
}
