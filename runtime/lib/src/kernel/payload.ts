// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { createHash } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

import { entryOf, rowOf } from './log.js';
import type { Entry, LogRecord } from './log.js';
import type { LogRow } from './store.js';

const LARGE_ANSWER = 64 * 1024;

function digest(text: string | Buffer): string {
  return createHash('sha256').update(text).digest('hex');
}

// Keep just the compressed bytes reachable from the entry. In particular
// the getter must not capture the row's wire text or an expanded value.
function keepCompressed(data: object, bytes: Buffer): void {
  Object.defineProperty(data, 'answer', {
    enumerable: true,
    get: () => JSON.parse(inflateRawSync(bytes).toString('utf8')) as unknown,
  });
}

/** Self-contained WAL segments. A large observation introduces its bytes
 * in the very row that uses them. Later rows can only refer backwards,
 * never through a possible checkpoint cut. Only read() advances state,
 * including on the writer, after the append has been confirmed. */
export class JournalRows {
  private readonly answers = new Map<string, Buffer>();
  private readonly inline = new Map<string, Buffer>();

  /** A staged tail can share immutable bytes with the live segment. */
  fork(): JournalRows {
    const next = new JournalRows();
    for (const [hash, bytes] of this.answers) next.answers.set(hash, bytes);
    return next;
  }

  write(record: LogRecord): ReturnType<typeof rowOf> {
    if (
      record.type !== 'observed' ||
      record.data.kind !== 'lane' ||
      record.data.answer === undefined
    )
      return rowOf(record);
    const row = rowOf(record);
    if (row.text.length < LARGE_ANSWER) return row;
    const { answer, ...fields } = JSON.parse(row.text) as Record<string, unknown>;
    const text = JSON.stringify(answer);
    if (!text || text.length < LARGE_ANSWER) return row;
    const hash = digest(text);
    const payload = this.answers.has(hash)
      ? { hash }
      : { hash, deflate: deflateRawSync(text, { level: 1 }).toString('base64') };
    return { type: 'observed', text: JSON.stringify({ ...fields, payload }) };
  }

  read(row: LogRow): Entry {
    const entry = entryOf(row);
    if (entry.type === 'checkpoint started') {
      this.answers.clear();
      this.inline.clear();
    }
    if (entry.type !== 'observed') return entry;
    const data = entry.data as typeof entry.data & { payload?: { hash: string; deflate?: string } };
    if (data.payload === undefined) {
      // Inline answers are self-contained. Never let them introduce a
      // hash that a later writer could refer to across a restart.
      if (row.text.length >= LARGE_ANSWER && data.kind === 'lane' && data.answer !== undefined) {
        const text = JSON.stringify(data.answer);
        if (text.length >= LARGE_ANSWER) {
          const hash = digest(text);
          const bytes = this.inline.get(hash) ?? deflateRawSync(text, { level: 1 });
          this.inline.set(hash, bytes);
          keepCompressed(data, bytes);
        }
      }
      return entry;
    }
    const { hash, deflate } = data.payload;
    if (deflate !== undefined) {
      const bytes = Buffer.from(deflate, 'base64');
      if (digest(inflateRawSync(bytes)) !== hash)
        throw new Error(`corrupt journal answer at row ${String(row.seq)}`);
      this.answers.set(hash, bytes);
    }
    const bytes = this.answers.get(hash);
    if (!bytes) throw new Error(`missing journal answer at row ${String(row.seq)}`);
    keepCompressed(data, bytes);
    delete data.payload;
    return entry;
  }
}
