// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The logs on a laptop: each life's in the SQLite file of its own,
// `<root>/journals/<service>.<life>.sqlite`, the service being the
// agent the life is of, which the store is told with the life and
// reads out of no log's name, opened in write-ahead mode with every commit
// synced, so an agent's appends wait on its own file alone. The file is
// made at the life's birth and removed at its end: a writer opens it
// and never makes it, so a write under a life that ended fails as the
// life's end, and a read of it finds nothing. The file holds one table
// `(log, seq, type, text)` with the primary key on the pair, the head
// at `seq` 0; an append is one transaction (the head's conditions
// checked, the head's `last` moved, the row inserted), a truncation one
// transaction (the floor moved, the rows deleted). The head row and the
// primary key are the whole of the concurrency control.

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { idInAFileName } from '../../../language/naming.js';
import { LifeEnded, LogRefusal } from '../../store.js';
import type { CapturedHead, LogHead, LogRow, LogType, Logs } from '../../store.js';
import { JournalDatabase, NoSuchFile } from './database.js';

/** The ending of a life's journal file. */
const JOURNAL_FILE = '.sqlite';

/** An agent's name in the name of a life's file: its spelling, bounded
 * as every name made from an id is (`boundedName`), under the mark `~`,
 * which no spelling holds. The store is told whose life it opens, and
 * reads an agent's name back out of no file's name.
 * @example serviceInAFileName('staging/desk/router'); // 'staging%2fdesk%2frouter'
 */
export function serviceInAFileName(service: string): string {
  return idInAFileName(service);
}

/** The file name a life's logs (or its traces) lie in:
 * `<service>.<life>.sqlite`, the service as a life's file names it. */
export function lifeFileName(service: string, life: string): string {
  return `${serviceInAFileName(service)}.${life}${JOURNAL_FILE}`;
}

/** A step of the database as a promise: what it throws (a refusal, the
 * database's own trouble) is a rejection, as the seam's callers await. */
function settled<T>(step: () => T): Promise<T> {
  try {
    return Promise.resolve(step());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

export class SqliteLogs implements Logs {
  private readonly folder: string;
  private readonly service: string;
  private readonly life: string;
  private held: JournalDatabase | undefined;

  /** The logs of one agent's life under a folder: the life's one file
   * in it, one connection per process. */
  constructor(folder: string, service: string, life: string) {
    if (service === '') throw new Error(`the life ${life} names no agent`);
    this.folder = folder;
    this.service = service;
    this.life = life;
  }

  private path(): string {
    return join(this.folder, lifeFileName(this.service, this.life));
  }

  /** The file of an agent's life, opened at its first use and never
   * made: a life whose file is not there has ended. A file removed while
   * this process holds it open takes what is written into nothing; the
   * removal comes after the life's versions are gone. */
  private file(): JournalDatabase {
    if (this.held === undefined) {
      try {
        this.held = new JournalDatabase(this.path());
      } catch (error) {
        if (error instanceof NoSuchFile) throw new LifeEnded(this.service, this.life);
        throw error;
      }
    }
    return this.held;
  }

  /** The file of an agent's life when it is there: a read of a life that
   * ended finds nothing. */
  private existingFile(): JournalDatabase | undefined {
    if (!existsSync(this.path())) return undefined;
    try {
      return this.file();
    } catch (error) {
      if (error instanceof LifeEnded) return undefined;
      throw error;
    }
  }

  close(): Promise<void> {
    this.held?.close();
    this.held = undefined;
    return Promise.resolve();
  }

  head(log: string): Promise<LogHead | undefined> {
    return settled(() => this.existingFile()?.walHead(log));
  }

  issue(log: string): Promise<number> {
    return settled(() => this.file().walIssue(log));
  }

  own(log: string, attempt: string, launch: number): Promise<LogHead> {
    return settled(() => {
      const owned = this.file().walOwn(log, attempt, launch);
      if ('head' in owned) return owned.head;
      throw new LogRefusal(
        'grant',
        owned.refused === undefined
          ? `the log ${log} issued no grant: nothing owns it`
          : `the grant ${String(launch)} cannot take the log ${log}: its owner holds ${String(owned.refused.launch)} and ${String(owned.refused.issued)} were issued`,
        owned.refused,
      );
    });
  }

  append(
    log: string,
    attempt: string,
    seq: number,
    type: LogType,
    text: string,
    shape?: number,
  ): Promise<void> {
    return settled(() => {
      const refused = this.file().walAppend(log, attempt, seq, type, text, shape);
      if (refused === undefined) return;
      if (refused.refused === 'owner')
        throw new LogRefusal(
          'owner',
          `the log ${log} is owned by ${refused.head?.owner ?? 'nobody'}, not by ${attempt}`,
          refused.head,
        );
      throw new LogRefusal(
        'moved',
        `the log ${log} stands at ${String(refused.head?.last ?? 0)} (floor ${String(refused.head?.floor ?? 0)}), not at ${String(seq - 1)}`,
        refused.head,
      );
    });
  }

  scan(
    log: string,
    from: number,
    visit: (row: LogRow) => void,
    include?: (type: LogType) => boolean,
  ): Promise<LogHead | undefined> {
    return settled(() =>
      this.existingFile()?.walScan(
        log,
        from,
        include === undefined
          ? visit
          : (row) => {
              if (include(row.type)) visit(row);
            },
      ),
    );
  }

  async read(log: string, from: number): Promise<{ head: LogHead | undefined; rows: LogRow[] }> {
    const rows: LogRow[] = [];
    const head = await this.scan(log, from, (row) => rows.push(row));
    return { head, rows };
  }

  truncate(log: string, attempt: string, below: number): Promise<void> {
    return settled(() => {
      const refused = this.file().walTruncate(log, attempt, below);
      if (refused === undefined) return;
      throw new LogRefusal(
        'owner',
        `the log ${log} is owned by ${refused.head?.owner ?? 'nobody'}, not by ${attempt}`,
        refused.head,
      );
    });
  }

  retire(log: string, captured: CapturedHead): Promise<boolean> {
    return settled(() => this.existingFile()?.walRetire(log, captured) ?? false);
  }

  /** The logs under a prefix, read in this life's one file. */
  list(prefix: string): Promise<{ log: string; head: LogHead }[]> {
    return settled(() => this.existingFile()?.walList(prefix) ?? []);
  }
}
