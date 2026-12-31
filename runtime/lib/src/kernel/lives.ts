// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The lives: an agent's life is one span of its deployment, from its
// first run to its delete, and everything the plane keeps for the agent
// (its journal, its traces, its totals) is kept under it, so a name used
// again after a delete is a new life and reads nothing of the old one.
// One record of the plane per name, `lives/<service>`, names the life
// that stands. Whoever needs the life of a name asks for it here and is
// answered the life the record names, or a new one made by an exclusive
// create of the record, the life's files made first (on a laptop), so of
// two that ask at once one makes it and the other is answered the same
// life. At a life's end the record stops naming it before anything else
// of it goes.

import { wallNowMs } from './clock.js';

import { freshUUID } from './entropy.js';
import { isLifeId, lifeKey, lifeOfRecord } from './store.js';
import type { Store } from './store.js';

/** How many times a life's record is read again when another writer
 * moved it under this one. */
const LIFE_ASKS = 20;

/** A fresh life's id: sixteen hex digits of the kernel's own
 * randomness, a word every store spells as it is. */
function freshLife(): string {
  return freshUUID().replaceAll('-', '').slice(0, 16);
}

/**
 * Answers the life the name's record names, making one when none
 * stands. With `ending`, a record that names one of those lives is
 * ended first, so the answer is never one of them: the install's ask
 * for an agent whose old lives wait on the list of lives to end.
 */
export async function lifeOf(
  handles: Store,
  service: string,
  ending?: string | readonly string[],
): Promise<string> {
  const key = lifeKey(service);
  const ended = new Set(ending === undefined ? [] : typeof ending === 'string' ? [ending] : ending);
  for (let ask = 1; ask <= LIFE_ASKS; ask += 1) {
    const read = await handles.records.read(key);
    const standing = lifeOfRecord(read.value);
    if (standing !== undefined && !ended.has(standing)) return standing;
    if (standing !== undefined) {
      await handles.records.write(key, null, read.value);
      continue;
    }
    const life = freshLife();
    // The life's files stand before its name's record names it: a
    // writer opens them and never makes them.
    await handles.beginLife(service, life);
    const wrote = await handles.records.write(
      key,
      JSON.stringify({ life, born: wallNowMs() }),
      read.value,
    );
    if (wrote.ok) return life;
    // Another asker made the record first: its life is the answer, and
    // the files made for this one go.
    await handles.removeLife(service, life).catch(() => false);
  }
  throw new Error(
    `the life of ${service} could not be read or made: its record moved ${String(LIFE_ASKS)} times under the ask`,
  );
}

/** The name's record stops naming a life: removed when it names that
 * one, left as it stands otherwise. */
async function unnameLife(handles: Store, service: string, life: string): Promise<void> {
  const key = lifeKey(service);
  for (let ask = 1; ask <= LIFE_ASKS; ask += 1) {
    const read = await handles.records.read(key);
    if (lifeOfRecord(read.value) !== life) return;
    const wrote = await handles.records.write(key, null, read.value);
    if (wrote.ok) return;
  }
  throw new Error(`the record of ${service} could not be ended: it moved under the ask`);
}

// Stop naming the old life first. A later deployment of the same
// agent keeps its own life throughout paged removal.
export async function endLife(handles: Store, service: string, life: string): Promise<boolean> {
  if (!isLifeId(life)) throw new Error(`"${String(life)}" names no life`);
  await unnameLife(handles, service, life);
  return handles.removeLife(service, life);
}
