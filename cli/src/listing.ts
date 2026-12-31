// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

/** The age word of a table: the largest single unit, `-` when
 * it never happened. Tables show age; `-o json` keeps the iso. */
export function age(iso: string | undefined, now: Date): string {
  if (iso === undefined) return '-';
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${String(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${String(minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${String(hours)}h`;
  return `${String(Math.floor(hours / 24))}d`;
}
