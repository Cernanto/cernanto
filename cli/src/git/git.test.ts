// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CompileProgressResponse } from '../gateway/types.gen.js';
import { followCompile } from './git.js';

for (const status of ['done', 'running'] as const) {
  test(`git deploy waits for an outstanding ${status} poll and takes only completed progress`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    let finish!: (progress: CompileProgressResponse) => void;
    const pending = new Promise<CompileProgressResponse>((resolve) => {
      finish = resolve;
    });
    const calls: unknown[] = [];
    const final: CompileProgressResponse = {
      compileId: 'compile-1',
      callId: 'call',
      attemptId: 'last',
      status: 'done',
      steps: [],
    };
    const watcher = followCompile(
      {
        async compileProgress(id, options) {
          calls.push([id, options]);
          return calls.length === 1 ? pending : final;
        },
      },
      'compile-1',
    );
    t.mock.timers.tick(2000);
    const stopped = watcher.stop();
    assert.deepEqual(calls, [['compile-1', undefined]]);
    finish({ ...final, status });
    await stopped;
    assert.deepEqual(calls, [
      ['compile-1', undefined],
      ...(status === 'running' ? [['compile-1', undefined]] : []),
      ['compile-1', { take: true, call: 'call', attemptId: 'last' }],
    ]);
  });
}

test('git deploy asks the compiler to check a cancellation even when progress still says running', async () => {
  const calls: unknown[] = [];
  const progress: CompileProgressResponse = {
    compileId: 'compile-1',
    callId: 'cancelled',
    attemptId: 'claim',
    status: 'running',
    steps: [],
  };
  const watcher = followCompile(
    {
      compileProgress(id, options) {
        calls.push([id, options]);
        return Promise.resolve(progress);
      },
    },
    'compile-1',
  );
  await watcher.stop();
  assert.deepEqual(calls, [
    ['compile-1', undefined],
    ['compile-1', { take: true, call: 'cancelled', attemptId: 'claim' }],
  ]);
});
