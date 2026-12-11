// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { readPackageBytes, readPackageFile } from '../api/queries.js';
import {
  fileStandings,
  filesTrouble,
  folderOfLine,
  inPackageOf,
  lineOf,
  MAX_UPLOAD_BYTES,
  namedFiles,
  placesOf,
  placeTroubleWords,
  sourceClaim,
} from '../model/files.js';
import type { PackageRecord, PlaceClaim, WaitingFile } from '../model/files.js';
import { MANIFEST, weightWord } from '../model/package.js';
import type { Uploads, WorkspaceUploads } from './compiles.js';
import { base64Of, readBytes } from './files.js';
import { sha256Hex } from './sha256.js';

// WHAT A DEPLOY SENDS IS WHAT WAS JUDGED. A compile takes the files a
// source names from what a deploy uploads, each at its place in a
// workspace, and a deploy carries one file at a place. Which file that
// is, where several lines name one place, is the files model's one
// rule (`placesOf`), the same that holds a deploy back before its
// press. The gathering asks it of the bytes it reads itself, sends what
// it says goes, and refuses in words what it says cannot: so nothing is
// sent that was not judged, whoever started the deploy and whatever
// changed since it was offered. THE SOURCES THAT GO ARE AMONG WHAT IS
// ASKED: each stands at a place of the workspace, and a file that a
// line names at that place is the source itself or cannot go.

/** One draft of a deploy, as far as its files are gathered. */
export interface WorkspaceMember {
  agentId: string;
  text: string;
  waiting: readonly WaitingFile[];
  /** The package the agent runs; none for an agent never deployed. */
  base: string | undefined;
}

/** What a gathering reads: a package's record and the files it carries,
 * and the bytes of a file chosen in this browser. */
export interface GatherReads {
  /** What the package under a digest says it holds. */
  record: (digest: string) => Promise<PackageRecord | undefined>;
  /** One file a package carries, by its name in the package. */
  carried: (digest: string, inPackage: string) => Promise<Blob>;
  /** The bytes this browser keeps under a key; nothing where it keeps none. */
  chosen: (key: string) => Promise<Blob | undefined>;
}

const OF_THIS_BROWSER: GatherReads = {
  record: async (digest) =>
    (JSON.parse(await readPackageFile(digest, MANIFEST)) as { record?: PackageRecord }).record,
  carried: readPackageBytes,
  chosen: readBytes,
};

/** A file a line would send, with where its bytes are read. */
interface Sent extends PlaceClaim {
  /** The entry of the line that names it, as its source writes it. */
  entry: string;
  /** The name the agent's package carries the file under; none for a source. */
  inPackage: string | undefined;
  /** The key of a file chosen in this browser; nothing for a copy a package carries. */
  key: string | undefined;
  /** The package that carries the copy; nothing for a chosen file. */
  base: string | undefined;
}

/**
 * Gathers the files the drafts of one deploy name, as ONE SET OF
 * PLACES. A place goes once, with the one file the rule of a place
 * gives it: the same bytes named twice, or the file the reader chose
 * over the copy a package carries. A CHOSEN FILE IS SAID TO HAVE GONE
 * ONLY WHERE ITS OWN BYTES WENT, since it waits no more once its agent
 * ships; and each agent is told what its package is to carry, by which
 * a deploy that ended is known to have shipped it.
 *
 * @param members - The drafts that go together; one, for a deploy of one agent.
 * @param reads - What is read of a package and of the browser; the page's own where none is handed.
 * @returns Each place's bytes, the sources' own left to whoever sends them; for each agent the keys of the files chosen in the browser that went up for it; for each agent what its package is to carry, each file's name in the package to its hash; and for each agent the folders of its package that go up whole.
 * @throws In words, before anything is sent: where a line has no file behind it, where the browser no longer keeps a chosen file, where a place is named with files that cannot both go, where a folder cannot go as its line holds it, and where the files weigh more together than a deploy takes.
 */
export async function gatherWorkspace(
  members: readonly WorkspaceMember[],
  reads: GatherReads = OF_THIS_BROWSER,
): Promise<WorkspaceUploads> {
  const several = members.length > 1;
  const claims: Sent[] = [];
  const read = new Map<string, Blob>();
  const foldersBy: Record<string, string[]> = {};
  for (const member of members) {
    // The source goes with its draft, at the place its id names.
    const text = new TextEncoder().encode(member.text);
    claims.push({
      ...sourceClaim(member.agentId, { sha256: sha256Hex(text), size: text.length }),
      entry: `the source of ${member.agentId}`,
      inPackage: undefined,
      key: undefined,
      base: undefined,
    });
    // What a package carries is asked only of a source that names a file.
    if (namedFiles(member.text, member.agentId).length === 0) continue;
    const { base } = member;
    const record = base === undefined ? undefined : await reads.record(base);
    const standings = fileStandings(member.text, member.agentId, member.waiting, record);
    const trouble = filesTrouble(standings);
    if (trouble !== undefined) throw new Error(several ? `${member.agentId}: ${trouble}` : trouble);
    for (const line of standings) {
      const folder = folderOfLine(line);
      // A folder goes up whole: its package is to carry nothing more in it.
      if (folder !== undefined) {
        (foldersBy[member.agentId] ??= []).push(`${inPackageOf(line.named, '')}/`);
      }
      const named = { line: lineOf(line.named), folder };
      for (const file of line.files) {
        const from = file.from;
        if ('waiting' in from) {
          const bytes = await reads.chosen(from.waiting);
          if (bytes === undefined) {
            throw new Error(
              `${line.named.entry}: this browser no longer keeps the file chosen for it. Choose it again.`,
            );
          }
          read.set(from.waiting, bytes);
          claims.push({
            ...named,
            draft: member.agentId,
            place: file.place,
            size: bytes.size,
            sha256: sha256Hex(new Uint8Array(await bytes.arrayBuffer())),
            chosen: true,
            entry: line.named.entry,
            inPackage: inPackageOf(line.named, file.rel),
            key: from.waiting,
            base: undefined,
          });
        } else {
          claims.push({
            ...named,
            draft: member.agentId,
            place: file.place,
            size: file.size,
            sha256: record?.[from.carried]?.sha256,
            chosen: false,
            entry: line.named.entry,
            inPackage: from.carried,
            key: undefined,
            base,
          });
        }
      }
    }
  }
  const places = placesOf(claims);
  for (const told of places) {
    if (!('trouble' in told)) continue;
    const owners = [...new Set(told.claims.map((claim) => claim.draft))].sort();
    throw new Error(placeTroubleWords(told.place, told.trouble, owners));
  }
  const weight = places.reduce(
    (sum, told) => sum + ('goes' in told && told.goes.source !== true ? told.goes.size : 0),
    0,
  );
  if (weight > MAX_UPLOAD_BYTES) {
    throw new Error(
      `The files ${several ? 'these sources name' : 'this source names'} weigh more than ${weightWord(MAX_UPLOAD_BYTES)} together, which is all a deploy takes.`,
    );
  }
  const files: Record<string, string> = {};
  const sentBy: Record<string, string[]> = {};
  const carriesBy: Record<string, Record<string, string>> = {};
  for (const told of places) {
    if (!('goes' in told)) continue;
    const { goes } = told;
    // A source is sent by whoever sends the deploy, with its own draft.
    if (goes.source !== true) {
      const bytes =
        goes.key !== undefined
          ? read.get(goes.key)
          : goes.base === undefined || goes.inPackage === undefined
            ? undefined
            : await reads.carried(goes.base, goes.inPackage);
      if (bytes === undefined) throw new Error(`${goes.entry}: its file could not be read.`);
      files[told.place] = await base64Of(bytes);
    }
    for (const claim of told.claims) {
      // Every chosen file of the place is the bytes that went: two that
      // differ cannot both go, and the place would have gone nowhere.
      if (claim.key !== undefined) (sentBy[claim.draft] ??= []).push(claim.key);
      // The line's own package carries what went at its place.
      if (goes.sha256 !== undefined && claim.inPackage !== undefined) {
        (carriesBy[claim.draft] ??= {})[claim.inPackage] = goes.sha256;
      }
    }
  }
  return { files, sentBy, carriesBy, foldersBy };
}

/**
 * Gathers the files one source names, as a deploy of that one agent
 * sends them: the gathering of a deploy of several, for one.
 *
 * @param options.base - The package the agent runs; none for an agent never deployed.
 * @param options.waiting - The files chosen in this browser that wait for the deploy.
 * @param options.reads - What is read of a package and of the browser; the page's own where none is handed.
 * @throws In words, as the gathering of several does.
 */
export async function gatherUploads(options: {
  agentId: string;
  text: string;
  waiting: readonly WaitingFile[];
  base: string | undefined;
  reads?: GatherReads;
}): Promise<Uploads> {
  const { agentId, text, waiting, base, reads } = options;
  const { files, sentBy } = await gatherWorkspace([{ agentId, text, waiting, base }], reads);
  return { files, sent: sentBy[agentId] ?? [] };
}
