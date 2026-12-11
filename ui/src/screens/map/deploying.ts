// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { deployWaits, draftStanding } from '../../model/deploy.js';
import type { Picture } from '../../model/map/picture.js';
import { deployWord, workspaceOf } from '../../model/map/workspace.js';
import type { WorkspaceDraft } from '../../model/map/workspace.js';
import type * as MarkdownReading from '../../model/markdown.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { validId } from '../../model/source.js';
import { startCompiles, useCompiles, useKeptCompiles } from '../../state/compiles.js';
import type { CompileRun } from '../../state/compiles.js';
import { giveShared } from '../../state/copies.js';
import { draftFilesQuery, sourceRead } from '../../state/draft-files.js';
import { forgetDiscarded, shownDrafts } from '../../state/drafts.js';
import type { Draft } from '../../state/drafts.js';
import { useIdsTyped } from '../../state/typing.js';
import { gatherWorkspace } from '../../state/uploads.js';

// DEPLOY n DRAFTS IS ONE DEPLOY OF ONE WORKSPACE. The drafts go to the
// plane as one request, with one set of files and one graph among
// them, so they are checked as that. Each draft first passes its own
// checks, the ones its own Deploy makes; then the workspace's: what a
// draft needs that is not deployed goes with it or it waits, two drafts
// that name one place agree or both wait, and a circle among the
// sources is said before anything is sent.

/** What a deploy of several drafts did, once it ended. */
export interface BatchOutcome {
  /** How many of its agents shipped. */
  deployed: number;
  /** How many are still drafts. */
  left: number;
}

/** The drafts of the Map as one deploy. */
export interface Batch {
  /** How many drafts stand. */
  drafts: number;
  /** The drafts that can go, in the order of their ids. */
  go: string[];
  /** Why each other draft waits, in words. */
  waits: ReadonlyMap<string, string>;
  /** Of those, the drafts that could go alone: what the deploy together holds each for. */
  together: ReadonlyMap<string, string>;
  /** The words on the button. */
  word: string;
  /** The agents a deploy compiles now. */
  compiling: ReadonlySet<string>;
  /** What the last deploy of several did, while its report stands. */
  outcome: BatchOutcome | undefined;
  /** Sends the drafts that can go, as one deploy. */
  begin: () => void;
}

/**
 * The drafts of the Map as one deploy: which can go, why each other
 * waits, and the act that sends them.
 */
export function useBatch(input: {
  picture: Picture;
  /** The namespace as the plane runs it: what a draft that does not go leaves standing. */
  ran: Picture;
  names: ReadonlyMap<string, string>;
  planeAgents: PlaneAgents;
  every: Record<string, Draft>;
  packages: ReadonlyMap<string, string>;
}): Batch {
  const { picture, ran, names, planeAgents, every, packages } = input;
  const runs = useCompiles();
  const kept = useKeptCompiles();
  const typed = useIdsTyped();
  const drafts = useMemo(() => Object.values(shownDrafts(every)), [every]);

  // The page's reading of Markdown, which says whether a source says
  // what its agent does: it comes with the editor's own parser.
  const [reading, setReading] = useState<typeof MarkdownReading | undefined>(undefined);
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    let shown = true;
    void import('../../model/markdown.js').then(
      (loaded) => {
        if (shown) setReading(loaded);
      },
      () => {
        if (shown) setUnread(true);
      },
    );
    return () => {
      shown = false;
    };
  }, []);

  // What a draft names of files is read again when its lines that name
  // one, its files or its package change. EACH DRAFT IS READ BY ITSELF:
  // a package whose record cannot be read holds its own draft, and
  // every other is read and judged as if it were not there.
  // How each draft stands against the plane: by its own record and by the listing.
  const standings = useMemo(
    () =>
      new Map(
        drafts.map((draft) => [
          draft.id,
          draftStanding(draft, planeAgents.occupied(draft.id), packages.get(draft.id)),
        ]),
      ),
    [drafts, planeAgents, packages],
  );
  const files = useQueries({
    queries: drafts.map((draft) => draftFilesQuery(draft, standings.get(draft.id)?.base)),
  });
  // The results' own identity changes at every render: what was read is told by its moments.
  const filesStamp = files
    .map((one) => `${String(one.dataUpdatedAt)}${one.isError ? '!' : ''}`)
    .join('|');

  const verdict = useMemo(() => {
    const unborn = (id: string): boolean => picture.byId.get(id)?.unborn === true;
    const mine: WorkspaceDraft[] = drafts.map((draft, at) => {
      const run = runs.get(draft.id);
      const followed = run !== undefined && run.endedAt === undefined;
      const stands = standings.get(draft.id);
      const asked = files[at];
      const read = asked?.data;
      const wait = deployWaits({
        id: draft.id,
        compiling: followed || kept(draft.id),
        followed,
        unchecked: !planeAgents.read,
        idApart: typed.has(draft.id),
        taken: stands?.taken === true,
        invalid: stands?.fresh === true && !validId(draft.id),
        behind: stands?.behind === true,
        packageUnread: stands?.packageUnread === true,
        filesWait:
          read === undefined
            ? asked?.isError === true
              ? 'The files this source names could not be read: Deploy waits.'
              : 'The files this source names are being read: Deploy waits.'
            : read.wait,
        says: reading?.saysWhatItDoes(draft.text),
        unread,
      });
      return {
        id: draft.id,
        waits: wait,
        needs: picture.byId.get(draft.id)?.needs ?? [],
        files: read?.files ?? [],
        // The source is a file of the deploy too, at the place its id names.
        source: sourceRead(draft.text),
      };
    });
    return workspaceOf(
      mine,
      unborn,
      (id) => picture.byId.get(id)?.needs ?? [],
      (id) => names.get(id) ?? id,
      // A draft that does not go is no part of what is compiled: its agent is read as the plane runs it.
      (id) => ran.byId.get(id)?.needs ?? [],
    );
    // The readings of the files are told by their stamp.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    drafts,
    standings,
    runs,
    kept,
    typed,
    filesStamp,
    reading,
    unread,
    picture,
    ran,
    names,
    planeAgents,
    packages,
  ]);

  const compiling = useMemo(() => {
    const ids = new Set<string>();
    for (const run of runs.values()) if (run.endedAt === undefined) ids.add(run.agentId);
    return ids;
  }, [runs]);

  const outcome = useMemo((): BatchOutcome | undefined => {
    const ended = [...runs.values()].filter(
      (run: CompileRun) => run.members !== undefined && run.landed !== undefined,
    );
    if (ended.length === 0) return undefined;
    // The newest deploy of several is the one told.
    const newest = ended.reduce((a, b) => (a.startedAt > b.startedAt ? a : b));
    const mine = ended.filter((run) => run.compileId === newest.compileId);
    const deployed = mine.filter((run) => run.landed === true).length;
    return { deployed, left: mine.length - deployed };
  }, [runs]);

  return {
    drafts: drafts.length,
    go: verdict.go,
    waits: verdict.waits,
    together: verdict.together,
    word: deployWord(verdict.go.length, drafts.length),
    compiling,
    outcome,
    begin: () => {
      const members = verdict.go.flatMap((id) => {
        const draft = drafts.find((one) => one.id === id);
        if (draft === undefined) return [];
        const base = standings.get(id)?.base;
        return [{ agentId: id, text: draft.text, base, waiting: draft.files ?? [] }];
      });
      if (members.length === 0) return;
      // A deploy from the Map lets every discarded draft go for good.
      forgetDiscarded();
      const { shared } = verdict;
      const baseOf = (id: string): string | undefined => standings.get(id)?.base;
      startCompiles(
        members.map(({ agentId, text, base }) => ({ agentId, text, base })),
        async () => {
          // A file chosen for one draft is given to the drafts that name
          // its place, so that either sends the same file alone later.
          const given = await giveShared(shared, baseOf);
          return gatherWorkspace(
            members.map((member) => ({
              ...member,
              waiting: [...member.waiting, ...(given.get(member.agentId) ?? [])],
            })),
          );
        },
      );
    },
  };
}
