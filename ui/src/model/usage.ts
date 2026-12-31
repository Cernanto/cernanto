// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { LsLine } from '../gateway/types.gen.js';

/** Sum only measured values. A missing reading is different from zero. */
function total(values: (number | undefined)[]): number | undefined {
  const known = values.filter((value) => value !== undefined);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : undefined;
}

/** An interface repeats the figures for its implementors. It can stand
 * alone, but adding it to other rows could count the same work twice.
 * Modules own their calls and AI usage. Their hosts own the memory. */
export function usageOf(rows: readonly LsLine[]) {
  const owners = rows.length === 1 ? rows : rows.filter((row) => row.type !== 'interface');
  const running = owners.filter((row) => row.type !== 'module');
  const measured = (key: 'memoryMi' | 'cpuMillicores') =>
    running.every((row) => row[key] !== undefined)
      ? total(running.map((row) => row[key]))
      : undefined;
  const active = total(
    owners.map((row) =>
      (row.copiesAsked ?? 0) > 0 && row.copiesAnswered === 0 ? undefined : row.incomingActive,
    ),
  );
  const partial = owners.some(
    (row) =>
      row.incomingActive === undefined ||
      (row.copiesAnswered ?? row.copiesAsked ?? 0) < (row.copiesAsked ?? 0),
  );
  const since = owners.flatMap((row) => (row.totalsSince ? [row.totalsSince] : [])).sort()[0];
  return {
    memoryMi: measured('memoryMi'),
    cpuMillicores: measured('cpuMillicores'),
    active,
    partial,
    inputTokens: total(owners.map((row) => row.inputTokens)),
    outputTokens: total(owners.map((row) => row.outputTokens)),
    costUsd: total(owners.map((row) => row.costUsd)),
    unpriced: owners.some(
      (row) =>
        row.costUsd === undefined && ((row.inputTokens ?? 0) > 0 || (row.outputTokens ?? 0) > 0),
    ),
    since,
    excludesInterfaces: rows.length > owners.length,
  };
}
