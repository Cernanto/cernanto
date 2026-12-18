// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, GitBranch } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { PLANE_ADDRESS, plane, unwrap, wordsOf } from '../../api/plane.js';
import {
  ASKS_GIT,
  keys,
  useGitBranches,
  useGitPlan,
  useGitRemote,
  useGitStatus,
} from '../../api/queries.js';
import {
  Button,
  cx,
  ErrorLine,
  Field,
  Menu,
  MenuItem,
  MenuLabel,
  MenuLine,
  Quiet,
  Sheet,
} from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type {
  GitLogCommit,
  GitMergeResult,
  GitPlanResult,
  GitPullResult,
  GitStatus,
} from '../../gateway/types.gen.js';
import {
  changedAgents,
  commits,
  notCommittedCount,
  planCount,
  repositoryName,
  shortCommit,
  standsOn,
  toPullCount,
} from '../../model/git.js';
import { isPlayground, planeWhere } from '../../model/plane.js';
import { ALL_NAMESPACES, goToNamespace, NAMESPACE } from '../../state/namespace.js';
import { usePlane } from '../../state/plane.js';
import { usePref } from '../../state/prefs.js';
import { useGitAct } from './act.js';
import type { GitAct } from './act.js';
import { Changes } from './changes.js';
import { CommitShown, History } from './history.js';
import { LevelLine, RemoteButton, StateLines, useFetch } from './foot.js';
import { ActLines, Connect } from './repository.js';
import { ChangesShown } from './shown.js';
import type { Chosen } from './shown.js';

// The Git screen: what changed in the namespace, the commit, the pull,
// the history, and the way to another branch. It is laid out as the
// editors lay their own out: a panel with two tabs, its list, and at
// its foot the branch and what is done, with every change in the main
// area beside it. It is of the
// namespace the page stands in. Under every namespace at once it is a
// table that reads, and acts in none.

/** The two views of the list. */
type View = 'changes' | 'history';

/** A plan's lines as a dialog shows them, the removals each under a
 * tick of its own, which is the removal's word. */
function PlanLines({
  plan,
  removals,
  onRemovals,
}: {
  plan: GitPlanResult;
  removals: Set<string>;
  onRemovals: (next: Set<string>) => void;
}): ReactNode {
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      <p className="text-ink">{planCount(plan.lines, plan.notebooks)}.</p>
      {plan.lines.map((line) =>
        line.does === 'remove' ? (
          <label key={line.agentId} className="flex items-center gap-2 text-ink">
            <input
              type="checkbox"
              checked={removals.has(line.agentId)}
              onChange={(event) => {
                const now = new Set(removals);
                if (event.target.checked) now.add(line.agentId);
                else now.delete(line.agentId);
                onRemovals(now);
              }}
              className="size-4 accent-[var(--color-accent)]"
            />
            Remove <span className="mono text-xs">{line.agentId}</span>
          </label>
        ) : (
          <div key={line.agentId} className="flex gap-3">
            <span className="w-14 shrink-0 text-ink-muted">
              {line.does === 'land' ? 'deploy' : 'leave'}
            </span>
            <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{line.agentId}</span>
            <span className="shrink-0 text-xs text-ink-muted">{line.why ?? line.change}</span>
          </div>
        ),
      )}
      {plan.notebooks.map((line) => (
        <div key={`notebook:${line.name}`} className="flex gap-3">
          <span className="w-14 shrink-0 text-ink-muted">{line.does}</span>
          <span className="mono min-w-0 flex-1 break-all text-xs text-ink">
            {line.name.startsWith('file:') ? `file ${line.name.slice(5)}` : `notebook ${line.name}`}
          </span>
          <span className="shrink-0 text-xs text-ink-muted">{line.why ?? line.change}</span>
        </div>
      ))}
    </div>
  );
}

/** The dialog before a switch or a merge: what it replaces, removes and
 * deploys, read from the plane when the dialog opens, and its button,
 * the act's own verb. On a plane that is no playground's, a plan that
 * removes an agent waits for the namespace's name to be typed. */
function PlanSheet({
  act,
  what,
  to,
  onClose,
}: {
  act: GitAct;
  what: 'switch' | 'merge';
  /** The branch, the tag or the commit; none while the dialog is closed. */
  to: string | undefined;
  onClose: () => void;
}): ReactNode {
  const [standing] = usePlane();
  const careful = !isPlayground(standing);
  const plan = useGitPlan(what, to, to !== undefined);
  const [removals, setRemovals] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState('');
  useEffect(() => {
    setRemovals(new Set());
    setTyped('');
  }, [to]);
  const go = (shown: GitPlanResult): void => {
    const body = { plan: shown.plan, removals: [...removals] };
    onClose();
    if (what === 'switch') {
      void act.run<GitPullResult>('Switching', 'switch', { to, ...body });
    } else {
      void act.run<GitMergeResult>('Merging', 'merge', { branch: to, ...body });
    }
  };
  const verb = what === 'switch' ? 'Switch' : 'Merge';
  return (
    <Sheet
      open={to !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={what === 'switch' ? `Switch to ${to ?? ''}` : `Merge ${to ?? ''} into this branch`}
      description={`On ${planeWhere(standing, PLANE_ADDRESS)}, in the namespace ${NAMESPACE}.`}
      width={520}
    >
      <div className="flex flex-col gap-3">
        {plan.isLoading && <p className="text-[13px] text-ink-muted">Reading the repository…</p>}
        {plan.isError && <ErrorLine>{wordsOf(plan.error)}</ErrorLine>}
        {plan.data !== undefined && (
          <>
            <PlanLines plan={plan.data} removals={removals} onRemovals={setRemovals} />
            {careful && removals.size > 0 && (
              <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
                Type the namespace's name to confirm the removals
                <Field
                  value={typed}
                  placeholder={NAMESPACE}
                  className="mono"
                  onChange={(event) => {
                    setTyped(event.target.value);
                  }}
                />
              </label>
            )}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button look="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button
            look="main"
            disabled={
              plan.data === undefined || (careful && removals.size > 0 && typed !== NAMESPACE)
            }
            onClick={() => {
              if (plan.data !== undefined) go(plan.data);
            }}
          >
            {verb}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

/** The branch, as a dropdown: the branches with the one the namespace is
 * on ticked, the tags, and, where the namespace commits, the making of
 * a new branch and the merge of another into this one. */
function BranchDropdown({
  status,
  busy,
  onSwitch,
  onNew,
  onMerge,
}: {
  status: GitStatus;
  busy: boolean;
  onSwitch: (to: string) => void;
  onNew: () => void;
  onMerge: () => void;
}): ReactNode {
  const refs = useGitBranches();
  const [filter, setFilter] = useState('');
  const narrowed = (name: string): boolean => filter.trim() === '' || name.includes(filter.trim());
  const branches = (refs.data?.branches ?? []).filter((one) => narrowed(one.name));
  const tags = (refs.data?.tags ?? []).filter((one) => narrowed(one.name));
  const on = standsOn(status);
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          disabled={busy}
          aria-label={`On ${on}. Choose a branch or a tag`}
          className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-left text-xs text-ink hover:bg-hover disabled:opacity-50"
        >
          <GitBranch size={14} className="shrink-0 text-ink-muted" />
          <span className="min-w-0 truncate">
            <span className="text-ink-muted">{repositoryName(status.place)} / </span>
            <span className="mono">{on}</span>
          </span>
          <ChevronDown size={13} className="shrink-0 text-ink-muted" />
        </button>
      }
    >
      <div className="p-1">
        <Field
          value={filter}
          placeholder="Filter"
          aria-label="Filter the branches and the tags"
          spellCheck={false}
          onChange={(event) => {
            setFilter(event.target.value);
          }}
          onKeyDown={(event) => {
            // The menu's own keys would take the letters typed here.
            event.stopPropagation();
          }}
        />
      </div>
      <div className="max-h-[46vh] overflow-y-auto">
        {branches.length > 0 && <MenuLabel>Branches</MenuLabel>}
        {branches.map((one) => (
          <MenuItem
            key={one.name}
            icon={one.name === status.branch ? <Check size={14} /> : <span />}
            hint={one.subject}
            disabled={one.name === status.branch}
            onSelect={() => {
              onSwitch(one.name);
            }}
          >
            <span className="mono text-xs">{one.name}</span>
          </MenuItem>
        ))}
        {tags.length > 0 && <MenuLabel>Tags</MenuLabel>}
        {tags.map((one) => (
          <MenuItem
            key={one.name}
            icon={status.stands?.tag === one.name ? <Check size={14} /> : <span />}
            disabled={status.stands?.tag === one.name}
            onSelect={() => {
              onSwitch(one.name);
            }}
          >
            <span className="mono text-xs">{one.name}</span>
          </MenuItem>
        ))}
      </div>
      {status.writes !== false && (
        <>
          <MenuLine />
          <MenuItem onSelect={onNew}>New branch…</MenuItem>
          {status.branch !== undefined && (
            <MenuItem disabled={(refs.data?.branches ?? []).length < 2} onSelect={onMerge}>
              Merge a branch into {status.branch}…
            </MenuItem>
          )}
        </>
      )}
    </Menu>
  );
}

/** Which version runs where: a line for each namespace of the plane
 * that has a repository. The page reads, and acts in no namespace: a
 * press on a line opens that namespace's own Git screen. */
function EveryNamespace({ statuses }: { statuses: GitStatus[] }): ReactNode {
  if (statuses.length === 0) {
    return (
      <Quiet className="flex-1">
        No namespace of this plane has a repository. Choose a namespace in the bar to connect one.
      </Quiet>
    );
  }
  return (
    <div className="min-w-0 flex-1 overflow-auto p-6">
      <h1 className="text-[17px] font-bold tracking-tight text-ink">Git</h1>
      <p className="mt-1 text-[13px] text-ink-muted">
        Which commit each namespace is at. Choose a line to open that namespace.
      </p>
      <table className="mt-4 w-full max-w-[980px] text-left text-[13px]">
        <thead className="text-[11px] tracking-wider text-ink-muted uppercase">
          <tr className="border-b">
            {[
              'Namespace',
              'Repository',
              'On',
              'At',
              'Sync',
              'Not committed',
              'To pull',
              'Ready',
            ].map((word) => (
              <th key={word} className="py-2 pr-4 font-semibold">
                {word}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {statuses.map((status) => (
            <tr
              key={status.namespace}
              className="cursor-pointer border-b hover:bg-hover"
              onClick={() => {
                if (status.namespace !== undefined) goToNamespace(status.namespace, '#/git');
              }}
            >
              <td className="py-2 pr-4 font-semibold text-ink">{status.namespace}</td>
              <td className="py-2 pr-4 text-ink">{repositoryName(status.place)}</td>
              <td className="mono py-2 pr-4 text-xs text-ink">{standsOn(status)}</td>
              <td className="mono py-2 pr-4 text-xs text-ink">
                {shortCommit(status.level?.commit) || '-'}
              </td>
              <td className="py-2 pr-4 text-ink-secondary">{status.sync?.status ?? 'none'}</td>
              <td className="figures py-2 pr-4 text-ink">{notCommittedCount(status)}</td>
              <td className="figures py-2 pr-4 text-ink">{toPullCount(status)}</td>
              <td className="py-2 pr-4 text-ink-secondary">
                {status.ready === false ? 'starting' : 'ready'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The foot of the panel under the history: the branch, the button
 * that fetches, and the commit the namespace is at. */
function HistoryFoot({
  status,
  act,
  branch,
}: {
  status: GitStatus;
  act: GitAct;
  branch: ReactNode;
}): ReactNode {
  const { fetching, fetch } = useFetch(act);
  const busy = act.state.running !== undefined || status.act !== undefined || fetching;
  return (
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
        <RemoteButton status={status} busy={busy} fetching={fetching} onFetch={fetch} />
      </div>
      <LevelLine status={status} />
    </div>
  );
}

/** The Git screen of the page's namespace. */
export function GitScreen(): ReactNode {
  const status = useGitStatus();
  const remote = useGitRemote(!ALL_NAMESPACES && ASKS_GIT);
  const act = useGitAct();
  const client = useQueryClient();
  const [view, setView] = usePref<View>('git.view', 'changes');
  const [chosen, setChosen] = useState<Chosen | undefined>(undefined);
  const [commit, setCommit] = useState<GitLogCommit | undefined>(undefined);
  const [switchTo, setSwitchTo] = useState<string | undefined>(undefined);
  const [mergeOf, setMergeOf] = useState<string | undefined>(undefined);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [merging, setMerging] = useState(false);
  const [history, setHistory] = usePref<string | null>('git.history.agent', null);
  const refs = useGitBranches(merging);

  if (!ASKS_GIT) {
    return (
      <Quiet className="flex-1">The namespace {NAMESPACE} takes no repository of its own.</Quiet>
    );
  }
  if (ALL_NAMESPACES) {
    if (status.isError) return <ErrorLine className="p-6">{wordsOf(status.error)}</ErrorLine>;
    return <EveryNamespace statuses={status.data?.statuses ?? []} />;
  }
  if (status.isError) return <ErrorLine className="p-6">{wordsOf(status.error)}</ErrorLine>;
  if (status.data === undefined) return <Quiet className="flex-1">…</Quiet>;
  if (status.data.connected !== true) {
    // With no repository the screen is where one is connected.
    return (
      <div className="min-w-0 flex-1 overflow-auto p-6">
        <section className="max-w-[560px]">
          <h1 className="text-[17px] font-bold tracking-tight text-ink">Connect a repository</h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            The namespace {NAMESPACE} has no repository yet. With one, a commit takes its agents as
            they run, and a pull deploys what the repository holds.
          </p>
          <div className="mt-4">
            <Connect />
          </div>
        </section>
      </div>
    );
  }
  const data = status.data;
  const committing = commits(data);
  const branch = (
    <BranchDropdown
      status={data}
      busy={act.state.running !== undefined || data.act !== undefined}
      onSwitch={setSwitchTo}
      onNew={() => {
        setName('');
        setNaming(true);
      }}
      onMerge={() => {
        setMerging(true);
      }}
    />
  );
  return (
    <div className="flex h-full min-w-0 flex-1">
      <aside
        aria-label="The repository"
        className="flex w-[380px] shrink-0 flex-col border-r max-lg:w-full"
      >
        <div
          className="flex h-10 shrink-0 items-stretch border-b"
          role="tablist"
          aria-label="What the panel shows"
        >
          {(
            [
              ['changes', 'Changes', changedAgents(data)],
              ['history', 'History', 0],
            ] as const
          ).map(([value, word, count]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              onClick={() => {
                setView(value);
                if (value === 'changes') setHistory(null);
              }}
              className={cx(
                'relative flex flex-1 items-center justify-center gap-1.5 text-[13px] transition-colors duration-150',
                view === value ? 'font-semibold text-ink' : 'text-ink-muted hover:text-ink',
              )}
            >
              {word}
              {count > 0 && <span className="figures text-xs font-normal">{count}</span>}
              {view === value && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />}
            </button>
          ))}
        </div>
        {view === 'changes' ? (
          <Changes
            status={data}
            remote={remote.data}
            act={act}
            chosen={chosen}
            onChoose={(key) => {
              setChosen({ key, at: Date.now() });
            }}
            branch={branch}
          />
        ) : (
          <>
            <History
              status={data}
              agentId={history ?? undefined}
              chosen={commit?.commit}
              onChoose={setCommit}
              onEvery={() => {
                setHistory(null);
              }}
            />
            <HistoryFoot status={data} act={act} branch={branch} />
          </>
        )}
      </aside>
      <section className="flex min-w-0 flex-1 max-lg:hidden">
        {view === 'changes' ? (
          <ChangesShown status={data} chosen={chosen} />
        ) : (
          <CommitShown commit={commit} status={data} act={act} />
        )}
      </section>

      <PlanSheet
        act={act}
        what="switch"
        to={switchTo}
        onClose={() => {
          setSwitchTo(undefined);
        }}
      />
      <PlanSheet
        act={act}
        what="merge"
        to={mergeOf}
        onClose={() => {
          setMergeOf(undefined);
        }}
      />
      <Sheet
        open={merging}
        onOpenChange={setMerging}
        title={`Merge a branch into ${standsOn(data)}`}
        description="Choose the branch to take. What the merge deploys, removes and leaves is shown before anything is changed."
        width={440}
      >
        <div className="flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto">
          {(refs.data?.branches ?? [])
            .filter((one) => one.name !== data.branch)
            .map((one) => (
              <button
                key={one.name}
                type="button"
                onClick={() => {
                  setMerging(false);
                  setMergeOf(one.name);
                }}
                className="flex min-h-9 flex-col justify-center rounded-md px-2 py-1 text-left hover:bg-hover"
              >
                <span className="mono text-xs text-ink">{one.name}</span>
                <span className="truncate text-xs text-ink-muted">{one.subject}</span>
              </button>
            ))}
        </div>
      </Sheet>
      <Sheet
        open={naming}
        onOpenChange={setNaming}
        title="New branch"
        description={
          committing
            ? `From ${standsOn(data)}, at the commit the namespace is level with. The repository holds it from the first commit that is pushed to it.`
            : 'The namespace goes to the new branch, at the commit it stands at.'
        }
        width={440}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const branch = name.trim();
            if (branch === '') return;
            setNaming(false);
            void gateway
              .gitBranch({ client: plane, body: { name: branch } })
              .then((result) => {
                unwrap(result, 'the new branch');
              })
              .catch((error: unknown) => {
                act.refuse(wordsOf(error));
              })
              .finally(() => {
                void client.invalidateQueries({ queryKey: keys.git });
              });
          }}
        >
          <label className="flex flex-col gap-1 text-[13px] text-ink-secondary">
            Name
            <Field
              autoFocus
              value={name}
              spellCheck={false}
              className="mono"
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setNaming(false);
              }}
            >
              Cancel
            </Button>
            <Button look="main" type="submit" disabled={name.trim() === ''}>
              Create branch
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
