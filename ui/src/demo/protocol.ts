// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { Observation, Fields, Variant } from './model.js';
export interface WorkerCall {
  id: string;
  fn: string;
  agent: string;
  origin: string;
  caller: string;
  namespace: string;
  args: unknown[];
  observations: Observation[];
  digest: string;
  program?: string;
  files: Record<string, Uint8Array>;
  config: Record<string, Fields>;
  composition: Record<string, string>;
  dependencies: string[];
  variant?: Variant;
  debug: boolean;
  service: boolean;
  replay: boolean;
}
export type Command =
  | { type: 'run'; run: WorkerCall }
  | { type: 'reply'; key: string; value?: unknown; error?: string }
  | { type: 'cancel'; id: string };
export type Notice = { id: string; observations: Observation[] } & (
  | { type: 'call'; target: string; fn: string; args: unknown[]; ordinal: number; key: string }
  | { type: 'snapshot' }
  | { type: 'log'; debug?: boolean; message: string; ordinal: number }
  | { type: 'done'; value?: unknown; error?: string }
);
