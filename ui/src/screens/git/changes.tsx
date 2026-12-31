// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MoreHorizontal,
  NotebookPen,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { PLANE_ADDRESS, plane, unwrap, wordsOf } from '../../api/plane.js';
import {
  keys,
  readPackageFile,
  useAgents,
  useGitChanged,
  useGitToPull,
} from '../../api/queries.js';
import {
  AgentName,
  Button,
  cx,
  ErrorLine,
  Field,
  Menu,
  MenuItem,
  Moment,
  Quiet,
  Sheet,
} from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type {
  GitCommitResult,
  GitDeployResult,
  GitPullResult,
  GitRemote,
  GitRestoreResult,
  GitStatus,
  GitSyncResult,
} from '../../gateway/types.gen.js';
import {
  blockCounts,
  blockKey,
  calmWords,
  changeBlocks,
  changesStamp,
  changesToRead,
  commitBody,
  commits,
  leftApart,
  notebookKey,
  notebooksOf,
  offeredFor,
  shortCommit,
} from '../../model/git.js';
import { SOURCE } from '../../model/package.js';
import { isPlayground, planeWhere } from '../../model/plane.js';
import { saveDraft } from '../../state/drafts.js';
import { notebookKeys } from '../../state/notebooks.js';
import { cliCommand, NAMESPACE } from '../../state/namespace.js';
import { usePlane } from '../../state/plane.js';
import type { GitAct } from './act.js';
import { ChangeCounts, ChangeSign, LevelLine, RemoteButton, StateLines, useFetch } from './foot.js';
import { ActLines } from './repository.js';
import type { Chosen } from './shown.js';

// The Changes view of the Git screen, laid out as the panels of the
// editors are: the groups the cli prints under the cli's names, each
// folding with its count, a line for each agent with the sign of its
// change, the lines it adds and removes and its tick at the far right;
// and at the foot, always in sight, the branch, the button that fetches
// or pulls, the commit's message and its button.

/** A tick at the far right of a line or of a group's head. */
function LineTick({
  id,
  checked,
  some = false,
  label,
  onChange,
}: {
  /** The id a word beside the tick names it by. */
  id?: string;
  checked: boolean;
  /** Some of what the tick stands for is ticked, and not all. */
  some?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}): ReactNode {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current !== null) box.current.indeterminate = some && !checked;
  }, [some, checked]);
  return (
    <input
      ref={box}
      id={id}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => {
        onChange(event.target.checked);
      }}
      className="size-4 shrink-0 accent-[var(--color-accent)]"
    />
  );
}

/** A group's head: its name, its count, and what stands at its right. */
function GroupHead({
  word,
  count,
  open,
  onToggle,
  beside,
}: {
  word: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  beside?: ReactNode;
}): ReactNode {
  return (
    <div className="flex h-8 items-center gap-2 pr-3 pl-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-center gap-1 text-left text-xs font-semibold text-ink-secondary hover:text-ink"
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        {word}
        <span className="figures ml-1 rounded-full bg-sunken px-1.5 text-[11px] font-normal text-ink-muted">
          {count}
        </span>
      </button>
      {beside}
    </div>
  );
}

/** One agent's line in a group: the sign of its change, its name, the
 * lines its change adds and removes, and at the far right its tick. A
 * press on it brings the agent's block up in the main area. What is
 * done with one line alone shows while the pointer is on it. */
function AgentLine({
  agentId,
  notebook = false,
  sign,
  counts,
  chosen,
  onChoose,
  tick,
  actions,
  beside,
  under,
}: {
  agentId: string;
  /** The line is a notebook's: `agentId` holds its name. */
  notebook?: boolean;
  /** `new`, `changed`, `removed`, `in both` or `not fit`. */
  sign: string | undefined;
  counts?: { added: number; removed: number } | undefined;
  chosen: boolean;
  onChoose: () => void;
  /** The line's tick, where the group ticks its lines, with the word
   * that says what a tick does where the group's name does not. */
  tick?:
    | { checked: boolean; label: string; word?: string; onChange: (next: boolean) => void }
    | undefined;
  /** What is done with this line alone: shown while it is pointed at. */
  actions?: ReactNode;
  /** What stands on the line always, before its tick. */
  beside?: ReactNode;
  under?: ReactNode;
}): ReactNode {
  const tickId = useId();
  return (
    <div className={cx('group/line pr-3 pl-7', chosen ? 'bg-chosen' : 'hover:bg-hover')}>
      <div className="flex min-h-7 items-center gap-2">
        <ChangeSign word={sign} />
        <button
          type="button"
          onClick={onChoose}
          className="flex min-h-7 min-w-0 flex-1 items-center text-left text-[13px]"
        >
          {notebook ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <NotebookPen size={13} className="shrink-0 text-ink-muted" />
              <span
                className={cx(
                  'mono truncate',
                  sign === 'removed' && 'line-through decoration-ink-muted',
                )}
              >
                {agentId}
              </span>
            </span>
          ) : (
            <AgentName
              agentId={agentId}
              className={cx(sign === 'removed' && 'line-through decoration-ink-muted')}
            />
          )}
        </button>
        {tick?.word !== undefined && (
          <label htmlFor={tickId} className="shrink-0 text-[11px] text-ink-muted">
            {tick.word}
          </label>
        )}
        {counts !== undefined && <ChangeCounts added={counts.added} removed={counts.removed} />}
        {actions !== undefined && (
          <span className="flex shrink-0 items-center opacity-0 group-focus-within/line:opacity-100 group-hover/line:opacity-100 has-[[data-state=open]]:opacity-100">
            {actions}
          </span>
        )}
        {beside}
        {/* A line with no tick keeps the tick's place, so the figures of
            every line stand in one column. */}
        {tick !== undefined ? (
          <LineTick
            id={tickId}
            checked={tick.checked}
            label={tick.label}
            onChange={tick.onChange}
          />
        ) : (
          beside === undefined && <span className="w-4 shrink-0" />
        )}
      </div>
      {under !== undefined && (
        <div className="pb-1.5 pl-[22px] text-xs text-ink-muted">{under}</div>
      )}
    </div>
  );
}

/** The key that commits with Enter, as the keyboard names it. */
const COMMAND_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '\u2318' : 'Ctrl+';

/** A dialog's two buttons, the second one the act's own verb. */
function DialogButtons({
  verb,
  danger = false,
  disabled = false,
  onCancel,
  onGo,
}: {
  verb: string;
  danger?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onGo: () => void;
}): ReactNode {
  return (
    <div className="flex justify-end gap-2">
      <Button look="quiet" onClick={onCancel}>
        Cancel
      </Button>
      <Button look={danger ? 'danger' : 'main'} disabled={disabled} onClick={onGo}>
        {verb}
      </Button>
    </div>
  );
}

/**
 * The Changes view: the four groups, and under each what is done with
 * it. A group with nothing in it is not drawn.
 */
export function Changes({
  status,
  remote,
  act,
  chosen,
  onChoose,
  branch,
}: {
  status: GitStatus;
  remote: GitRemote | undefined;
  act: GitAct;
  /** Which block the main area was last asked to bring up. */
  chosen: Chosen | undefined;
  onChoose: (key: string) => void;
  /** The branch's own control, which stands beside the button at the foot. */
  branch: ReactNode;
}): ReactNode {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [standing] = usePlane();
  const careful = !isPlayground(standing);
  const writes = commits(status);
  // A commit carries a name and an email, set once for the namespace:
  // while none is set, the commit's form asks for them and keeps them.
  const unsigned = writes && remote !== undefined && (!remote.name || !remote.email);
  const [signName, setSignName] = useState('');
  const [signEmail, setSignEmail] = useState('');
  const unsignedYet = unsigned && (signName.trim() === '' || signEmail.trim() === '');
  const follows = status.writes === false;
  const synced = status.sync?.policy === 'automated';
  const notCommitted = useMemo(() => status.notCommitted ?? [], [status.notCommitted]);
  const toPull = status.toPull ?? [];
  const inBoth = status.inBoth ?? [];
  const notFit = status.notFit ?? [];
  const deploying = status.deploying ?? [];
  // The namespace's notebooks, carried with its agents: a group of
  // their own under the agents', each line by where the notebook stands.
  const books = useMemo(() => notebooksOf(status), [status]);
  const booksNotCommitted = books.filter((one) => one.group === 'notCommitted');
  const { fetching, fetch } = useFetch(act);
  const busy = act.state.running !== undefined || status.act !== undefined || fetching;

  // The lines each change adds and removes, read from the same answers
  // the main area draws.
  const stamp = changesStamp(status);
  const reads = changesToRead(status);
  const here = useGitChanged(stamp, reads.here);
  const waiting = useGitToPull(stamp, reads.there);
  const counts = useMemo(() => {
    const byKey = new Map<string, { added: number; removed: number }>();
    for (const block of changeBlocks(status, here.data, waiting.data)) {
      byKey.set(block.key, blockCounts(block));
    }
    return byKey;
  }, [status, here.data, waiting.data]);

  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const open = (group: string): boolean => folded[group] !== true;
  const toggle = (group: string): void => {
    setFolded({ ...folded, [group]: open(group) });
  };

  // Every line that can be committed is ticked at first, and a line that
  // was unticked stays so while it is listed.
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const ticked = notCommitted.filter((one) => !unticked.has(one.agentId));
  const [untickedBooks, setUntickedBooks] = useState<Set<string>>(new Set());
  const tickedBooks = booksNotCommitted.filter((one) => !untickedBooks.has(one.name));
  // A notebook whose change is thrown away is written again as the
  // commit holds it: it is asked first, since what was saved here goes.
  const [discardingBook, setDiscardingBook] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [made, setMade] = useState<GitCommitResult | undefined>(undefined);
  // A merge whose draft does not hold all that was merged: the agent,
  // and the files of its own that came out otherwise than it carries.
  const [mergedFiles, setMergedFiles] = useState<{ agentId: string; paths: string[] } | undefined>(
    undefined,
  );
  // The package an agent runs: its active version's, or the one its
  // entry carries for an agent that runs inside others.
  const shipped = useAgents();
  const runningPackage = (agentId: string): string | undefined => {
    const versions = (shipped.data?.versions ?? [])
      .filter((entry) => entry.agentId === agentId)
      .sort((a, b) => b.version - a.version);
    const chosenVersion = versions.find((entry) => entry.status === 'active') ?? versions[0];
    return (
      chosenVersion?.digest ??
      (shipped.data?.agents ?? []).find((entry) => entry.agentId === agentId)?.digest
    );
  };
  const [naming, setNaming] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [removals, setRemovals] = useState<Set<string>>(new Set());
  const [discarding, setDiscarding] = useState<string | undefined>(undefined);
  const [taking, setTaking] = useState<string | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [deployAsked, setDeployAsked] = useState(false);
  const merging = status.merging;

  useEffect(() => {
    // A removal that left the list takes its tick with it.
    setRemovals((before) => {
      const listed = new Set(
        (status.toPull ?? []).filter((one) => one.change === 'removed').map((one) => one.agentId),
      );
      const kept = new Set([...before].filter((agentId) => listed.has(agentId)));
      return kept.size === before.size ? before : kept;
    });
  }, [status.toPull]);

  const commit = async (prune = false): Promise<void> => {
    setMade(undefined);
    if (unsigned) {
      try {
        unwrap(
          await gateway.gitRemoteSet({
            client: plane,
            body: { name: signName.trim(), email: signEmail.trim() },
          }),
          'the name and the email',
        );
      } catch (error) {
        act.refuse(wordsOf(error));
        return;
      }
      void client.invalidateQueries({ queryKey: keys.gitRemote });
    }
    const result = await act.run<GitCommitResult>(
      'Committing',
      'commit',
      // The commit names the agents that are shown and ticked, so one
      // that came to be not committed since is no part of it.
      commitBody(
        message,
        ticked.map((one) => one.agentId),
        {
          merging: merging !== undefined,
          prune,
          notebooks: tickedBooks.map((one) => one.name),
        },
      ),
    );
    if (result !== undefined) {
      // What the commit made is said once, by the lines above the groups.
      act.clear();
      setMade(result);
      setMessage('');
      setUnticked(new Set());
      setUntickedBooks(new Set());
      void client.invalidateQueries({ queryKey: notebookKeys.list });
      void client.invalidateQueries({ queryKey: notebookKeys.files });
    }
  };

  /** The pull, or the sync of a namespace that is kept in sync: of the
   * plan as the list shows it. Where the repository moved since the
   * list was shown, nothing is done and the list is shown anew. */
  const pull = async (): Promise<void> => {
    const word = synced ? 'sync' : 'pull';
    let plan;
    try {
      plan = unwrap(await gateway.gitPlan({ client: plane, body: { act: word } }), 'the plan');
    } catch (error) {
      act.refuse(wordsOf(error));
      return;
    }
    if (plan.commit !== status.fetched?.commit) {
      // The plan asked the repository, so the status holds its new answer.
      void client.invalidateQueries({ queryKey: keys.git });
      act.refuse('The repository changed while you were viewing it. The list has been refreshed.');
      return;
    }
    if (synced) {
      await act.run<GitSyncResult>('Syncing', 'sync', { plan: plan.plan });
      return;
    }
    await act.run<GitPullResult>('Pulling', 'pull', { plan: plan.plan, removals: [...removals] });
  };

  const restore = (agentId: string, way: string, commitId?: string): Promise<unknown> =>
    act.run<GitRestoreResult>(
      way === 'discard' ? 'Discarding' : way === 'ours' ? 'Settling' : 'Restoring',
      'restore',
      { agentId, way, ...(commitId === undefined ? {} : { commit: commitId }) },
    );

  /** Throws away what was changed here of one notebook: it is written
   * again as the commit the namespace is level with holds it. It is no
   * act of the record's, and it is quick, so it is asked and answered
   * at once; a refusal is shown as an act's is. */
  const restoreBook = async (name: string): Promise<void> => {
    try {
      unwrap(
        await gateway.gitNotebookRestore({ client: plane, body: { name } }),
        `the notebook ${name}`,
      );
    } catch (error) {
      act.refuse(wordsOf(error));
    }
    void client.invalidateQueries({ queryKey: keys.git });
    void client.invalidateQueries({ queryKey: notebookKeys.list });
    void client.invalidateQueries({ queryKey: notebookKeys.files });
    void client.invalidateQueries({ queryKey: ['notebook'] });
  };

  /** The merged draft of an agent that was changed here and in the
   * repository: it opens as a draft in the agent's Source tab, where
   * Deploy is. Nothing is settled by it. */
  const openDraft = (agentId: string): void => {
    void navigate({ to: '/agents/$', params: { _splat: agentId }, search: { tab: 'source' } });
  };

  // THE MERGE HANDS A DRAFT, and deploys nothing. The draft is of the
  // agent as it runs: it is opened on the package that runs, so its
  // Diff reads against what runs and a deploy since then is noticed.
  // A draft holds a source alone. Where a file of the agent's own was
  // merged too, and came out otherwise than the agent carries it, the
  // reader is told before the draft opens, with the command that lays
  // the merged files in a folder.
  const mergeDraft = async (agentId: string): Promise<void> => {
    const answer = await act.run<GitRestoreResult>('Merging', 'restore', { agentId, way: 'merge' });
    if (answer?.merged === undefined) return;
    const digest = runningPackage(agentId);
    let baseText: string | undefined;
    const moved: string[] = [];
    if (digest !== undefined) {
      try {
        baseText = await readPackageFile(digest, SOURCE);
        for (const file of answer.merged.files) {
          const carried = await readPackageFile(digest, file.path).catch(() => undefined);
          if (file.binary === true || file.text !== carried) moved.push(file.path);
        }
      } catch {
        baseText = undefined;
      }
    }
    saveDraft({
      id: agentId,
      text: answer.merged.source,
      ...(digest !== undefined && baseText !== undefined ? { base: digest, baseText } : {}),
      updatedAt: new Date().toISOString(),
    });
    if (moved.length === 0) {
      openDraft(agentId);
      return;
    }
    setMergedFiles({ agentId, paths: moved });
  };

  const deploy = async (again: boolean): Promise<void> => {
    if (remote?.connection === undefined || remote.level === undefined) return;
    await act.run<GitDeployResult>('Deploying from source', 'deploy', {
      request: {
        id: `d-${crypto.randomUUID().slice(0, 8)}`,
        connection: remote.connection,
        commit: remote.level,
        ...(status.lastDeploy === undefined ? {} : { saw: status.lastDeploy }),
      },
      ...(again ? { again: true } : {}),
    });
  };

  const nothing =
    notCommitted.length === 0 &&
    toPull.length === 0 &&
    inBoth.length === 0 &&
    notFit.length === 0 &&
    books.length === 0;

  const canCommit =
    message.trim() !== '' &&
    !busy &&
    !unsignedYet &&
    (ticked.length > 0 || tickedBooks.length > 0 || merging !== undefined) &&
    (merging?.unsettled.length ?? 0) === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pt-1 pb-2">
        {/* With nothing changed the main area says so; a narrow page draws
            no main area, and the list says it there. */}
        {nothing && merging === undefined && (
          <Quiet className="lg:hidden">{calmWords(status)}</Quiet>
        )}

        {made !== undefined && (
          <div className="flex flex-col gap-1 px-3 py-2 text-xs text-ink-secondary">
            <p>
              Committed <span className="mono text-ink">{shortCommit(made.commit)}</span>, pushed to{' '}
              {made.branch}.
            </p>
            {made.pullRequest !== undefined && (
              <a
                href={made.pullRequest}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 self-start text-accent-text underline underline-offset-2"
              >
                Open pull request <ExternalLink size={12} />
              </a>
            )}
            {made.notWhole.map((one) => (
              <p key={one.agentId}>
                {one.agentId} was committed but isn't ready to deploy. {one.why}
              </p>
            ))}
            {made.kept.map((one) => (
              <p key={one.path}>
                Kept <span className="mono">{one.path}</span> even though {one.agentId} no longer
                uses it.
              </p>
            ))}
          </div>
        )}

        {merging !== undefined && (
          <div className="px-3 py-2 text-[13px] text-ink-secondary">
            <p>
              Merging <span className="mono text-xs text-ink">{merging.branch}</span> (
              {shortCommit(merging.commit)}).{' '}
              {merging.unsettled.length > 0
                ? `Resolve the remaining conflicts (${String(merging.unsettled.length)}) below by choosing Ours or Theirs.`
                : 'All conflicts are resolved. Commit to finish the merge.'}
            </p>
            <Button
              small
              look="quiet"
              className="mt-1 -ml-2"
              disabled={busy}
              onClick={() => {
                void act.run('Aborting the merge', 'merge', { abort: true });
              }}
            >
              Abort merge
            </Button>
          </div>
        )}

        {(notCommitted.length > 0 || merging?.unsettled.length === 0) && (
          <>
            <GroupHead
              word="Not committed"
              count={notCommitted.length}
              open={open('notCommitted')}
              onToggle={() => {
                toggle('notCommitted');
              }}
              beside={
                writes && merging === undefined && notCommitted.length > 0 ? (
                  <LineTick
                    checked={ticked.length === notCommitted.length}
                    some={ticked.length > 0}
                    label="Include all uncommitted agents"
                    onChange={(next) => {
                      setUnticked(
                        next ? new Set() : new Set(notCommitted.map((one) => one.agentId)),
                      );
                    }}
                  />
                ) : undefined
              }
            />
            {open('notCommitted') &&
              notCommitted.map((one) => (
                <AgentLine
                  key={one.agentId}
                  agentId={one.agentId}
                  sign={one.change}
                  counts={counts.get(blockKey('notCommitted', one.agentId))}
                  chosen={chosen?.key === blockKey('notCommitted', one.agentId)}
                  onChoose={() => {
                    onChoose(blockKey('notCommitted', one.agentId));
                  }}
                  tick={
                    writes && merging === undefined
                      ? {
                          checked: !unticked.has(one.agentId),
                          label: `Include ${one.agentId} in this commit`,
                          onChange: (next) => {
                            const now = new Set(unticked);
                            if (next) now.delete(one.agentId);
                            else now.add(one.agentId);
                            setUnticked(now);
                          },
                        }
                      : undefined
                  }
                  actions={
                    <Menu
                      trigger={
                        <button
                          type="button"
                          aria-label={`More for ${one.agentId}`}
                          className="flex size-6 items-center justify-center rounded text-ink-muted hover:bg-sunken hover:text-ink"
                        >
                          <MoreHorizontal size={14} />
                        </button>
                      }
                    >
                      {one.change !== 'removed' && (
                        <MenuItem
                          onSelect={() => {
                            void navigate({ to: '/agents/$', params: { _splat: one.agentId } });
                          }}
                        >
                          Open agent
                        </MenuItem>
                      )}
                      {one.change !== 'new' && (
                        <MenuItem
                          onSelect={() => {
                            setTyped('');
                            setDiscarding(one.agentId);
                          }}
                        >
                          {follows ? 'Restore' : 'Discard the change'}
                        </MenuItem>
                      )}
                    </Menu>
                  }
                />
              ))}
          </>
        )}

        {toPull.length > 0 && (
          <>
            <GroupHead
              word="To pull"
              count={toPull.length}
              open={open('toPull')}
              onToggle={() => {
                toggle('toPull');
              }}
            />
            {open('toPull') &&
              toPull.map((one) => (
                <AgentLine
                  key={one.agentId}
                  agentId={one.agentId}
                  sign={one.change}
                  counts={counts.get(blockKey('toPull', one.agentId))}
                  chosen={chosen?.key === blockKey('toPull', one.agentId)}
                  onChoose={() => {
                    onChoose(blockKey('toPull', one.agentId));
                  }}
                  tick={
                    one.change === 'removed' && !synced
                      ? {
                          checked: removals.has(one.agentId),
                          label: `Remove ${one.agentId} when pulling`,
                          word: 'remove',
                          onChange: (next) => {
                            const now = new Set(removals);
                            if (next) now.add(one.agentId);
                            else now.delete(one.agentId);
                            setRemovals(now);
                          },
                        }
                      : undefined
                  }
                />
              ))}
          </>
        )}

        {inBoth.length > 0 && (
          <>
            <GroupHead
              word="In both"
              count={inBoth.length}
              open={open('inBoth')}
              onToggle={() => {
                toggle('inBoth');
              }}
            />
            {mergedFiles !== undefined && inBoth.includes(mergedFiles.agentId) && (
              <div className="flex flex-col gap-1.5 px-3 pb-2 text-xs text-ink-secondary">
                <p>
                  The draft for <span className="mono text-ink">{mergedFiles.agentId}</span>{' '}
                  contains only the merged source.{' '}
                  {mergedFiles.paths.length === 1 ? 'One file differs' : 'Other files differ'} from
                  the deployed package. To include {mergedFiles.paths.length === 1 ? 'it' : 'them'}{' '}
                  in the deployment, save the merge to a folder and deploy from there. Affected
                  files: <span className="mono text-ink">{mergedFiles.paths.join(', ')}</span>.
                </p>
                <p className="mono text-[11px] break-all text-ink">
                  {cliCommand('git restore', `${mergedFiles.agentId} --merge --to FOLDER`)}
                </p>
                <span>
                  <Button
                    small
                    look="plain"
                    onClick={() => {
                      openDraft(mergedFiles.agentId);
                    }}
                  >
                    Open the draft
                  </Button>
                </span>
              </div>
            )}
            {open('inBoth') &&
              inBoth.map((agentId) => {
                const offered = offeredFor(status, agentId);
                // In a namespace that writes, an agent is settled once a
                // pull or a merge has left it as it runs: until then the
                // line says so, and offers nothing that would be refused.
                const now = follows || leftApart(status, agentId);
                return (
                  <AgentLine
                    key={agentId}
                    agentId={agentId}
                    sign="in both"
                    counts={counts.get(blockKey('inBoth', agentId))}
                    chosen={chosen?.key === blockKey('inBoth', agentId)}
                    onChoose={() => {
                      onChoose(blockKey('inBoth', agentId));
                    }}
                    under={
                      !now
                        ? 'Pull first. The deployed version will keep running until you resolve the conflict.'
                        : offered === undefined
                          ? undefined
                          : `Ours keeps the deployed version. Theirs takes the version at ${shortCommit(offered)}.`
                    }
                    beside={
                      !now ? undefined : follows ? (
                        <Button
                          small
                          look="plain"
                          className="h-6"
                          disabled={busy}
                          onClick={() => {
                            setTyped('');
                            setTaking(agentId);
                          }}
                        >
                          Theirs
                        </Button>
                      ) : (
                        <span className="flex items-stretch">
                          <Button
                            small
                            look="plain"
                            className="h-6 rounded-r-none"
                            disabled={busy}
                            onClick={() => void mergeDraft(agentId)}
                          >
                            Merge
                          </Button>
                          <Menu
                            trigger={
                              <Button
                                small
                                look="plain"
                                aria-label={`Ours or Theirs for ${agentId}`}
                                className="h-6 rounded-l-none border-l-0 px-1"
                                disabled={busy}
                              >
                                <ChevronDown size={13} />
                              </Button>
                            }
                          >
                            <MenuItem
                              onSelect={() => {
                                void restore(agentId, 'ours', offered);
                              }}
                            >
                              Ours: keep the deployed version
                            </MenuItem>
                            <MenuItem
                              onSelect={() => {
                                setTyped('');
                                setTaking(agentId);
                              }}
                            >
                              Theirs: use the repository version
                            </MenuItem>
                          </Menu>
                        </span>
                      )
                    }
                  />
                );
              })}
          </>
        )}

        {notFit.length > 0 && (
          <>
            <GroupHead
              word="Not fit to land"
              count={notFit.length}
              open={open('notFit')}
              onToggle={() => {
                toggle('notFit');
              }}
            />
            {open('notFit') && (
              <div className="pb-1">
                {notFit.map((one) => (
                  <AgentLine
                    key={one.agentId}
                    agentId={one.agentId}
                    sign="not fit"
                    chosen={chosen?.key === blockKey('notFit', one.agentId)}
                    onChoose={() => {
                      onChoose(blockKey('notFit', one.agentId));
                    }}
                    under={one.why}
                  />
                ))}
                {deploying.map((one) => (
                  <div
                    key={one.id}
                    className="flex items-center gap-2 py-1 pr-3 pl-7 text-xs text-ink-muted"
                  >
                    <span className="min-w-0 flex-1">
                      A deployment from source started <Moment at={one.began} /> and hasn't reported
                      a result. It may still deploy agents here.
                    </span>
                    <Button
                      small
                      look="quiet"
                      disabled={busy}
                      onClick={() => {
                        void act.run('Forgetting', 'deploy', { forget: one.id });
                      }}
                    >
                      Forget
                    </Button>
                  </div>
                ))}
                {/* A deploy from source compiles what the namespace's own
                    commit holds, so it is offered once a pull has left one
                    of these as it is. */}
                {writes &&
                  (notFit.some((one) => leftApart(status, one.agentId)) ? (
                    <div className="pt-1 pr-3 pl-7">
                      <Button
                        small
                        look="plain"
                        disabled={busy}
                        onClick={() => {
                          setDeployAsked(true);
                        }}
                      >
                        {deploying.length > 0 ? 'Deploy again' : 'Deploy'}
                      </Button>
                    </div>
                  ) : (
                    <p className="pt-0.5 pr-3 pl-7 text-xs text-ink-muted">
                      Pull keeps the current versions. After pulling, choose Deploy to compile these
                      agents from source.
                    </p>
                  ))}
              </div>
            )}
          </>
        )}

        {/* THE NOTEBOOKS, carried with the agents: one group for all of
            them, each line by where its notebook stands. A notebook
            that is not committed has its tick, as an agent has. */}
        {books.length > 0 && (
          <>
            <GroupHead
              word="Notebooks and files"
              count={books.length}
              open={open('notebooks')}
              onToggle={() => {
                toggle('notebooks');
              }}
              beside={
                writes && merging === undefined && booksNotCommitted.length > 0 ? (
                  <LineTick
                    checked={tickedBooks.length === booksNotCommitted.length}
                    some={tickedBooks.length > 0}
                    label="Commit all Markdown and file changes"
                    onChange={(next) => {
                      setUntickedBooks(
                        next ? new Set() : new Set(booksNotCommitted.map((one) => one.name)),
                      );
                    }}
                  />
                ) : undefined
              }
            />
            {open('notebooks') &&
              books.map((book) => {
                const key = notebookKey(book.group, book.name);
                // What the namespace holds of it can be opened; what was
                // changed here can be thrown away, but for one that the
                // repository never held.
                const heldHere =
                  !book.name.startsWith('file:') &&
                  !(book.group === 'toPull' && book.change === 'new') &&
                  book.change !== 'removed';
                const discards = book.group !== 'toPull' && book.change !== 'new';
                return (
                  <AgentLine
                    key={key}
                    agentId={book.name.replace(/^file:/, '')}
                    notebook
                    sign={book.group === 'inBoth' ? 'in both' : book.change}
                    counts={counts.get(key)}
                    chosen={chosen?.key === key}
                    onChoose={() => {
                      onChoose(key);
                    }}
                    tick={
                      book.group === 'notCommitted' && writes && merging === undefined
                        ? {
                            checked: !untickedBooks.has(book.name),
                            label: `Commit ${book.name}`,
                            onChange: (next) => {
                              const now = new Set(untickedBooks);
                              if (next) now.delete(book.name);
                              else now.add(book.name);
                              setUntickedBooks(now);
                            },
                          }
                        : undefined
                    }
                    beside={
                      book.group === 'toPull' ? (
                        <span className="shrink-0 text-[11px] text-ink-muted">to pull</span>
                      ) : undefined
                    }
                    actions={
                      heldHere || discards ? (
                        <Menu
                          trigger={
                            <button
                              type="button"
                              aria-label={`More for ${book.name}`}
                              className="flex size-6 items-center justify-center rounded text-ink-muted hover:bg-sunken hover:text-ink"
                            >
                              <MoreHorizontal size={14} />
                            </button>
                          }
                        >
                          {heldHere && (
                            <MenuItem
                              onSelect={() => {
                                void navigate({
                                  to: '/notebooks/$',
                                  params: { _splat: `namespace/${book.name}` },
                                });
                              }}
                            >
                              Open notebook
                            </MenuItem>
                          )}
                          {discards && (
                            <MenuItem
                              onSelect={() => {
                                setDiscardingBook(book.name);
                              }}
                            >
                              {follows ? 'Restore' : 'Discard the change'}
                            </MenuItem>
                          )}
                        </Menu>
                      ) : undefined
                    }
                  />
                );
              })}
          </>
        )}
      </div>

      {/* THE FOOT, always in sight: what the last act told, what is going
          on, the branch with the button that fetches or pulls, the
          commit's message and its button, and the commit the namespace
          is at. */}
      <div className="shrink-0 border-t">
        {(act.state.running !== undefined ||
          act.state.lines.length > 0 ||
          act.state.trouble !== undefined) && (
          <div className="max-h-44 overflow-y-auto px-3 pt-2">
            <ActLines state={act.state} />
          </div>
        )}
        <StateLines status={status} />
        <div className="flex items-center gap-2 px-3 pt-2">
          {branch}
          <RemoteButton
            status={status}
            busy={busy}
            fetching={fetching}
            onFetch={fetch}
            onPull={() => void pull()}
          />
        </div>
        {writes && (
          <form
            className="flex flex-col gap-2 px-3 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (canCommit) void commit();
            }}
          >
            {unsigned && (
              <div className="flex gap-2">
                <Field
                  value={signName}
                  aria-label="The name the commits carry"
                  placeholder="Your name, for the commits"
                  autoComplete="name"
                  onChange={(event) => {
                    setSignName(event.target.value);
                  }}
                />
                <Field
                  value={signEmail}
                  aria-label="The email the commits carry"
                  placeholder="Email"
                  autoComplete="email"
                  onChange={(event) => {
                    setSignEmail(event.target.value);
                  }}
                />
              </div>
            )}
            <textarea
              value={message}
              rows={3}
              aria-label="The commit's message"
              placeholder={`Message (${COMMAND_KEY}Enter to commit)`}
              onChange={(event) => {
                setMessage(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  if (canCommit) void commit();
                }
              }}
              className="min-h-[68px] w-full resize-y rounded-md border border-line-strong bg-sunken px-2.5 py-1.5 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            />
            <div className="flex items-stretch">
              <Button
                look="main"
                type="submit"
                className="min-w-0 flex-1 rounded-r-none"
                disabled={!canCommit}
              >
                <Check size={14} className="shrink-0" />
                <span className="truncate">Commit to {status.branch}</span>
              </Button>
              <Menu
                trigger={
                  <Button
                    look="main"
                    aria-label="More ways to commit"
                    className="rounded-l-none border-l border-l-on-accent/30 px-1.5"
                    disabled={busy || merging !== undefined}
                  >
                    <ChevronDown size={14} />
                  </Button>
                }
              >
                <MenuItem
                  onSelect={() => {
                    setBranchName('');
                    setNaming(true);
                  }}
                >
                  Commit to a new branch…
                </MenuItem>
                <MenuItem
                  disabled={!canCommit}
                  onSelect={() => {
                    void commit(true);
                  }}
                >
                  Commit and remove files no agent uses anymore
                </MenuItem>
              </Menu>
            </div>
          </form>
        )}
        <LevelLine status={status} />
      </div>

      <Sheet
        open={naming}
        onOpenChange={setNaming}
        title="Commit to a new branch"
        description="Switch the namespace to the new branch and push this commit to it."
        width={440}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const name = branchName.trim();
            if (name === '' || message.trim() === '' || unsignedYet) return;
            setNaming(false);
            void gateway
              .gitBranch({ client: plane, body: { name } })
              .then((result) => {
                unwrap(result, 'the new branch');
                return commit();
              })
              .catch((error: unknown) => {
                act.refuse(wordsOf(error));
              });
          }}
        >
          <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
            Name
            <Field
              autoFocus
              value={branchName}
              spellCheck={false}
              className="mono"
              onChange={(event) => {
                setBranchName(event.target.value);
              }}
            />
          </label>
          {message.trim() === '' && <ErrorLine>Enter a commit message.</ErrorLine>}
          {message.trim() !== '' && unsignedYet && (
            <ErrorLine>Set the author name and email before committing.</ErrorLine>
          )}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setNaming(false);
              }}
            >
              Cancel
            </Button>
            <Button
              look="main"
              type="submit"
              disabled={branchName.trim() === '' || message.trim() === '' || unsignedYet}
            >
              Commit
            </Button>
          </div>
        </form>
      </Sheet>

      <Sheet
        open={discarding !== undefined}
        onOpenChange={() => {
          setDiscarding(undefined);
        }}
        title={`Discard changes to ${discarding ?? ''}?`}
        description={`This will replace the uncommitted version in ${NAMESPACE} on ${planeWhere(standing, PLANE_ADDRESS)} with the version from the current commit.`}
        width={480}
      >
        <div className="flex flex-col gap-3">
          {careful && (
            <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
              Type the namespace's name to confirm
              <Field
                autoFocus
                value={typed}
                placeholder={NAMESPACE}
                className="mono"
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            </label>
          )}
          <DialogButtons
            verb="Discard"
            danger
            disabled={careful && typed !== NAMESPACE}
            onCancel={() => {
              setDiscarding(undefined);
            }}
            onGo={() => {
              const agentId = discarding;
              setDiscarding(undefined);
              if (agentId !== undefined) void restore(agentId, 'discard');
            }}
          />
        </div>
      </Sheet>

      <Sheet
        open={discardingBook !== undefined}
        onOpenChange={() => {
          setDiscardingBook(undefined);
        }}
        title={`Discard changes to ${discardingBook ?? ''}?`}
        description={`Restore the notebook from the current commit in ${NAMESPACE}. This discards any uncommitted edits saved there.`}
        width={480}
      >
        <DialogButtons
          verb="Discard"
          danger
          onCancel={() => {
            setDiscardingBook(undefined);
          }}
          onGo={() => {
            const name = discardingBook;
            setDiscardingBook(undefined);
            if (name !== undefined) void restoreBook(name);
          }}
        />
      </Sheet>

      <Sheet
        open={taking !== undefined}
        onOpenChange={() => {
          setTaking(undefined);
        }}
        title={`Replace ${taking ?? ''} with the repository version?`}
        description={`This will overwrite the uncommitted version running in ${NAMESPACE} on ${planeWhere(standing, PLANE_ADDRESS)} with the version from the repository.`}
        width={480}
      >
        <div className="flex flex-col gap-3">
          {careful && (
            <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
              Type the namespace's name to confirm
              <Field
                autoFocus
                value={typed}
                placeholder={NAMESPACE}
                className="mono"
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            </label>
          )}
          <DialogButtons
            verb="Take theirs"
            danger
            disabled={careful && typed !== NAMESPACE}
            onCancel={() => {
              setTaking(undefined);
            }}
            onGo={() => {
              const agentId = taking;
              setTaking(undefined);
              if (agentId !== undefined) {
                void restore(agentId, 'theirs', offeredFor(status, agentId));
              }
            }}
          />
        </div>
      </Sheet>

      <Sheet
        open={deployAsked}
        onOpenChange={setDeployAsked}
        title="Deploy from source"
        description="The platform will compile these agents from the current commit, run their live tests and deploy them. Each agent can take several minutes. Tests may ask you to sign in or supply settings."
        width={500}
      >
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-1 text-[13px]">
            {notFit.map((one) => (
              <li key={one.agentId}>
                <span className="mono text-xs text-ink">{one.agentId}</span>
                <span className="text-ink-muted"> · {one.why}</span>
              </li>
            ))}
          </ul>
          <DialogButtons
            verb="Deploy"
            onCancel={() => {
              setDeployAsked(false);
            }}
            onGo={() => {
              setDeployAsked(false);
              void deploy(deploying.length > 0);
            }}
          />
        </div>
      </Sheet>
    </div>
  );
}
