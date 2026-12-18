// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { MoreHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { PLANE_ADDRESS, wordsOf } from '../../api/plane.js';
import { readGitLog, useGitCommitDiff } from '../../api/queries.js';
import {
  Button,
  cx,
  ErrorLine,
  Field,
  IconButton,
  Menu,
  MenuItem,
  Moment,
  Quiet,
  Sheet,
  Tag,
} from '../../components/ui.js';
import type { GitLogCommit, GitPullResult, GitStatus } from '../../gateway/types.gen.js';
import { commitBlocks, graphRows, shortCommit } from '../../model/git.js';
import type { GraphRow } from '../../model/git.js';
import { planeWhere } from '../../model/plane.js';
import { NAMESPACE } from '../../state/namespace.js';
import { usePlane } from '../../state/plane.js';
import { usePref } from '../../state/prefs.js';
import type { GitAct } from './act.js';
import { Blocks } from './shown.js';

// The History view of the Git screen: the commits of the namespace's
// branch, or of every branch, newest first and a page at a time, with a
// narrow drawing at their left of where a branch parts and where two
// join. Choosing a commit shows it, with every agent that it changed
// and the diff of each. Nothing is done on the drawing.

/** One lane's width and a row's height, in points. */
const LANE = 14;
const ROW = 44;

/** The drawing of one row: the lines that end at the commit's dot, the
 * lines that pass it, the lines that leave it, and the dot, filled
 * where the namespace is. */
function GraphCell({ row, level }: { row: GraphRow; level: boolean }): ReactNode {
  const x = (lane: number): number => lane * LANE + LANE / 2;
  const middle = ROW / 2;
  return (
    <svg
      width={row.width * LANE}
      height={ROW}
      className="shrink-0 text-ink-muted"
      aria-hidden="true"
    >
      {row.through.map((lane) => (
        <line
          key={`t${String(lane)}`}
          x1={x(lane)}
          y1={0}
          x2={x(lane)}
          y2={ROW}
          stroke="currentColor"
        />
      ))}
      {row.into.map((lane) => (
        <line
          key={`i${String(lane)}`}
          x1={x(lane)}
          y1={0}
          x2={x(row.lane)}
          y2={middle}
          stroke="currentColor"
        />
      ))}
      {row.out.map((lane) => (
        <line
          key={`o${String(lane)}`}
          x1={x(row.lane)}
          y1={middle}
          x2={x(lane)}
          y2={ROW}
          stroke="currentColor"
        />
      ))}
      <circle
        cx={x(row.lane)}
        cy={middle}
        r={4}
        className={level ? 'fill-accent stroke-accent' : 'fill-surface stroke-current'}
        strokeWidth={1.5}
      />
    </svg>
  );
}

/** A branch's or a tag's name at a commit, written as it is: a name
 * differs by its capitals. */
function RefName({ name }: { name: string }): ReactNode {
  return (
    <span className="mono inline-flex h-[18px] max-w-[150px] shrink-0 items-center truncate rounded-sm border border-line-strong px-1.5 text-[10px] leading-none text-ink-secondary">
      {name}
    </span>
  );
}

/** What a page of the history is asked with. */
interface Asked {
  all: boolean;
  agentId?: string | undefined;
}

/**
 * The History view's list. The pages of one scrolling are of the
 * commits its first page began at, so a commit that reaches the
 * repository meanwhile moves nothing under the reader.
 */
export function History({
  status,
  agentId,
  chosen,
  onChoose,
  onEvery,
}: {
  status: GitStatus;
  /** One agent's commits alone, with no drawing. */
  agentId?: string | undefined;
  chosen: string | undefined;
  onChoose: (commit: GitLogCommit) => void;
  /** Leaves one agent's commits for every commit. */
  onEvery: () => void;
}): ReactNode {
  const [all, setAll] = usePref<boolean>('git.history.all', false);
  const [commits, setCommits] = useState<GitLogCommit[]>([]);
  const [from, setFrom] = useState<string[] | undefined>(undefined);
  const [next, setNext] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const asked: Asked = useMemo(() => ({ all, agentId }), [all, agentId]);
  const fetched = status.fetched?.commit;
  const level = status.level?.commit;

  const first = useCallback(() => {
    setLoading(true);
    setTrouble(undefined);
    readGitLog({ all: asked.all, agentId: asked.agentId }).then(
      (page) => {
        setCommits(page.commits);
        setFrom(page.from);
        setNext(page.next);
        setLoading(false);
      },
      (error: unknown) => {
        setTrouble(wordsOf(error));
        setLoading(false);
      },
    );
  }, [asked]);
  // The list is read anew when it is opened, when its choice of two
  // changes, and when the namespace or the repository moved.
  useEffect(first, [first, fetched, level]);

  const more = (): void => {
    if (next === undefined || from === undefined || loading) return;
    setLoading(true);
    readGitLog({ all: asked.all, agentId: asked.agentId, from, skip: next }).then(
      (page) => {
        setCommits((before) => [...before, ...page.commits]);
        setNext(page.next);
        setLoading(false);
      },
      (error: unknown) => {
        setTrouble(wordsOf(error));
        setLoading(false);
      },
    );
  };

  // With no commit chosen the first of the list is: nothing is chosen to
  // see anything.
  const newest = commits[0];
  useEffect(() => {
    if (chosen === undefined && newest !== undefined) onChoose(newest);
  }, [chosen, newest, onChoose]);

  const rows = useMemo(() => graphRows(commits), [commits]);
  const drawn = agentId === undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {drawn && (
        <div className="flex shrink-0 items-center gap-2 border-t px-3 py-2">
          <div
            className="flex h-7 items-stretch rounded-md border border-line-strong"
            role="tablist"
            aria-label="Which branches the history shows"
          >
            {(
              [
                [false, 'This branch'],
                [true, 'All branches'],
              ] as const
            ).map(([value, word]) => (
              <button
                key={word}
                type="button"
                role="tab"
                aria-selected={all === value}
                onClick={() => {
                  setAll(value);
                }}
                className={cx(
                  'px-2.5 text-xs first:rounded-l-[3px] last:rounded-r-[3px]',
                  all === value ? 'bg-ink text-ground' : 'text-ink-secondary hover:bg-hover',
                )}
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}
      {agentId !== undefined && (
        <div className="flex shrink-0 flex-col gap-1 border-t px-3 py-2 text-xs text-ink-muted">
          {/* The agent's id is what is read here, so it has the line to itself. */}
          <span className="mono truncate text-ink" title={agentId}>
            {agentId}
          </span>
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1">The commits that changed it</span>
            <Button small look="quiet" onClick={onEvery}>
              Every commit
            </Button>
          </span>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto border-t">
        {trouble !== undefined && <ErrorLine className="p-3">{trouble}</ErrorLine>}
        {!loading && trouble === undefined && commits.length === 0 && (
          <Quiet>The repository holds no commit yet.</Quiet>
        )}
        {commits.map((commit, index) => {
          const row = rows[index];
          const here = commit.commit === level;
          return (
            <button
              key={commit.commit}
              type="button"
              onClick={() => {
                onChoose(commit);
              }}
              aria-current={chosen === commit.commit ? 'true' : undefined}
              style={{ height: ROW }}
              className={cx(
                'flex w-full items-center gap-2 pr-3 pl-2 text-left hover:bg-hover',
                chosen === commit.commit && 'bg-chosen',
              )}
            >
              {drawn && row !== undefined && <GraphCell row={row} level={here} />}
              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 truncate text-[13px] text-ink">{commit.subject}</span>
                  {here && <Tag filled>level</Tag>}
                  {commit.branches.map((name) => (
                    <RefName key={`b${name}`} name={name} />
                  ))}
                  {commit.tags.map((name) => (
                    <RefName key={`t${name}`} name={name} />
                  ))}
                  {commit.namespaces
                    .filter((name) => name !== NAMESPACE)
                    .map((name) => (
                      <span key={`n${name}`} className="shrink-0 text-[11px] text-ink-muted">
                        [{name}]
                      </span>
                    ))}
                </span>
                <span className="truncate text-xs text-ink-muted">
                  <span className="mono">{shortCommit(commit.commit)}</span> · {commit.author} ·{' '}
                  <Moment at={commit.date} />
                </span>
              </span>
            </button>
          );
        })}
        {next !== undefined && (
          <div className="p-3">
            <Button small look="quiet" disabled={loading} onClick={more}>
              {loading ? 'Loading…' : 'Earlier commits'}
            </Button>
          </div>
        )}
        {loading && commits.length === 0 && <p className="p-3 text-[13px] text-ink-muted">…</p>}
      </div>
    </div>
  );
}

/** The main area of the History view: the chosen commit, as it is, and
 * what can be done from it: the namespace goes to it, or one agent is
 * brought to what it held. Choosing it changed nothing. */
export function CommitShown({
  commit,
  status,
  act,
}: {
  commit: GitLogCommit | undefined;
  status: GitStatus;
  act: GitAct;
}): ReactNode {
  const [standing] = usePlane();
  const [restoring, setRestoring] = useState(false);
  const [agentId, setAgentId] = useState('');
  const [switching, setSwitching] = useState(false);
  const changed = useGitCommitDiff(commit?.commit);
  const blocks = useMemo(() => commitBlocks(changed.data), [changed.data]);
  if (commit === undefined) {
    return <Quiet className="flex-1">Choose a commit to see what it changed.</Quiet>;
  }
  const busy = act.state.running !== undefined || status.act !== undefined;
  const here = commit.commit === status.level?.commit;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-[52px] shrink-0 items-center gap-3 border-b px-4">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">
          {commit.subject}
        </h2>
        <Menu
          trigger={
            <IconButton label="What can be done from this commit">
              <MoreHorizontal size={16} />
            </IconButton>
          }
        >
          <MenuItem
            disabled={busy || here}
            onSelect={() => {
              setSwitching(true);
            }}
          >
            Switch to this commit
          </MenuItem>
          <MenuItem
            disabled={busy}
            onSelect={() => {
              setAgentId('');
              setRestoring(true);
            }}
          >
            Restore an agent from this commit…
          </MenuItem>
        </Menu>
      </div>
      <Blocks
        groups={[{ word: 'Changed by this commit', blocks }]}
        loading={changed.isLoading}
        lead={
          <div className="p-4 text-[13px] text-ink-secondary">
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5">
              <dt className="text-ink-muted">Commit</dt>
              <dd className="mono text-xs break-all text-ink">{commit.commit}</dd>
              <dt className="text-ink-muted">By</dt>
              <dd className="text-ink">{commit.author}</dd>
              <dt className="text-ink-muted">When</dt>
              <dd className="text-ink">
                <Moment at={commit.date} />
              </dd>
              <dt className="text-ink-muted">Made on</dt>
              <dd className="mono text-xs text-ink">
                {commit.parents.length === 0
                  ? 'the first commit'
                  : commit.parents.map((parent) => shortCommit(parent)).join(', ')}
              </dd>
              {(commit.branches.length > 0 || commit.tags.length > 0) && (
                <>
                  <dt className="text-ink-muted">Named</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {[...commit.branches, ...commit.tags].map((name) => (
                      <RefName key={name} name={name} />
                    ))}
                  </dd>
                </>
              )}
              {commit.namespaces.length > 0 && (
                <>
                  <dt className="text-ink-muted">Namespaces at it</dt>
                  <dd className="text-ink">{commit.namespaces.join(', ')}</dd>
                </>
              )}
            </dl>
            {here && <p className="mt-4 text-ink-muted">This namespace is level with it.</p>}
            {changed.isError && <ErrorLine className="mt-3">{wordsOf(changed.error)}</ErrorLine>}
            {changed.isLoading && <p className="mt-3 text-ink-muted">…</p>}
            {changed.data !== undefined && blocks.length === 0 && (
              <p className="mt-3 text-ink-muted">
                This commit changed no agents, notebooks or workspace files.
              </p>
            )}
          </div>
        }
      />

      <Sheet
        open={switching}
        onOpenChange={setSwitching}
        title={`Switch to ${shortCommit(commit.commit)}?`}
        description={`On ${planeWhere(standing, PLANE_ADDRESS)}, in the namespace ${NAMESPACE}. The namespace then stands at this commit, on no branch, until it is switched again: a pull finds nothing new there. What the commit holds otherwise is deployed; no agent is removed unless it is switched from the branch's dropdown with its removals ticked.`}
        width={500}
      >
        <div className="flex justify-end gap-2">
          <Button
            look="quiet"
            onClick={() => {
              setSwitching(false);
            }}
          >
            Cancel
          </Button>
          <Button
            look="main"
            onClick={() => {
              setSwitching(false);
              void act.run<GitPullResult>('Switching', 'switch', { to: commit.commit });
            }}
          >
            Switch
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={restoring}
        onOpenChange={setRestoring}
        title={`Restore an agent from ${shortCommit(commit.commit)}`}
        description="What this commit held of the agent is deployed, and the agent then shows as not committed."
        width={460}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const id = agentId.trim();
            if (id === '') return;
            setRestoring(false);
            void act.run('Restoring', 'restore', {
              agentId: id,
              way: 'source',
              commit: commit.commit,
            });
          }}
        >
          <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
            Agent
            <Field
              autoFocus
              value={agentId}
              spellCheck={false}
              className="mono"
              onChange={(event) => {
                setAgentId(event.target.value);
              }}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setRestoring(false);
              }}
            >
              Cancel
            </Button>
            <Button look="main" type="submit" disabled={agentId.trim() === ''}>
              Restore
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
