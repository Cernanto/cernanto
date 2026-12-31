// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { parseNotebook, withTextCell } from '@cernanto/package-format/browser';
import type { SheetCell } from '@cernanto/package-format/browser';

const boundary = '<!-- notebook: cell -->';
// A merged code cell remains a regular fenced list of CLI commands. The
// presentation hint lets the editor run them together while keeping each
// result, trace, cancellation handle and recovery record independent.
const fence = '```';
const group = fence + '{.cernanto-group}';

/** Inclusive sheet positions of a merged code cell. */
export function mergedRange(
  text: string,
  sheet: readonly SheetCell[],
  index: number,
): [number, number] {
  const cell = sheet[index];
  if (cell?.kind !== 'cell' || cell.alone || text.split('\n')[cell.block.line - 1] !== group)
    return [index, index];
  const same = (other?: SheetCell) =>
    other?.kind === 'cell' && other.block.line === cell.block.line;
  let first = index,
    last = index;
  while (same(sheet[first - 1])) first--;
  while (same(sheet[last + 1])) last++;
  return [first, last];
}

/** Join like cells. Never swallow unrelated lines, expected results,
 * background joins or the scope of an author’s manual action. */
export function mergeCells(
  text: string,
  sheet: readonly SheetCell[],
  first: number,
  last: number,
): string | undefined {
  const cells = sheet.slice(first, last + 1);
  const start = cells[0],
    end = cells.at(-1);
  if (!start || !end || cells.length < 2) return;
  const lines = text.split('\n');
  if (start.kind === 'text' && cells.every((cell) => cell.kind === 'text')) {
    for (let i = start.line - 1; i < end.endLine; i++) {
      if (lines[i]?.trim() === boundary) lines[i] = '';
    }
  } else if (start.kind === 'cell' && end.kind === 'cell') {
    if (
      !cells.every(
        (cell) =>
          cell.kind === 'cell' &&
          !cell.own &&
          !cell.waits &&
          cell.shown === undefined &&
          cell.prompted,
      )
    )
      return;
    // Keep the unselected commands on either side of the range in their
    // original blocks. Only plain delimiters and whitespace may disappear.
    let before = start.line - 1;
    let after = end.endLine;
    const opening = lines[start.block.line - 1];
    if (opening !== fence && opening !== group) return;
    const left = before === start.block.line ? [] : [fence, ''];
    const right = after + 1 === end.block.endLine ? [] : ['', fence];
    if (!left.length) before--;
    if (!right.length) after++;
    for (let i = 1; i < cells.length; i++) {
      const a = cells[i - 1],
        b = cells[i];
      if (
        !a ||
        !b ||
        lines
          .slice(a.endLine, b.line - 1)
          .some((line) => line.trim() && line !== fence && line !== group)
      )
        return;
    }
    const body = cells.flatMap((cell) => lines.slice(cell.line - 1, cell.endLine));
    lines.splice(before, after - before, ...left, group, ...body, fence, ...right);
  } else return;
  const next = lines.join('\n');
  const parsed = parseNotebook(next);
  if (
    parsed.error ||
    (start.kind === 'text' && parsed.sheet.length !== sheet.length - cells.length + 1)
  )
    return;
  return next;
}

/** Split a Markdown cell at the caret, or ungroup a merged code cell. */
export function splitCell(
  text: string,
  cell: SheetCell,
  words: string,
  at: number,
): string | undefined {
  if (cell.kind === 'cell') {
    const lines = text.split('\n');
    if (lines[cell.block.line - 1] !== group) return;
    lines[cell.block.line - 1] = fence;
    return lines.join('\n');
  }
  const left = words.slice(0, at).trimEnd();
  const right = words.slice(at).trimStart();
  if (!left || !right) return;
  const next = withTextCell(text, cell, [left, boundary, right].join('\n\n'));
  if (parseNotebook(next).sheet.length !== parseNotebook(text).sheet.length + 1) return;
  return next;
}
