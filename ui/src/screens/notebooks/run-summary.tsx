// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { NotebookCell } from '@cernanto/package-format/browser';
import type { ReactNode } from 'react';
import { spoken } from '../../model/agent.js';
import { haltWords, isOpen } from '../../model/notebook.js';
import type { RunSnapshot } from '../../state/notebook-run.js';

const brief = (text: string, limit = 160) =>
  text.length > limit ? text.slice(0, limit - 1) + '…' : text;

// A compact notebook shows the same answers as the full trace. Bound both
// the work and the text even for long lists or deeply nested responses.
export function previewAnswer(value: unknown, depth = 0): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return brief(value, depth ? 96 : 240);
  if (value === null || typeof value === 'boolean' || typeof value === 'number')
    return String(value);
  if (typeof value !== 'object') return '';
  if (value instanceof Uint8Array) return String(value.byteLength) + ' bytes';
  if (depth >= 3) return '…';
  const list = Array.isArray(value);
  if (list && value.length === 1) return previewAnswer(value[0], depth + 1);
  const parts: string[] = [];
  for (const key in value) {
    if (!Object.hasOwn(value, key)) continue;
    if (parts.length === 8) {
      parts.push('…');
      break;
    }
    const item = previewAnswer((value as Record<string, unknown>)[key], depth + 1);
    parts.push(list ? item : brief(spoken(key), 45) + ' ' + item);
  }
  if (!parts.length) return list ? '[]' : '{}';
  return brief(parts.join(' · '), depth ? 192 : 500);
}

export function ReplySummary({
  cells,
  shot,
}: {
  cells: readonly NotebookCell[];
  shot: RunSnapshot;
}): ReactNode {
  const { run, all, step } = shot;
  if (!run) return null;
  const halted = step?.do === 'halt' ? step.place : undefined;
  const attempts = cells.flatMap(({ place }) => {
    const entry = run.attempts[String(place)];
    return entry && entry.id !== all?.previous[String(place)]?.id ? [entry] : [];
  });
  // A single-cell run ends its queue immediately. Do not compare its
  // result with neighboring cells that the user did not run this time.
  const latest = attempts.reduce((n, a) => Math.max(n, a.n ?? 0), 0);
  const current = all ? attempts : attempts.filter((a) => a.n === latest);
  const problem = current.find((a) => !isOpen(a) && a.state !== 'done');
  const failure = halted ?? problem?.place;
  if (failure !== undefined) {
    const attempt = run.attempts[String(failure)];
    const view = shot.views.get(failure);
    const reason =
      view?.error ??
      attempt?.error ??
      view?.compile?.error ??
      view?.compile?.answer?.issues.find((issue) => issue.severity === 'error')?.message ??
      (step?.do === 'halt' ? haltWords(step.why) : 'Check the cell before running it again.');
    return (
      <div
        data-run-summary=""
        role="alert"
        className="border-b bg-bad/10 px-4 py-3 text-sm text-bad"
      >
        <strong>Run stopped. </strong>
        {brief(reason)}
      </div>
    );
  }
  const rows = current.flatMap(({ state, place }) => {
    const call = shot.views.get(place)?.call;
    if (state !== 'done' || !call?.answered) return [];
    const value = previewAnswer(call.result);
    return value ? [{ label: spoken(call.fn), value }] : [];
  });
  const pending = current.filter(isOpen);
  const busy = pending.length > 0 || (all && step?.do !== 'done');
  if (busy) {
    const names = pending.map((a) => spoken(shot.views.get(a.place)?.call?.fn ?? a.kind));
    rows.push({ label: 'Running', value: names.join(', ') || 'Preparing the next cell…' });
  }
  if (!rows.length) return null;
  return (
    <section
      data-run-summary=""
      aria-label="Run summary"
      aria-live="polite"
      className="border-b border-l-4 border-l-accent bg-surface px-4 py-2.5 text-[14px] text-ink"
    >
      {rows.map(({ label, value }, i) => (
        <div className="flex flex-wrap items-baseline gap-x-3 py-0.5" key={i}>
          <span className="text-ink-secondary">{label}</span>
          <strong className="min-w-0 font-semibold [overflow-wrap:anywhere]">{value}</strong>
        </div>
      ))}
    </section>
  );
}
