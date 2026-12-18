// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crashWords } from './crash.js';

test('a crash names the version and copy that recovered and the time the plane measured', () => {
  assert.equal(
    crashWords({ agentId: 'ops/desk', namespace: 'demo', version: 7, copy: 0, elapsedMs: 810 }),
    'ops/desk crashed. A new process is ready on version 7 (copy 0, 810 ms).\n',
  );
});
