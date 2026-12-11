// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { readPackageBytes, readPackageFile } from '../api/queries.js';
import { fileStandings, MAX_FILE_BYTES, MAX_UPLOAD_BYTES, namedFiles } from '../model/files.js';
import type { PackageRecord, WaitingFile } from '../model/files.js';
import { MANIFEST, SOURCE, weightWord } from '../model/package.js';
import type { Scope } from '../model/source.js';
import {
  createDraft,
  currentDraft,
  currentDrafts,
  draftHeld,
  saveDraft,
  withFiles,
} from './drafts.js';
import { drawFileKey, dropBytes, keepBytes, readBytes } from './files.js';

// A SOURCE THAT IS TAKEN ELSEWHERE GOES WITH ITS FILES. A line of a
// source that names a file is worth nothing without the file behind it:
// a draft that names one and holds none waits at its Deploy. So what
// makes another draft name a file an agent already has, a duplicate of
// the agent, a file another agent is given, reads the file's bytes and
// lets them wait in that draft, as files chosen in the browser do.

/** An agent as far as its files are read: its source as it stands in
 * this browser, the files that wait for it, and the package it runs. */
export interface FilesOf {
  agentId: string;
  text: string;
  waiting: readonly WaitingFile[];
  /** The package the agent runs; none for one never deployed. */
  digest: string | undefined;
}

/**
 * The files behind a line of an agent's source, read into the browser
 * to wait in another draft: from where the browser keeps the ones that
 * wait, and from the package the agent runs.
 *
 * @param from - The agent whose line it is.
 * @param named - The line: its entry as written, and the part of the source it is in.
 * @param written - The path the other draft names the files by.
 * @returns What that draft holds of each file, its bytes kept under a key of its own.
 * @throws In words, where the line has no file behind it, where a file cannot be read, and where the files weigh more than a deploy takes.
 */
export async function takeFiles(
  from: FilesOf,
  named: { entry: string; scope: Scope },
  written: string,
): Promise<WaitingFile[]> {
  let record: PackageRecord | undefined;
  if (from.digest !== undefined) {
    record = (
      JSON.parse(await readPackageFile(from.digest, MANIFEST)) as { record?: PackageRecord }
    ).record;
  }
  const standing = fileStandings(from.text, from.agentId, from.waiting, record).find(
    (one) => one.named.entry === named.entry && one.named.scope === named.scope,
  );
  if (standing === undefined || standing.files.length === 0) {
    throw new Error(`${named.entry} of ${from.agentId} has no file behind it.`);
  }
  const weight = standing.files.reduce((sum, file) => sum + file.size, 0);
  const heavy = standing.files.find((file) => file.size > MAX_FILE_BYTES);
  if (heavy !== undefined || weight > MAX_UPLOAD_BYTES) {
    throw new Error(
      `${named.entry} weighs ${weightWord(weight)}: a deploy takes ${weightWord(heavy === undefined ? MAX_UPLOAD_BYTES : MAX_FILE_BYTES)} at most.`,
    );
  }
  const taken: WaitingFile[] = [];
  for (const file of standing.files) {
    const bytes =
      'waiting' in file.from
        ? await readBytes(file.from.waiting)
        : from.digest === undefined
          ? undefined
          : await readPackageBytes(from.digest, file.from.carried);
    if (bytes === undefined) {
      await dropBytes(taken.map((one) => one.key));
      throw new Error(`${named.entry}: a file of it could not be read.`);
    }
    const key = drawFileKey();
    await keepBytes(key, bytes);
    taken.push({
      key,
      scope: named.scope,
      written,
      rel: file.rel,
      name: file.name,
      size: file.size,
      type: bytes.type,
    });
  }
  return taken;
}

/** What a giving reads of a package: its record of the files it carries, and one file's bytes. */
export interface PackageReads {
  record: (digest: string) => Promise<PackageRecord | undefined>;
  bytes: (digest: string, inPackage: string) => Promise<Blob>;
}

const OF_THE_PLANE: PackageReads = {
  record: async (digest) =>
    (JSON.parse(await readPackageFile(digest, MANIFEST)) as { record?: PackageRecord }).record,
  bytes: readPackageBytes,
};

/** A file two drafts name, chosen in this browser for one of them. */
export interface SharedPlace {
  /** The file's place in the workspace, from its root. */
  place: string;
  /** The draft the reader chose the file for. */
  from: string;
  /** The drafts that would send the copy their package carries. */
  to: readonly string[];
}

/**
 * A FILE CHOSEN FOR ONE DRAFT IS GIVEN TO THE DRAFTS THAT NAME ITS
 * PLACE. Two drafts may name one place, and a deploy of both carries
 * one file there: the one the reader chose in this browser, over the
 * older copy the other's package carries. So that either draft sends
 * the same file alone later, the chosen one waits in the other draft
 * too, under a key of its own. A line's files are the line's whole:
 * where the line names a folder, the rest of the folder is read from
 * the package and waits beside the file that was given.
 *
 * @param shared - Each place, the draft its file was chosen for, and the drafts it is given to.
 * @param packageOf - The package an agent runs; none for one never deployed.
 * @param reads - What is read of a package; the plane's own where none is handed.
 * @returns What each draft was given, which waits in it from then on.
 * @throws In words, where a file cannot be read: nothing is given then, and no bytes are left kept.
 */
export async function giveShared(
  shared: readonly SharedPlace[],
  packageOf: (agentId: string) => string | undefined,
  reads: PackageReads = OF_THE_PLANE,
): Promise<Map<string, WaitingFile[]>> {
  const given = new Map<string, WaitingFile[]>();
  const kept: string[] = [];
  try {
    // The file of each place, read where the reader's choice waits.
    const chosen = new Map<string, Blob>();
    const places = new Map<string, Set<string>>();
    for (const one of shared) {
      const from = currentDraft(one.from);
      const waits = (
        from === undefined ? [] : fileStandings(from.text, from.id, from.files ?? [], undefined)
      )
        .flatMap((line) => line.files)
        .find((file) => file.place === one.place && 'waiting' in file.from);
      const bytes =
        waits !== undefined && 'waiting' in waits.from
          ? await readBytes(waits.from.waiting)
          : undefined;
      if (bytes === undefined) {
        throw new Error(
          `${one.place}: this browser no longer keeps the file chosen for it. Choose it again.`,
        );
      }
      chosen.set(one.place, bytes);
      for (const id of one.to) {
        const named = places.get(id);
        if (named === undefined) places.set(id, new Set([one.place]));
        else named.add(one.place);
      }
    }
    for (const [id, named] of places) {
      const draft = currentDraft(id);
      if (draft === undefined) continue;
      const base = packageOf(id);
      const record = base === undefined ? undefined : await reads.record(base);
      const taken: WaitingFile[] = [];
      for (const line of fileStandings(draft.text, draft.id, draft.files ?? [], record)) {
        // A line that already holds files chosen in this browser is the reader's own choice.
        if (line.standing !== 'carried') continue;
        if (!line.files.some((file) => named.has(file.place))) continue;
        for (const file of line.files) {
          const bytes = named.has(file.place)
            ? chosen.get(file.place)
            : base !== undefined && 'carried' in file.from
              ? await reads.bytes(base, file.from.carried)
              : undefined;
          if (bytes === undefined) {
            throw new Error(`${line.named.entry} of ${id}: a file of it could not be read.`);
          }
          const key = drawFileKey();
          await keepBytes(key, bytes);
          kept.push(key);
          taken.push({
            key,
            scope: line.named.scope,
            written: line.named.written,
            rel: file.rel,
            name: file.name,
            size: bytes.size,
            type: bytes.type,
          });
        }
      }
      if (taken.length > 0) given.set(id, taken);
    }
  } catch (error) {
    await dropBytes(kept);
    throw error;
  }
  // Every file was read: each draft that still stands is given its own.
  for (const [id, taken] of [...given]) {
    const stands = currentDraft(id);
    if (stands === undefined || stands.discarded !== undefined) {
      await dropBytes(taken.map((file) => file.key));
      given.delete(id);
      continue;
    }
    saveDraft(withFiles(stands, [...(stands.files ?? []), ...taken]));
  }
  return given;
}

/**
 * Makes a draft like an agent: the same source, AND THE FILES THE
 * SOURCE NAMES, under the first free id of the agent's own name. The
 * duplicate stands in its agent's folder, so its entries name the same
 * places: the two agents then grant one file, and a deploy of both
 * sends it once.
 *
 * @param options.digest - The package the agent runs; none for a draft never deployed.
 * @param options.occupied - Whether an agent of the plane stands under an id.
 * @returns The id the duplicate was made under.
 * @throws In words, where the source or a file it names cannot be read, where the files weigh more than a deploy takes, and where no id could be had.
 * @example await duplicateAgent({ agentId: 'desk/helpdesk', digest, occupied }); // 'desk/helpdesk-2'
 */
export async function duplicateAgent(options: {
  agentId: string;
  digest: string | undefined;
  occupied: (agentId: string) => boolean;
}): Promise<string> {
  const { agentId, digest, occupied } = options;
  const draft = currentDraft(agentId);
  const text =
    draft?.text ?? (digest === undefined ? undefined : await readPackageFile(digest, SOURCE));
  if (text === undefined) throw new Error(`The source of ${agentId} could not be read.`);
  const from: FilesOf = { agentId, text, waiting: draft?.files ?? [], digest };
  const files: WaitingFile[] = [];
  try {
    for (const named of namedFiles(text, agentId)) {
      files.push(...(await takeFiles(from, named, named.written)));
    }
  } catch (error) {
    await dropBytes(files.map((file) => file.key));
    throw new Error(
      `${error instanceof Error ? error.message : String(error)} No duplicate was made.`,
    );
  }
  for (let n = 2; n < 200; n += 1) {
    const id = `${agentId}-${String(n)}`;
    if (occupied(id) || draftHeld(currentDrafts(), id)) continue;
    const made = withFiles({ id, text, updatedAt: new Date().toISOString() }, files);
    if (await createDraft(made)) return id;
  }
  await dropBytes(files.map((file) => file.key));
  throw new Error(`No id could be had for a duplicate of ${agentId}.`);
}
