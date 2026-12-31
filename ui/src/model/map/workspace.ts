// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  fileStandings,
  filesTrouble,
  folderOfLine,
  lineOf,
  MAX_UPLOAD_BYTES,
  namedFiles,
  ownPlacesTrouble,
  placesOf,
  placeTroubleWords,
  sourceClaim,
} from '../files.js';
import type { PackageRecord, PlaceClaim, WaitingFile } from '../files.js';
import { weightWord } from '../package.js';
import { circleThrough, circleWords } from './loops.js';

// THE DRAFTS OF ONE DEPLOY ARE ONE WORKSPACE. The Map deploys several
// drafts at once: one request that names every one of them, with one
// set of files and one graph among them. So they are checked as that,
// and not one by one. Each draft first passes its own checks, the ones
// its own Deploy makes. Then what a draft needs that is not deployed
// goes with it or it waits; the files of all the drafts are one set of
// places, where two drafts that name one place agree or both wait; and
// a circle among the sources is said before anything is sent.
//
// EVERY CHECK IS ASKED OF THE DRAFTS THAT STILL GO, AGAIN UNTIL NONE
// HOLDS ONE MORE. A check can make a draft wait, and a draft that waits
// changes what every check says of the rest: it may be what another
// needs, its file may be the one that stood over the two copies that
// two others carry, and its text is no part of what is compiled. So no
// check is made once and believed after it, and what goes at the end
// is a set the plane can take whole: each place has its one file, each
// folder goes as its line holds it, no draft stands on a circle, and
// none needs an agent that is neither deployed nor going with it.

/** A file a draft would send. */
export interface WorkspaceFile {
  /** Its place in the workspace, from the root. */
  place: string;
  /** What its bytes hash to; unknown while they were not read. */
  sha256: string | undefined;
  size: number;
  /** The reader chose it in this browser: it stands over the copy a package carries. */
  chosen: boolean;
  /** The line of the source that names it. */
  line: string;
  /** The place of the folder its line names, where the line names one. */
  folder?: string | undefined;
}

/** A draft's own source, as far as a deploy weighs it against the files: what its text hashes to, and its weight. */
export interface SourceRead {
  sha256: string;
  size: number;
}

/** What a draft's source names of files, once it was read. */
export interface DraftFiles {
  /** Why the files hold the draft's deploy, in words; nothing where every one is at hand. */
  wait: string | undefined;
  files: WorkspaceFile[];
}

/** What a draft's files are read with. */
export interface FileReaders {
  /** What the package under a digest says it holds. */
  record: (digest: string) => Promise<PackageRecord | undefined>;
  /** What the bytes this browser keeps under a key hash to; nothing where it keeps none. */
  hashOfChosen: (key: string) => Promise<string | undefined>;
}

/**
 * Reads what ONE draft's source names of files: how each line stands,
 * and what each file hashes to. EACH DRAFT IS READ BY ITSELF: a package
 * whose record cannot be read fails the reading of its own draft, which
 * then waits and says so, and of no other. A draft that names no file
 * asks nothing of any package.
 *
 * @param draft - The draft: its id, its source and the files chosen for it in this browser.
 * @param base - The package its agent runs; none for an agent never deployed.
 * @param readers - How a package's record and a chosen file's bytes are read.
 * @param source - What the draft's own source hashes to, where it is weighed against its files: a line may name a file at the source's own place.
 * @throws What the reading of the package's record failed with.
 */
export async function filesOfDraft(
  draft: { id: string; text: string; files?: readonly WaitingFile[] | undefined },
  base: string | undefined,
  readers: FileReaders,
  source?: SourceRead,
): Promise<DraftFiles> {
  if (namedFiles(draft.text, draft.id).length === 0) return { wait: undefined, files: [] };
  const record = base === undefined ? undefined : await readers.record(base);
  const standings = fileStandings(draft.text, draft.id, draft.files ?? [], record);
  let wait = filesTrouble(standings);
  const files: WorkspaceFile[] = [];
  for (const line of standings) {
    for (const file of line.files) {
      let sha256: string | undefined;
      if ('waiting' in file.from) {
        sha256 = await readers.hashOfChosen(file.from.waiting);
        if (sha256 === undefined) {
          wait ??=
            'The browser no longer has a file selected for this draft. Select it again before deploying.';
        }
      } else {
        sha256 = record?.[file.from.carried]?.sha256;
      }
      files.push({
        place: file.place,
        sha256,
        size: file.size,
        chosen: 'waiting' in file.from,
        line: lineOf(line.named),
        folder: folderOfLine(line),
      });
    }
  }
  // Two lines of the one source may name one place, its own and its
  // tests'; one may name the place of the source itself; and two may
  // hold one folder differently.
  const claims: PlaceClaim[] = files.map((file) => ({ ...file, draft: draft.id }));
  if (source !== undefined) claims.push(sourceClaim(draft.id, source));
  wait ??= ownPlacesTrouble(claims);
  return { wait, files };
}

/** Check whether drafts can be deployed together. */
export interface WorkspaceDraft {
  id: string;
  /** Why this draft can't be deployed on its own, if anything. */
  waits: string | undefined;
  /** What a compile reads it as depending on: the agents it uses, the
   * interfaces it implements and the agents its tests use. */
  needs: readonly string[];
  files: readonly WorkspaceFile[];
  /** Its own source, which goes with it: a file of the deploy at the place its id names. */
  source?: SourceRead | undefined;
}

/** A file one draft gives another: both name its place, and the reader chose it for one. */
export interface SharedFile {
  place: string;
  /** The draft the reader chose the file for. */
  from: string;
  /** The drafts that would send the copy their package carries. */
  to: string[];
}

/** Which drafts go, and why each other waits. */
export interface WorkspaceVerdict {
  /** The drafts that can go, in the order of their ids. */
  go: string[];
  /** Why each other draft waits, in words. */
  waits: Map<string, string>;
  /** Of those, the drafts that could go alone: what holds each is the
   * deploy together, and its own line says nothing of it. */
  together: Map<string, string>;
  /** The files that go once and are given to the drafts that name the same place. */
  shared: SharedFile[];
}

/**
 * Evaluate drafts as a batch so their order doesn't affect the result. The compiler sees the
 * selected drafts and the deployed versions of everything else. Ignore edits in blocked
 * drafts, including any dependencies those edits add or remove.
 *
 * Each check must examine the same set throughout a pass. Collect all the drafts it blocks,
 * then remove them together. Repeat the cycle, dependency and file checks until the set is
 * stable. Only then check the total size. If that excludes any drafts, repeat the earlier
 * checks with the smaller set.
 *
 * @param drafts - All drafts for this namespace in the browser.
 * @param unborn - Whether the ID belongs to a draft that has never been deployed.
 * @param needsOf - Dependencies of the current source, including draft changes.
 * @param name - Agent name to show in messages.
 * @param ranNeeds - Dependencies of the deployed version, or an empty list for a new agent.
 *   Defaults to needsOf when the caller supplies no separate lookup.
 */
export function workspaceOf(
  drafts: readonly WorkspaceDraft[],
  unborn: (agentId: string) => boolean,
  needsOf: (agentId: string) => readonly string[],
  name: (agentId: string) => string = (id) => id,
  ranNeeds: (agentId: string) => readonly string[] = needsOf,
): WorkspaceVerdict {
  const ids = new Set(drafts.map((draft) => draft.id));
  const waits = new Map<string, string>();
  for (const draft of drafts) if (draft.waits !== undefined) waits.set(draft.id, draft.waits);
  const going = (): WorkspaceDraft[] => drafts.filter((draft) => !waits.has(draft.id));
  /** Use draft dependencies only for agents included in this batch. */
  const needsNow = (id: string): readonly string[] =>
    ids.has(id) && !waits.has(id) ? needsOf(id) : ranNeeds(id);
  /** Block the reported drafts together and return whether any were newly blocked. */
  const hold = (held: ReadonlyMap<string, string>): boolean => {
    let moved = false;
    for (const [id, words] of held) {
      if (waits.has(id)) continue;
      waits.set(id, words);
      moved = true;
    }
    return moved;
  };

  // A CIRCLE AMONG THE SOURCES is one the compile refuses. EVERY DRAFT
  // THAT STANDS ON ONE WAITS, on whichever circle: each is asked of
  // itself, since a walk that begins at one draft and returns the first
  // circle it meets says nothing of a second circle, nor of the circle
  // the draft itself stands on where another is met on the way.
  const circles = (): Map<string, string> => {
    const held = new Map<string, string>();
    for (const draft of going()) {
      const circle = circleThrough(draft.id, needsNow);
      if (circle !== undefined) held.set(draft.id, circleWords(circle, name));
    }
    return held;
  };
  // WHAT A DRAFT NEEDS THAT IS NOT DEPLOYED GOES WITH IT, OR IT WAITS.
  const needy = (): Map<string, string> => {
    const held = new Map<string, string>();
    for (const draft of going()) {
      const need = draft.needs.find((id) => unborn(id) && waits.has(id));
      if (need === undefined) continue;
      held.set(
        draft.id,
        `Deploy ${name(need)} first. It's missing from the platform and isn't ready to deploy with this draft.`,
      );
    }
    return held;
  };
  // THE FILES ARE ONE SET OF PLACES, the sources among them, and a
  // deploy carries one file at a place: what goes at each is asked of
  // every claim of the drafts that still go, two lines of one draft
  // among them. A place, or a folder, that cannot go as its lines hold
  // it holds every draft that names it.
  const places = (): ReturnType<typeof placesOf<PlaceClaim>> =>
    placesOf(
      going().flatMap((draft): PlaceClaim[] => [
        ...draft.files.map((file) => ({ ...file, draft: draft.id })),
        ...(draft.source === undefined ? [] : [sourceClaim(draft.id, draft.source)]),
      ]),
    );
  const files = (): Map<string, string> => {
    const held = new Map<string, string>();
    for (const told of places()) {
      if (!('trouble' in told)) continue;
      // The drafts in the order of their ids: the words are the same however the drafts stand.
      const owners = [...new Set(told.claims.map((claim) => claim.draft))].sort();
      const words = placeTroubleWords(told.place, told.trouble, owners.map(name));
      for (const id of owners) if (!held.has(id)) held.set(id, words);
    }
    return held;
  };
  // Together the files weigh no more than a deploy takes: each place once.
  const heavy = (): Map<string, string> => {
    const held = new Map<string, string>();
    const weight = places().reduce(
      (sum, told) => sum + ('goes' in told && told.goes.source !== true ? told.goes.size : 0),
      0,
    );
    if (weight <= MAX_UPLOAD_BYTES) return held;
    const words = `These drafts use ${weightWord(weight)} of files in total. The limit per deployment is ${weightWord(MAX_UPLOAD_BYTES)}. Deploy the drafts separately.`;
    for (const draft of going()) if (draft.files.length > 0) held.set(draft.id, words);
    return held;
  };

  for (;;) {
    for (let moved = true; moved;) moved = hold(circles()) || hold(needy()) || hold(files());
    if (!hold(heavy())) break;
  }

  const go = going()
    .map((draft) => draft.id)
    .sort();
  // A file the reader chose for one draft is given to the drafts whose
  // package carries another copy at its place, as the set stands at its
  // end. A source is no file to give: it goes with its own draft.
  const shared: SharedFile[] = [];
  for (const told of places()) {
    if (!('goes' in told) || !told.goes.chosen || told.goes.source === true) continue;
    const choosers = new Set(told.claims.filter((one) => one.chosen).map((one) => one.draft));
    const to = [...new Set(told.over.map((one) => one.draft))].filter((id) => !choosers.has(id));
    if (to.length > 0) shared.push({ place: told.place, from: told.goes.draft, to });
  }
  const alone = new Set(drafts.filter((draft) => draft.waits === undefined).map((one) => one.id));
  return {
    go,
    waits,
    together: new Map([...waits].filter(([id]) => alone.has(id))),
    shared,
  };
}

/** The words on the Map's button that deploys the drafts. */
export function deployWord(go: number, drafts: number): string {
  if (go === 0) return `${String(drafts)} ${drafts === 1 ? 'draft waits' : 'drafts wait'}`;
  const count = go === drafts ? String(drafts) : `${String(go)} of ${String(drafts)}`;
  return `Deploy ${count} ${drafts === 1 ? 'draft' : 'drafts'}`;
}
