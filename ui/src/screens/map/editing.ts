// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { keys, readPackageFile } from '../../api/queries.js';
import {
  entryOf,
  leftWithNoLine,
  linesOfPicked,
  placeOf,
  withEntryAs,
  withoutEntry,
} from '../../model/files.js';
import type { Picked, WaitingFile } from '../../model/files.js';
import { circleOf, circleWords } from '../../model/map/loops.js';
import { idOfEntry, kindOfEntry, partOfHolder } from '../../model/map/picture.js';
import type { MapLine, MapThing, Picture, ThingPart } from '../../model/map/picture.js';
import { SOURCE, weightWord } from '../../model/package.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { grantRefusal } from '../../model/registry.js';
import {
  entriesNaming,
  labelEntries,
  newSource,
  titleFromId,
  withEntry,
  withEntryAt,
} from '../../model/source.js';
import type { LabelName, Scope } from '../../model/source.js';
import { dismissCompile } from '../../state/compiles.js';
import { takeFiles } from '../../state/copies.js';
import type { FilesOf } from '../../state/copies.js';
import {
  createDraft,
  currentDraft,
  currentDrafts,
  discardKept,
  draftHeld,
  dropDraft,
  freeId,
  putBackWhole,
  saveDraft,
  withFiles,
} from '../../state/drafts.js';
import type { Draft } from '../../state/drafts.js';
import { dropBytes, keepLines } from '../../state/files.js';

// EDITING ON THE PICTURE. Every change made on the picture is a draft
// of an agent's source, the same draft the Source tab keeps, written
// through the Source tab's own helpers: an act reads the source as the
// browser holds it at that moment, writes its text, and the picture is
// drawn again from the text that results. So what the picture shows
// after an act is what a deploy will send. The picture holds for each
// line the entry it was drawn from, and an edit goes to that entry,
// never to a block's id.
//
// WHAT HOLDS A + IS NAMED BY ONE ID: an agent's own block by the
// agent's id, and its tests by the id their block goes by. An act that
// adds reads from that id whose source it writes and on which label:
// what an agent uses, or what its tests use.

/** What the acts of the picture are made from. */
export interface EditingInput {
  picture: Picture;
  names: ReadonlyMap<string, string>;
  planeAgents: PlaneAgents;
  /** The package each agent runs. */
  packages: ReadonlyMap<string, string>;
  /** Says what kept an act from being made, in words, over the picture; nothing takes the words away. */
  say: (words: string | undefined) => void;
}

/** The acts of the picture. */
export interface Editing {
  /** Why a block cannot take a line pulled from an agent, or from its tests: `granted` where it is there already. */
  refusal: (from: string, block: string) => string | undefined;
  /** A pulled line was let go on a block. Answers whether something was changed. */
  connect: (from: string, block: string) => Promise<boolean>;
  /** An entry was picked in the field under a +: an agent's, or its tests'. */
  addEntry: (holder: string, entry: string) => Promise<boolean>;
  /** Files were chosen on the computer in the field under a +. */
  addFiles: (holder: string, picked: Picked) => Promise<boolean>;
  /** Names the document an agent implements: its address, or a file chosen on the computer. */
  implement: (owner: string, document: string | Picked) => Promise<boolean>;
  /** Has an agent's tests replace an agent it uses with a mock, or no more. */
  setMock: (owner: string, agentId: string, mocked: boolean) => Promise<boolean>;
  /** Takes a small thing's entry off its source. Answers whether something was changed. */
  removeThing: (thing: MapThing) => Promise<boolean>;
  /** Makes a new agent, and where an owner is named, the owner's use of it. Answers its id. */
  newAgent: (owner: string | undefined) => Promise<string | undefined>;
  /** Takes the entry behind a connection off its source: a line of the namespace's own picture, however the Map draws it. */
  removeLine: (line: MapLine) => Promise<void>;
  /** Puts back the entry of a connection that a draft took off, at its own place. */
  putBackLine: (line: MapLine) => Promise<void>;
  /** Discards a draft that was never deployed, so that it can be put back. */
  discard: (agentId: string) => void;
  /** Puts a discarded draft back, with the entries that named it: whole,
   * or not at all. Answers whether it was put back. */
  putBack: (agentId: string) => Promise<boolean>;
}

/** The source an agent runs and its package, as an act reads them. */
interface Ran {
  text: string;
  digest: string;
}

/** The label a small thing's entry stands on, and the part of the source it is in. */
function labelOf(part: ThingPart): { scope: Scope; label: 'Uses' | 'Implements' } {
  switch (part) {
    case 'uses':
      return { scope: 'source', label: 'Uses' };
    case 'tests':
      return { scope: 'tests', label: 'Uses' };
    case 'serves':
      return { scope: 'source', label: 'Implements' };
  }
}

/**
 * The acts of the picture, over the browser's drafts.
 *
 * @returns The acts; each reads the drafts as they stand when it is made.
 */
export function useEditing(input: EditingInput): Editing {
  const client = useQueryClient();
  const { picture, names, planeAgents, packages, say } = input;
  return useMemo((): Editing => {
    const nameOf = (id: string): string => names.get(id) ?? id;
    /**
     * The source an agent runs, with the package it is the source of.
     * THE TEXT IS READ UNDER THE PACKAGE IT IS PAIRED WITH, and under
     * nothing else: a draft is opened on a package and on that
     * package's own text, and it is by that pair that a deploy is held
     * back where the agent was deployed again meanwhile. The picture's
     * own reading of the sources goes by the agent, and while a newer
     * package's source is read it still tells the older one, so it is
     * never taken for this. A source never changes under its package,
     * so one that was read is at hand at once, and one that was not is
     * waited for. One that cannot be read is no source: the act that
     * asked says so, and changes nothing.
     */
    const ranOf = async (agentId: string): Promise<Ran | undefined> => {
      const digest = packages.get(agentId);
      if (digest === undefined) return undefined;
      const text = await client
        .query({
          queryKey: keys.packageFile(digest, SOURCE),
          queryFn: () => readPackageFile(digest, SOURCE),
          staleTime: Infinity,
        })
        .catch(() => undefined);
      return text === undefined ? undefined : { text, digest };
    };
    /**
     * Lays a change over an agent's source as the browser holds it
     * now: over its draft, or as the first change of the source it
     * runs. A change that leaves the source the agent runs, with no
     * file waiting, leaves no draft. THE FILES THAT WAITED FOR A LINE
     * THE CHANGE TOOK AWAY LEAVE WITH IT, whatever act made the change:
     * a line removed, a document that an address took the place of. It
     * is said here once, for every act of the picture, and no act keeps
     * a draft's files in step with its lines by itself.
     */
    const edit = async (
      agentId: string,
      change: (text: string) => string,
      files?: (waiting: readonly WaitingFile[]) => WaitingFile[],
    ): Promise<boolean> => {
      const unborn = !planeAgents.byId.has(agentId);
      const ran = unborn ? undefined : await ranOf(agentId);
      const now = currentDraft(agentId);
      if (now?.discarded !== undefined) return false;
      const stood = now?.text ?? ran?.text;
      if (stood === undefined) {
        say(`The source of ${agentId} could not be read: nothing was changed.`);
        return false;
      }
      const next = change(stood);
      const waiting = now?.files ?? [];
      const chosen = files === undefined ? waiting : files(waiting);
      const gone = leftWithNoLine(stood, next, agentId, chosen);
      const waits = gone.length === 0 ? chosen : chosen.filter((file) => !gone.includes(file));
      if (next === stood && waits === waiting) return false;
      if (gone.length > 0) void dropBytes(gone.map((file) => file.key));
      const updatedAt = new Date().toISOString();
      if (now !== undefined) {
        if (
          ran !== undefined &&
          next === ran.text &&
          waits.length === 0 &&
          now.base !== undefined
        ) {
          dropDraft(agentId);
        } else {
          saveDraft(withFiles({ ...now, text: next, updatedAt }, waits));
        }
        return true;
      }
      if (ran === undefined) return false;
      // The report of the deploy before it gives its room to the change.
      dismissCompile(agentId);
      saveDraft(
        withFiles(
          { id: agentId, text: next, base: ran.digest, baseText: ran.text, updatedAt },
          waits,
        ),
      );
      return true;
    };
    /** The source an agent stands as now: its draft's, or the one it runs. */
    const textOf = async (agentId: string): Promise<string | undefined> =>
      currentDraft(agentId)?.text ?? (await ranOf(agentId))?.text;

    const needsOf = (agentId: string): readonly string[] => picture.byId.get(agentId)?.needs ?? [];
    const usesOf = (agentId: string): string[] =>
      picture.lines
        .filter(
          (line) =>
            line.kind === 'uses' &&
            line.from === agentId &&
            (line.standing === 'plane' || line.standing === 'draft'),
        )
        .map((line) => line.to);

    /** Every small thing the picture draws, by its id. */
    const thingOf = (id: string): MapThing | undefined =>
      picture.agents
        .flatMap((agent) => [...agent.things, ...agent.testsThings, ...agent.documents])
        .find((one) => one.id === id);

    /** Why the tests of an agent cannot take a line pulled from them onto a block. */
    const testsRefusal = (owner: string, block: string): string | undefined => {
      const agent = picture.byId.get(owner);
      if (agent === undefined || agent.discarded) return 'granted';
      const target = picture.byId.get(block);
      if (target !== undefined) {
        if (block === owner)
          return 'The tests of an agent call it as it is: it is not granted to them.';
        if (target.discarded) return 'granted';
        const refused = grantRefusal(block, target.type, undefined, 'an agent');
        if (refused !== undefined) return refused;
        const used = picture.lines.some(
          (line) =>
            line.kind === 'tests' &&
            line.from === owner &&
            line.to === block &&
            (line.standing === 'plane' || line.standing === 'draft'),
        );
        if (used) return 'granted';
        // What an agent's tests use is read by a compile as the agent's own need.
        const circle = circleOf(owner, block, needsOf);
        return circle === undefined ? undefined : circleWords(circle, nameOf);
      }
      // A small thing of an agent's own, or of another's tests: the tests are given the same.
      const thing = thingOf(block);
      if (thing === undefined || thing.part === 'serves') return 'granted';
      if (thing.owner === owner && thing.part === 'tests') return 'granted';
      const held = agent.testsThings.some(
        (one) => one.kind === thing.kind && idOfEntry(one.entry) === idOfEntry(thing.entry),
      );
      return held ? 'granted' : undefined;
    };

    const refusal = (from: string, block: string): string | undefined => {
      const holder = partOfHolder(from);
      if (holder.part === 'tests') return testsRefusal(holder.agentId, block);
      const puller = picture.byId.get(from);
      if (puller === undefined || puller.discarded) return 'granted';
      const target = picture.byId.get(block);
      if (target !== undefined) {
        if (from === block) return 'An agent is not granted to itself.';
        if (target.discarded) return 'granted';
        if (puller.type === 'interface') {
          // The interface's own +: the agent it is pulled onto implements it.
          if (target.type === 'interface') {
            return `${nameOf(block)} is an interface, and an interface implements nothing.`;
          }
          if (target.type === 'worker') {
            return `${nameOf(block)} is a worker, and a worker is never granted.`;
          }
          const serves = picture.lines.some(
            (line) =>
              line.kind === 'serves' &&
              line.from === from &&
              line.to === block &&
              (line.standing === 'plane' || line.standing === 'draft'),
          );
          if (serves) return 'granted';
          const circle = circleOf(block, from, needsOf);
          return circle === undefined ? undefined : circleWords(circle, nameOf);
        }
        const refused = grantRefusal(block, target.type, undefined, 'an agent');
        if (refused !== undefined) return refused;
        if (usesOf(from).includes(block)) return 'granted';
        // The circle is asked of what a compile reads, never of the picture.
        const circle = circleOf(from, block, needsOf);
        return circle === undefined ? undefined : circleWords(circle, nameOf);
      }
      // The small block of a thing that is no agent: the puller is given the same.
      const thing = thingOf(block);
      if (thing === undefined || thing.part === 'serves') return 'granted';
      if (thing.owner === from && thing.part === 'uses') return 'granted';
      if (puller.type === 'interface') return 'An interface uses nothing.';
      const held = puller.things.some(
        (one) => one.kind === thing.kind && idOfEntry(one.entry) === idOfEntry(thing.entry),
      );
      return held ? 'granted' : undefined;
    };

    /** An agent as far as its files are read: its source as it stands here, and its package. */
    const filesOf = async (agentId: string): Promise<FilesOf> => {
      const ran = await ranOf(agentId);
      const draft = currentDraft(agentId);
      const text = draft?.text ?? ran?.text;
      if (text === undefined) throw new Error(`The source of ${agentId} could not be read.`);
      return { agentId, text, waiting: draft?.files ?? [], digest: ran?.digest };
    };

    /** Gives an agent, or its tests, the thing another agent uses. A
     * file or a folder is granted as the same file: its entry names the
     * one place, from the workspace's root where the two sources lie in
     * two folders, and its bytes go with it. */
    const grantThing = async (from: string, thing: MapThing, to: Scope): Promise<boolean> => {
      const { entry } = thing;
      if (thing.kind !== 'file') {
        return edit(from, (text) => withEntry(text, to, 'Uses', entry));
      }
      const written = entry.slice('file:'.length);
      const place = placeOf(thing.owner, written);
      if (place === undefined) {
        say(`${entry} names a place outside the workspace: it is not granted.`);
        return false;
      }
      const folder = written.endsWith('/') ? '/' : '';
      const same = placeOf(from, written) === place;
      const mine = same ? written : `/${place}${folder}`;
      try {
        const taken = await takeFiles(
          await filesOf(thing.owner),
          { entry, scope: labelOf(thing.part).scope },
          mine,
        );
        // They wait in the part of the source they are granted to.
        const files = taken.map((file) => ({ ...file, scope: to }));
        return await edit(
          from,
          (text) => withEntry(text, to, 'Uses', `file:${mine}`),
          (waiting) => [...waiting, ...files],
        );
      } catch (error) {
        say(error instanceof Error ? error.message : String(error));
        return false;
      }
    };

    const connect = async (from: string, block: string): Promise<boolean> => {
      if (refusal(from, block) !== undefined) return false;
      const holder = partOfHolder(from);
      if (holder.part === 'tests') {
        // A line pulled from an agent's tests: the tests use what it was let go on.
        if (picture.byId.has(block)) {
          return edit(holder.agentId, (text) => withEntry(text, 'tests', 'Uses', block));
        }
        const named = thingOf(block);
        return named === undefined ? false : grantThing(holder.agentId, named, 'tests');
      }
      const puller = picture.byId.get(from);
      if (puller === undefined) return false;
      if (picture.byId.has(block)) {
        return puller.type === 'interface'
          ? edit(block, (text) => withEntry(text, 'source', 'Implements', from))
          : edit(from, (text) => withEntry(text, 'source', 'Uses', block));
      }
      const thing = thingOf(block);
      return thing === undefined ? false : grantThing(from, thing, 'source');
    };

    const addEntry = async (holder: string, entry: string): Promise<boolean> => {
      const { agentId: owner, part } = partOfHolder(holder);
      const agent = picture.byId.get(owner);
      if (agent === undefined) return false;
      if (part === 'tests') {
        if (kindOfEntry(entry) === 'agent') {
          const why = refusal(holder, idOfEntry(entry));
          if (why !== undefined && picture.byId.has(idOfEntry(entry))) return false;
        }
        return edit(owner, (text) => withEntry(text, 'tests', 'Uses', entry));
      }
      if (agent.type === 'interface') {
        // An agent picked under an interface's + implements it.
        const picked = idOfEntry(entry);
        if (refusal(owner, picked) !== undefined) return false;
        return edit(picked, (text) => withEntry(text, 'source', 'Implements', owner));
      }
      if (kindOfEntry(entry) === 'agent') {
        const why = refusal(owner, idOfEntry(entry));
        if (why !== undefined && picture.byId.has(idOfEntry(entry))) return false;
      }
      return edit(owner, (text) => withEntry(text, 'source', 'Uses', entry));
    };

    const newAgent = async (owner: string | undefined): Promise<string | undefined> => {
      // An id another window takes for a draft at the same moment is
      // left to it, and the next free one is tried.
      const left = new Set<string>();
      for (let tries = 0; tries < 8; tries += 1) {
        const held = currentDrafts();
        const id = freeId(
          (candidate) =>
            left.has(candidate) || planeAgents.occupied(candidate) || draftHeld(held, candidate),
        );
        const draft: Draft = {
          id,
          text: newSource(titleFromId(id)),
          updatedAt: new Date().toISOString(),
        };
        if (await createDraft(draft)) {
          // The new agent and its user's entry are made together.
          if (owner !== undefined) {
            await edit(owner, (text) => withEntry(text, 'source', 'Uses', id));
          }
          return id;
        }
        left.add(id);
      }
      say('No id could be had for a new agent: another window takes each one tried.');
      return undefined;
    };

    /** Takes files chosen on the computer for a label of an agent's
     * source: their bytes are kept by the browser, their lines written,
     * and what waited for the same lines before waits no more. An agent
     * implements one document: another takes the place of the one named. */
    const takePicked = async (
      owner: string,
      scope: Scope,
      label: 'Uses' | 'Implements',
      picked: Picked,
    ): Promise<boolean> => {
      const made = linesOfPicked(owner, label, picked, weightWord);
      if ('refused' in made) {
        say(made.refused);
        return false;
      }
      const fresh = await keepLines(scope, made.lines);
      const replaced = new Set(made.lines.map((line) => line.written));
      let gone: WaitingFile[] = [];
      const changed = await edit(
        owner,
        (text) => {
          let next = text;
          for (const line of made.lines) {
            const entry = entryOf(label, line.written);
            const document =
              label === 'Implements'
                ? labelEntries(next, scope, label).find((held) => held.startsWith('openapi:'))
                : undefined;
            if (document !== undefined && document !== entry) {
              replaced.add(document.slice('openapi:'.length));
              next = withEntryAs(next, scope, label, document, entry);
            } else {
              next = withEntry(next, scope, label, entry);
            }
          }
          return next;
        },
        (waiting) => {
          gone = waiting.filter((file) => file.scope === scope && replaced.has(file.written));
          return [...waiting.filter((file) => !gone.includes(file)), ...fresh];
        },
      );
      void dropBytes((changed ? gone : fresh).map((file) => file.key));
      return changed;
    };

    const addFiles = (holder: string, picked: Picked): Promise<boolean> => {
      const { agentId, part } = partOfHolder(holder);
      return takePicked(agentId, part === 'tests' ? 'tests' : 'source', 'Uses', picked);
    };

    const implement = (owner: string, document: string | Picked): Promise<boolean> => {
      if (typeof document !== 'string') return takePicked(owner, 'source', 'Implements', document);
      return edit(owner, (text) => {
        const held = labelEntries(text, 'source', 'Implements').find((entry) =>
          entry.startsWith('openapi:'),
        );
        return held !== undefined && held !== document
          ? withEntryAs(text, 'source', 'Implements', held, document)
          : withEntry(text, 'source', 'Implements', document);
      });
    };

    const setMock = (owner: string, agentId: string, mocked: boolean): Promise<boolean> =>
      edit(owner, (text) => {
        const written = labelEntries(text, 'tests', 'Mocks').find(
          (entry) => idOfEntry(entry) === agentId,
        );
        if (mocked)
          return written === undefined ? withEntry(text, 'tests', 'Mocks', agentId) : text;
        return written === undefined ? text : withoutEntry(text, 'tests', 'Mocks', written);
      });

    /** The entry a small thing stands for, as its source writes it, with where it stands. */
    const entryOfThing = async (
      thing: MapThing,
    ): Promise<
      { owner: string; scope: Scope; label: LabelName; text: string; place: number } | undefined
    > => {
      const { scope, label } = labelOf(thing.part);
      const held = labelEntries((await textOf(thing.owner)) ?? '', scope, label);
      // A platform agent goes by its id, whatever version its source asks for.
      const place = held.findIndex((entry) =>
        thing.kind === 'platform' || thing.kind === 'agent'
          ? idOfEntry(entry) === thing.entry
          : entry === thing.entry,
      );
      const written = held[place];
      return written === undefined
        ? undefined
        : { owner: thing.owner, scope, label, text: written, place };
    };

    /** The entry a connection was drawn from: the one the picture
     * holds, or the one its owner's source names the other agent by. */
    const entryBehind = async (
      drawn: MapLine,
    ): Promise<
      { owner: string; scope: Scope; label: LabelName; text: string; place: number } | undefined
    > => {
      if (drawn.entry !== undefined) return { owner: drawn.owner, ...drawn.entry };
      // No source said it yet: the owner's source is read for the entry.
      const text = await textOf(drawn.owner);
      if (text === undefined) return undefined;
      const named = drawn.kind === 'serves' ? drawn.from : drawn.to;
      const found = entriesNaming(text, named).find(
        (one) =>
          one.scope === (drawn.kind === 'tests' ? 'tests' : 'source') &&
          one.label === (drawn.kind === 'serves' ? 'Implements' : 'Uses'),
      );
      return found === undefined
        ? undefined
        : {
            owner: drawn.owner,
            scope: found.scope,
            label: found.label,
            text: found.entry,
            place: found.place,
          };
    };

    /** Takes an entry off its source; the files that waited for it leave with it. */
    const takeOff = async (
      behind:
        { owner: string; scope: Scope; label: LabelName; text: string; place: number } | undefined,
    ): Promise<boolean> => {
      if (behind === undefined) {
        say('The entry behind this could not be read: nothing was changed.');
        return false;
      }
      return edit(behind.owner, (text) =>
        withoutEntry(text, behind.scope, behind.label, behind.text),
      );
    };

    const removeLine = async (line: MapLine): Promise<void> => {
      await takeOff(await entryBehind(line));
    };

    const removeThing = async (thing: MapThing): Promise<boolean> =>
      takeOff(await entryOfThing(thing));

    const putBackLine = async (line: MapLine): Promise<void> => {
      if (line.entry === undefined) return;
      const { scope, label, text: entry, place } = line.entry;
      // Put back at its own place, it is the deployed source again,
      // byte for byte, and no draft is left.
      await edit(line.owner, (text) => withEntryAt(text, scope, label, entry, place));
    };

    const discard = (agentId: string): void => {
      discardKept(agentId);
    };

    const putBack = async (agentId: string): Promise<boolean> => {
      // Whole, or not at all: an entry whose draft stands no more is laid
      // over the source its agent runs, which is read before anything is changed.
      const back = await putBackWhole(agentId, (id) => planeAgents.byId.has(id), ranOf);
      if (back.done) {
        // The report of a deploy gives its room to the change, as at any edit.
        for (const id of back.drafted) dismissCompile(id);
        return true;
      }
      say(
        'gone' in back
          ? `The draft ${agentId} is gone: it was let go since it was discarded.`
          : `The source of ${back.unread} could not be read: nothing was put back. ${agentId} can still be put back.`,
      );
      return false;
    };

    return {
      refusal,
      connect,
      addEntry,
      addFiles,
      implement,
      setMock,
      removeThing,
      newAgent,
      removeLine,
      putBackLine,
      discard,
      putBack,
    };
  }, [client, picture, names, planeAgents, packages, say]);
}
