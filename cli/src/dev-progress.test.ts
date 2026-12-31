// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { channel } from 'node:diagnostics_channel';
import { test } from 'node:test';
import type { TestContext } from 'node:test';

import { DevProgress } from './dev-progress.js';

function fixture(t: TestContext, terminal: boolean, first = true) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let now = 0;
  const output: string[] = [];
  const progress = new DevProgress(first, {
    now: () => now,
    write: (s) => {
      output.push(s);
    },
    terminal,
    columns: () => 80,
  });
  t.after(() => {
    progress.pause();
  });
  return {
    progress,
    output,
    advance: (ms: number) => {
      now += ms;
      t.mock.timers.tick(ms);
    },
  };
}

test('a terminal animates one line, shows real counts and clears for warnings and input', (t) => {
  const { progress, output, advance } = fixture(t, true);
  progress.welcome('0.1.2');
  progress.begin('download', 8);
  const initial = output.at(-1);
  assert.match(initial ?? '', /Downloading platform packages \(0\/8\)/);
  advance(100);
  assert.notEqual(output.at(-1), initial);
  progress.update('download', 3, 8);
  advance(100);
  assert.match(output.at(-1) ?? '', /\(3\/8\).*0\.2s total/);
  progress.line('warning: test');
  assert.equal(output.at(-1), '\r\x1b[2Kwarning: test\n');
  advance(100);
  progress.pause();
  assert.equal(output.at(-1), '\r\x1b[2K');
  const before = output.length;
  advance(20_000);
  assert.equal(output.length, before);
  progress.resume();
  assert.match(output.at(-1) ?? '', /Waiting for the package registry \(3\/8\)/);
  progress.update('download', 8, 8);
  progress.begin('gateway');
  assert.match(output.join(''), /✓ Platform packages verified \(8\/8\) +20\.3s/);
  progress.fail();
  assert.match(output.at(-1) ?? '', /✗ Starting local services/);
  const ended = output.length;
  advance(15_000);
  assert.equal(output.length, ended);
});

test('plain logs are bounded and never claim success after a failed step', (t) => {
  const { progress, output, advance } = fixture(t, false);
  progress.begin('agents');
  progress.update('agents', 8, 10, 'compile, ui/vibe');
  advance(9000);
  assert.equal(output.length, 1);
  advance(1000);
  assert.match(
    output.at(-1) ?? '',
    /Waiting for platform agents \(8\/10\).*compile, ui\/vibe.*10\.0s/,
  );
  progress.fail();
  progress.update('agents', 10, 10);
  advance(30_000);
  assert.equal(output.length, 3);
  assert.doesNotMatch(output.join(''), /[\r\x1b]|✓|10\/10/);
});

test('repeat starts stay quiet and publish monotonic, non-sensitive stage timings', (t) => {
  const { progress, output, advance } = fixture(t, false, false);
  const entries: unknown[] = [];
  const events = channel('cernanto.dev.progress');
  const collect = (event: unknown) => {
    entries.push(event);
  };
  events.subscribe(collect);
  t.after(() => {
    events.unsubscribe(collect);
  });
  progress.begin('agents');
  advance(100);
  progress.update('agents', 1, 2, 'compile');
  advance(200);
  progress.update('agents', 2, 2);
  progress.begin('assistant');
  advance(500);
  progress.end('Private account');
  assert.deepEqual(output, []);
  assert.deepEqual(entries[1], {
    step: 'agents',
    status: 'progress',
    elapsedMs: 100,
    durationMs: 100,
    count: { completed: 1, total: 2 },
  });
  assert.deepEqual(entries.at(-1), {
    step: 'assistant',
    status: 'complete',
    elapsedMs: 800,
    durationMs: 500,
  });
  assert.doesNotMatch(JSON.stringify(entries), /compile|Private account/);
});
