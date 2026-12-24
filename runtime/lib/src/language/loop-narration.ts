// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { wallNowIso } from '../kernel/clock.js';
import { runWithExecution, unrecordedActive } from '../kernel/execution.js';
import type { Execution } from '../kernel/execution.js';
import { emitTrace } from '../traces/trace.js';

// The same per-move budget as the module's file fallback. The log records
// use a separate range: consuming the ordinary counter in live work would
// change every subsequent linked call id on replay. Place orders the trace.
const MOVE_CHARACTERS = 16_000;
const FIRST_LINE = 2 ** 40;
const PER_MOVE = 2 ** 14;

/** A single caller owns the stream across tool calls and session changes.
 * The assistant writes the same stamped lines to its console and to the
 * module's file. Keep the latter as a fallback for a missed console event. */
export function loopNarration(
  owner: Execution,
): NonNullable<Execution['narration']> & { stop(): void } {
  const pending = new Map<string, number>();
  let active = true;
  let move = 0;
  let count = 0;
  let characters = 0;
  return {
    line(text) {
      if (!active || owner.owner?.signal.aborted || unrecordedActive()) return;
      characters += text.length;
      if (characters > MOVE_CHARACTERS) return;
      pending.set(text, (pending.get(text) ?? 0) + 1);
      const seq = FIRST_LINE + move * PER_MOVE + count++;
      runWithExecution(owner, () => {
        emitTrace({
          kind: 'log',
          level: 'info',
          agentId: owner.context.agentId,
          callId: owner.context.callId,
          at: wallNowIso(),
          seq,
          message: text,
        });
      });
    },
    remaining(value) {
      // Also advance past journaled moves, which produce no live output.
      move++;
      count = 0;
      characters = 0;
      if (!value || typeof value !== 'object' || !('lines' in value) || !Array.isArray(value.lines))
        return value;
      const { lines, ...rest } = value;
      const kept = lines.filter((line: unknown) => {
        if (typeof line !== 'string') return true;
        const n = pending.get(line);
        if (!n) return true;
        if (n === 1) pending.delete(line);
        else pending.set(line, n - 1);
        return false;
      });
      pending.clear();
      return kept.length ? { ...rest, lines: kept } : rest;
    },
    stop() {
      active = false;
      pending.clear();
    },
  };
}
