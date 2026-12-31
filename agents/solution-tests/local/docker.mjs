// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = import.meta.dirname;
export const state = join(homedir(), '.local', 'share', 'cernanto', 'solution-services');

export function prepareState() {
  mkdirSync(state, { recursive: true, mode: 0o700 });
  if (statSync(state).uid !== process.getuid()) throw new Error('Unexpected state directory owner');
  chmodSync(state, 0o700);
}

const context =
  process.env.DOCKER_CONTEXT ||
  execFileSync('docker', ['context', 'show'], { encoding: 'utf8' }).trim();
const endpoint = execFileSync(
  'docker',
  ['context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'],
  { encoding: 'utf8' },
).trim();
if (!endpoint.startsWith('unix://') || process.env.DOCKER_HOST)
  throw new Error('Use a local Docker context with DOCKER_HOST unset.');
export function docker(args, options = {}) {
  return execFileSync('docker', ['--context', context, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, SERVICE_STATE: state },
    ...options,
  });
}
