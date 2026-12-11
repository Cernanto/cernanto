// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { usePlace } from '../../../app/place.js';
import { standingHere } from '../../../app/search.js';
import { wordsOf } from '../../../api/plane.js';
import { usePackageFile } from '../../../api/queries.js';
import { Code } from '../../../components/code.js';
import { Button, Quiet } from '../../../components/ui.js';
import { useFileView } from '../../../components/view-switch.js';
import type { PlaneAgents, PlaneAgent } from '../../../model/plane-agents.js';
import { packageOf, SOURCE, useVersionGone, useVersions } from '../../../model/package.js';
import { dismissCompile, useCompiles } from '../../../state/compiles.js';
import {
  currentDraft,
  forgetAside,
  putBackAside,
  setAside,
  useAside,
  useDrafts,
  withFiles,
} from '../../../state/drafts.js';
import type { Draft } from '../../../state/drafts.js';
import { VersionGone } from '../code/version.js';
import { CompileArea } from './compile.js';
import { SourceEditor } from './editor.js';
import type { SourcePart } from './editor.js';
import { SourceParts } from './parts.js';
import { DeployLine, InstalledWords, SourceStrip } from './strip.js';

/**
 * The source of an agent that was never deployed: a draft from its
 * first line on, which stands in this browser alone. It is written on
 * the page a deployed agent's source is written on, with the Id row
 * that only such a draft has.
 */
export function NewSource({
  draft,
  planeAgents,
  simple = false,
  part,
  onDiscardNew,
}: {
  draft: Draft;
  planeAgents: PlaneAgents;
  /** The page without the strip over it, as it stands in a column. */
  simple?: boolean;
  /** The one part of the source the page holds, where it holds one. */
  part?: SourcePart;
  /** Discards the draft where the screen that hosts it keeps it to be
   * put back; absent, it is forgotten and the reader goes to the list. */
  onDiscardNew?: ((agentId: string) => void) | undefined;
}): ReactNode {
  const place = usePlace();
  const { save, discard, rename } = useDrafts();
  return (
    <SourceEditor
      key={draft.id}
      draft={draft}
      // A new agent is a draft from its first line on.
      held
      deployed={undefined}
      planeAgents={planeAgents}
      unchecked={!planeAgents.read}
      simple={simple}
      {...(part === undefined ? {} : { part })}
      onChange={(text, files) => {
        // The draft as the browser holds it now: a file's bytes are
        // kept before the change that names it is made.
        const stands = currentDraft(draft.id) ?? draft;
        save(
          withFiles(
            { ...stands, text, updatedAt: new Date().toISOString() },
            files ?? stands.files ?? [],
          ),
        );
      }}
      onRename={async (to) => {
        // The move is answered a moment later: a reader who went
        // elsewhere meanwhile is not brought back to the draft.
        const here = standingHere();
        const moved = await rename(draft.id, to);
        // Moved, or kept under both ids where the browser offers no
        // lock: either way the reader goes on under the new one.
        if ((moved === 'moved' || moved === 'copied') && here()) {
          place.open(to, undefined, { replace: true });
        }
        return moved;
      }}
      onDiscard={() => {
        if (onDiscardNew !== undefined) {
          onDiscardNew(draft.id);
          return;
        }
        discard(draft.id);
        place.leave();
      }}
      onRebase={() => undefined}
      // When the new agent ships, its screen stands on its Source
      // tab, where the compile's last word still shows.
      onBegin={() => {
        place.patch({ tab: 'source' }, { replace: true });
      }}
    />
  );
}

/**
 * The Source tab: the source the agent was compiled from, byte for
 * byte, as its package holds it, on the page it is read and written
 * on. It is shown rendered, in the parts the scan splits it into, its
 * labels as what they grant and its two texts drawn, or raw, as the
 * text it is, by a switch the browser remembers.
 *
 * THE SOURCE AN AGENT RUNS IS WRITTEN WHERE IT IS READ. Nothing opens
 * an edit: the first change of a field or a text makes a draft, which
 * is the browser's alone, and the line that discards, reviews and
 * deploys it comes with it. A change taken back, or discarded, leaves
 * no draft. The plane hears of none of it before a deploy. The plane
 * says of a source that it is an installed package's, its publisher's,
 * and nothing more of where it lives: it may be a workspace's, in git,
 * or one written in a browser.
 *
 * The source of a version the agent no longer runs is read alone:
 * it is what was, and a draft is of what the agent runs now.
 */
export function SourceTab({
  agent,
  planeAgents,
  simple = false,
  part,
}: {
  agent: PlaneAgent;
  planeAgents: PlaneAgents;
  /** The one part of the source the page holds, where it holds one. */
  part?: SourcePart;
  /** The page without the strip over it: the form it has in a column,
   * where the source is written beside a picture of the agents. */
  simple?: boolean;
}): ReactNode {
  const place = usePlace();
  const search = place.search;
  const versions = useVersions(agent.id);
  const gone = useVersionGone(agent.id, search.version);
  const active = packageOf(agent, versions);
  const digest = packageOf(agent, versions, search.version);
  const source = usePackageFile(digest, SOURCE);
  const deployed = usePackageFile(active, SOURCE);
  const { drafts, save, drop, rename } = useDrafts();
  const compiles = useCompiles();
  const [view, setView] = useFileView('source.view');
  const draft = drafts[agent.id];
  // CHANGES THAT WERE DISCARDED CAN BE PUT BACK while the reader stays
  // at this source and leaves it as it stands. The offer ends where a
  // draft stands under the id again, by whatever way it came, where the
  // source is left, and where the agent runs another package.
  const aside = useAside(agent.id);
  useEffect(() => {
    if (draft !== undefined && aside) forgetAside(agent.id);
  }, [draft, aside, agent.id]);
  useEffect(
    () => () => {
      forgetAside(agent.id);
    },
    [agent.id, active],
  );
  const run = compiles.get(agent.id);
  const installed = agent.entry?.package;
  const file = `${agent.id}.cern.md`;
  // A draft that says what the agent runs, with no file chosen for it,
  // changes nothing and is let go: a source nobody changed carries no
  // draft, whoever opened one on it and however long ago.
  const unchanged =
    draft !== undefined &&
    deployed.data !== undefined &&
    draft.text === deployed.data &&
    (draft.files ?? []).length === 0;
  useEffect(() => {
    if (unchanged) drop(agent.id);
  }, [unchanged, agent.id, drop]);

  // A module started by itself has no source of its own. What it runs
  // is its module's, which has one home: the module's own page, where it
  // is read, changed and deployed under the module's id.
  const moduleId = agent.standaloneOf;
  if (moduleId !== undefined) {
    return (
      <Quiet>
        This agent is {moduleId} started by itself, and has no source of its own.
        <span className="mt-1 block text-xs">
          {place.host === 'map'
            ? "It runs the module's source, which is read and deployed at the module's block."
            : "It runs the module's source, which is read and deployed on the module's page."}
        </span>
        <Button
          small
          className="mt-4"
          onClick={() => {
            // On the Map the module's block is chosen: the reader stays on the picture.
            place.open(moduleId, { tab: 'source' });
          }}
        >
          {place.host === 'map'
            ? `Show ${moduleId.split('/').at(-1) ?? moduleId} on the Map`
            : `Show the source of ${moduleId}`}
        </Button>
      </Quiet>
    );
  }

  const showCurrent = (): void => {
    place.patch({ version: undefined }, { replace: true });
  };
  if (gone && search.version !== undefined) {
    return <VersionGone version={search.version} onCurrent={showCurrent} />;
  }
  if (digest === undefined) {
    return (
      <Quiet>
        The plane names no package for this agent.
        {draft !== undefined && (
          // A draft under the id is told why it waits here, where no editor says it.
          <span className="mt-1 block text-xs">
            {draft.base === undefined
              ? 'A draft is kept under this id, written as a new agent: an agent stands under the id on the plane. Deploy waits.'
              : 'A draft of this agent is kept in this browser. The package the agent runs is not known: Deploy waits.'}
          </span>
        )}
      </Quiet>
    );
  }

  // A version the address names that is not the one the agent runs
  // is read as it was. A draft and a deploy are of what the agent runs
  // now, and stand where no other version is asked for. Which
  // version that is goes by its number: two versions may run one
  // package, as after a rollout that changed no source.
  const running = versions.find((entry) => entry.status === 'active') ?? versions[0];
  const earlier = search.version !== undefined && search.version !== running?.version;

  if (!earlier && active !== undefined && deployed.data !== undefined) {
    const now = { text: deployed.data, digest: active };
    // The page shows the draft the browser holds, or the source the
    // agent runs as the draft its first change would make of it.
    const shown: Draft = draft ?? {
      id: agent.id,
      text: now.text,
      base: now.digest,
      baseText: now.text,
      updatedAt: '',
    };
    return (
      <SourceEditor
        key={agent.id}
        draft={shown}
        held={draft !== undefined && !unchanged}
        deployed={now}
        installed={installed}
        planeAgents={planeAgents}
        simple={simple}
        {...(part === undefined ? {} : { part })}
        onChange={(text, files) => {
          // The draft as the browser holds it at this moment: a change may
          // come a while after it was begun, a file's bytes kept first.
          const stands = currentDraft(agent.id);
          const waits = files ?? stands?.files ?? [];
          const updatedAt = new Date().toISOString();
          // A change taken back whole, with no file chosen, leaves nothing
          // to deploy, and no draft.
          if (text === now.text && waits.length === 0) {
            if (stands !== undefined) drop(agent.id);
            return;
          }
          if (stands !== undefined) {
            save(withFiles({ ...stands, text, updatedAt }, waits));
            return;
          }
          // The report of the deploy before it gives its room to the change.
          dismissCompile(agent.id);
          save(
            withFiles(
              { id: agent.id, text, base: now.digest, baseText: now.text, updatedAt },
              waits,
            ),
          );
        }}
        onDiscard={() => {
          void setAside(agent.id);
        }}
        {...(aside && draft === undefined
          ? {
              onPutBack: () => {
                putBackAside(agent.id);
              },
            }
          : {})}
        onRebase={() => {
          if (draft !== undefined) save({ ...draft, base: now.digest, baseText: now.text });
        }}
        // A draft opened on no package was written as a new agent, before
        // this one was deployed under its id: another id keeps it one.
        {...(draft !== undefined && draft.base === undefined
          ? {
              onRename: async (to: string) => {
                const here = standingHere();
                const moved = await rename(agent.id, to);
                if ((moved === 'moved' || moved === 'copied') && here()) place.open(to);
                return moved;
              },
            }
          : {})}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SourceStrip
        agentId={agent.id}
        view={view}
        onView={setView}
        text={source.data}
        actions={
          earlier ? (
            <Button small onClick={showCurrent}>
              Show what the agent runs now
            </Button>
          ) : (
            installed === undefined && <DeployLine agentId={agent.id} />
          )
        }
      >
        {earlier ? (
          <>
            <span className="font-semibold text-ink">The source of version {search.version}</span> ·
            not what the agent runs now
          </>
        ) : (
          installed !== undefined && <InstalledWords installed={installed} />
        )}
      </SourceStrip>
      <div className="min-h-0 flex-1">
        {source.isPending ? (
          <Quiet>Reading the source…</Quiet>
        ) : source.isError ? (
          <Quiet>
            The source could not be read.
            <span className="mt-1 block text-xs">{wordsOf(source.error)}</span>
          </Quiet>
        ) : view === 'rendered' ? (
          <SourceParts
            text={source.data}
            planeAgents={planeAgents}
            agentId={agent.id}
            digest={digest}
          />
        ) : (
          <div className="h-full w-full">
            <Code key={digest} text={source.data} language="markdown" wrap labels label={file} />
          </div>
        )}
      </div>
      {run !== undefined && <CompileArea run={run} />}
    </div>
  );
}
