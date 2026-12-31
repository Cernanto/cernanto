// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  agentOfWholeId,
  DEFAULT_NAMESPACE,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  Check,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  CornerUpLeft,
  Ellipsis,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { LIST_FILTERS, patched } from '../../app/search.js';
import type { AgentsSearch, ListFilter, Patch } from '../../app/search.js';
import { wordsOf } from '../../api/plane.js';
import { useAskAgain, useGitStatus } from '../../api/queries.js';
import { TypeWord } from '../../components/agent-type.js';
import {
  AgentName,
  Avatar,
  Chip,
  Count,
  cx,
  IconButton,
  Menu,
  MenuItem,
  MenuLabel,
  Moment,
  Quiet,
  Tag,
  Tip,
} from '../../components/ui.js';
import { WelcomeLink } from '../../components/welcome-link.js';
import { dotOf, idParts, shownTypeOf } from '../../model/agent.js';
import { activeWord, costWord } from '../../model/figures.js';
import { notCommitted } from '../../model/git.js';
import { isActive } from '../../model/plane-agents.js';
import type { PlaneAgents, PlaneAgent } from '../../model/plane-agents.js';
import { composing } from '../../model/keys.js';
import { listMoment } from '../../model/time.js';
import { stepAt, stepLines, useCompiles } from '../../state/compiles.js';
import type { CompileRun } from '../../state/compiles.js';
import { useDrafts } from '../../state/drafts.js';
import type { Draft } from '../../state/drafts.js';
import { ALL_NAMESPACES, holderWords } from '../../state/namespace.js';
import { useClock, useFavorites, usePref } from '../../state/prefs.js';
import { useListBeside } from '../../state/vibe.js';
import { AddMenu } from './add.js';

const route = getRouteApi('/agents');

/** The list's two orders: what is going on, or where an agent lives. */
type Order = 'activity' | 'folder';

interface Part {
  key: string;
  title: string;
  hint?: string;
  agents: PlaneAgent[];
  /** Folded until the reader opens it. */
  foldedAtFirst?: boolean;
}

/** What an entry's line says of a compile this browser started: the
 * step it is at while it runs, and that it failed when it did. The dot
 * stays the running agent's. */
function compileWords(run: CompileRun | undefined): ReactNode {
  if (run === undefined) return undefined;
  if (run.endedAt === undefined) {
    const step = stepAt(stepLines(run.steps));
    return (
      <span className="flex items-center gap-1 text-ink-secondary">
        <span className="ring text-[10px]" />
        compiling
        {step !== undefined && `: ${step}`}
      </span>
    );
  }
  // A compile this window stopped reading did not fail: its outcome shows on the agent.
  if (run.unread === true) return undefined;
  const failed =
    run.status === 'failed' || (run.answer !== undefined && run.answer.status !== 'ok');
  if (!failed) return undefined;
  return (
    <span className="font-semibold text-bad">
      {run.kind === 'compile' ? 'compile failed' : 'deploy failed'}
    </span>
  );
}

/** The line under an agent's name, in the listing's own figures, and
 * the one word of git: an agent that the namespace's repository does
 * not hold as it runs is not committed. */
function EntryLine({
  agent,
  run,
  uncommitted,
}: {
  agent: PlaneAgent;
  run: CompileRun | undefined;
  uncommitted: boolean;
}): ReactNode {
  const line = agent.ls;
  const parts: ReactNode[] = [<TypeWord key="type" type={shownTypeOf(agent)} />];
  const compile = compileWords(run);
  if (compile !== undefined) parts.push(<span key="compile">{compile}</span>);
  if (uncommitted) parts.push(<span key="git">not committed</span>);
  if (line.status !== 'Ready') {
    parts.push(
      <span key="status" className={cx(line.status === 'Failed' && 'font-semibold text-bad')}>
        {line.status}
      </span>,
    );
  }
  if (line.copies > 1) parts.push(`${String(line.copies)} copies`);
  const incoming = line.incomingActive ?? 0;
  const outgoing = line.outgoingActive ?? 0;
  if (incoming > 0 || outgoing > 0) {
    parts.push(
      <span key="active" className="figures flex items-center gap-2 text-ink-secondary">
        {incoming > 0 && (
          <span
            className="flex items-center gap-0.5"
            title="Incoming calls awaiting a reply from this agent"
          >
            <CornerDownRight size={11} aria-label="Active in" /> {activeWord(line, incoming)}
          </span>
        )}
        {outgoing > 0 && (
          <span className="flex items-center gap-0.5" title="Outgoing calls awaiting a reply">
            <CornerUpLeft size={11} aria-label="Active out" /> {activeWord(line, outgoing)}
          </span>
        )}
      </span>,
    );
  }
  if ((line.costUsd ?? 0) > 0)
    parts.push(
      <span key="cost" className="figures">
        {costWord(line.costUsd ?? 0)}
      </span>,
    );
  return (
    <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-ink-muted">
      {parts.map((part, index) => (
        <span key={index} className="flex shrink-0 items-center gap-1.5">
          {index > 0 && <span aria-hidden="true">·</span>}
          {part}
        </span>
      ))}
    </span>
  );
}

/** How tall an entry of the list is: its three lines, and the same for
 * an entry that has two. */
const ENTRY_HEIGHT = 'h-[76px]';

/** One agent of the list: its picture with the dot of its state, its
 * id, the moment of its last call, what its package says it does on a
 * line of its own, a line of what is going on, and a count of what
 * waits for a person. */
function Entry({
  agent,
  chosen,
  search,
  mark,
  favorite,
  onFavorite,
  short,
  draft,
  run,
  uncommitted,
}: {
  agent: PlaneAgent;
  chosen: boolean;
  search: AgentsSearch;
  /** The text the list is filtered by, marked where it matched. */
  mark: string;
  favorite: boolean;
  onFavorite: () => void;
  /** Under a folder's heading the entry is its last part alone. */
  short: boolean;
  /** This browser holds an edit of the agent that was not deployed. */
  draft: boolean;
  /** A compile of the agent this browser started. */
  run: CompileRun | undefined;
  /** The namespace's repository does not hold the agent as it runs. */
  uncommitted: boolean;
}): ReactNode {
  const [clock] = useClock();
  const ground = chosen ? 'var(--ui-chosen)' : 'var(--surface)';
  const waiting = agent.asks.length;
  const bold = waiting > 0 || agent.ls.status === 'Failed';
  const described = agent.entry?.description;
  // Under a namespace's heading, on the page of every namespace, an
  // agent reads by its id there, and is drawn as on its own page.
  const shown = ALL_NAMESPACES ? agentOfWholeId(agent.id).agentId : agent.id;
  return (
    <div
      className={cx(
        'group relative flex items-center',
        ENTRY_HEIGHT,
        chosen ? 'bg-chosen' : 'hover:bg-hover',
      )}
      style={chosen ? undefined : ({ '--surface-entry': ground } as React.CSSProperties)}
    >
      <Link
        to="/agents/$"
        params={{ _splat: agent.id }}
        search={search}
        aria-current={chosen ? 'page' : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-3 pr-3 pl-4 focus-visible:outline-offset-[-2px]"
      >
        <Avatar
          agentId={shown}
          dot={dotOf(agent.ls)}
          status={agent.ls.status}
          ground={chosen ? 'var(--ui-chosen)' : 'var(--surface)'}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            {short ? (
              <span
                className={cx(
                  'min-w-0 flex-1 truncate text-ink',
                  bold ? 'font-bold' : 'font-medium',
                )}
                title={shown}
              >
                <Marked text={idParts(shown).name} mark={mark} />
              </span>
            ) : (
              <AgentName agentId={shown} bold={bold} className="flex-1 text-left" />
            )}
            {agent.lastCallAt !== undefined && (
              <Moment
                at={agent.lastCallAt}
                className="shrink-0 text-[11px] text-ink-muted group-hover:invisible"
              >
                {listMoment(agent.lastCallAt, clock)}
              </Moment>
            )}
          </span>
          {described !== undefined && (
            <span className="truncate text-xs text-ink-secondary" title={described}>
              {described}
            </span>
          )}
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1">
              <EntryLine agent={agent} run={run} uncommitted={uncommitted} />
            </span>
            {draft && (
              <Tag title="Draft saved in this browser. Changes are not deployed.">Draft</Tag>
            )}
            <Count value={waiting} label={`${String(waiting)} waiting for a person`} />
          </span>
        </span>
      </Link>
      {/* A favorite is one namespace's: the page of every namespace keeps none. */}
      <Tip label={favorite ? 'Remove from Favorites' : 'Add to Favorites'}>
        <button
          type="button"
          aria-label={favorite ? 'Remove from Favorites' : 'Add to Favorites'}
          aria-pressed={favorite}
          hidden={ALL_NAMESPACES}
          onClick={onFavorite}
          className={cx(
            'absolute top-1.5 right-1.5 hidden size-6 items-center justify-center rounded-md bg-inherit text-ink-muted group-hover:flex hover:text-ink focus-visible:flex',
            chosen ? 'bg-chosen' : 'bg-hover',
          )}
        >
          <Star size={13} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </Tip>
    </div>
  );
}

/** A new agent that was never deployed: this browser's own, in a
 * lighter print. Nothing of it is on the plane, so it has no dot. */
function DraftEntry({
  draft,
  chosen,
  search,
  run,
  known,
}: {
  draft: Draft;
  chosen: boolean;
  search: AgentsSearch;
  run: CompileRun | undefined;
  /** Whether the plane's listing was read, so that "not deployed" is known. */
  known: boolean;
}): ReactNode {
  const compile = compileWords(run);
  return (
    <Link
      to="/agents/$"
      params={{ _splat: draft.id }}
      search={search}
      aria-current={chosen ? 'page' : undefined}
      className={cx(
        'flex items-center gap-3 pr-3 pl-4 focus-visible:outline-offset-[-2px]',
        ENTRY_HEIGHT,
        chosen ? 'bg-chosen' : 'hover:bg-hover',
      )}
    >
      <Avatar agentId={draft.id} faded />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <AgentName agentId={draft.id} className="text-left opacity-75" />
        <span className="flex items-center gap-2 text-xs text-ink-muted">
          <span className="min-w-0 flex-1 truncate">
            {compile ?? (known ? 'Not deployed' : '')}
          </span>
          <Tag title="Saved in this browser only">Draft</Tag>
        </span>
      </span>
    </Link>
  );
}

/** A text with the part that matched a filter marked. */
function Marked({ text, mark }: { text: string; mark: string }): ReactNode {
  if (mark === '') return text;
  const at = text.toLowerCase().indexOf(mark.toLowerCase());
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-accent/30 text-inherit">
        {text.slice(at, at + mark.length)}
      </mark>
      {text.slice(at + mark.length)}
    </>
  );
}

/** Holds a list's order while the reader is on it, so a click never
 * lands on the agent that just slid into the place: what left is let
 * go, what came stands at the end, and the rest keeps its place until
 * the reader leaves. */
function useHeldOrder(ids: string[], held: boolean): string[] {
  const ref = useRef(ids);
  if (!held) {
    ref.current = ids;
  } else {
    const now = new Set(ids);
    const kept = ref.current.filter((id) => now.has(id));
    const known = new Set(kept);
    ref.current = [...kept, ...ids.filter((id) => !known.has(id))];
  }
  return ref.current;
}

/** The parts of the list, in the order of what is going on. */
function partsByActivity(planeAgents: PlaneAgents, favorites: string[]): Part[] {
  const sampledAt = planeAgents.sampledAt ?? new Date().toISOString();
  const pinned = new Set(favorites);
  const own = planeAgents.agents.filter(
    (agent) => !agent.platform && !agent.pair && !pinned.has(agent.id),
  );
  const byId = (a: PlaneAgent, b: PlaneAgent): number => a.id.localeCompare(b.id);
  const active = own.filter((agent) => isActive(agent, sampledAt)).sort(byId);
  const earlier = own
    .filter((agent) => !isActive(agent, sampledAt))
    .sort((a, b) => {
      if (a.lastCallAt !== undefined && b.lastCallAt !== undefined) {
        return b.lastCallAt.localeCompare(a.lastCallAt) || byId(a, b);
      }
      if (a.lastCallAt !== undefined) return -1;
      if (b.lastCallAt !== undefined) return 1;
      return byId(a, b);
    });
  return [
    {
      key: 'favorites',
      title: 'Favorites',
      agents: favorites
        .map((id) => planeAgents.byId.get(id))
        .filter((agent): agent is PlaneAgent => agent !== undefined),
    },
    {
      key: 'active',
      title: 'Active',
      hint: 'Agents with a call in the last minute, sorted by ID',
      agents: active,
    },
    {
      key: 'earlier',
      title: 'Earlier',
      hint: 'Most recent call first',
      agents: earlier,
    },
    // The two agents of a compile's test run are of the namespace being
    // compiled, and stand in its list while the compile runs, folded.
    {
      key: 'pairs',
      title: 'Test runs',
      hint: 'The tester and the agent under test appear here while the compile runs',
      agents: planeAgents.agents.filter((agent) => agent.pair && !agent.platform).sort(byId),
      foldedAtFirst: true,
    },
  ];
}

/** The parts of the list on the page that shows every namespace at
 * once: one part a namespace, folded, each agent under its own. */
function partsByNamespace(planeAgents: PlaneAgents): Part[] {
  const namespaces = new Map<string, PlaneAgent[]>();
  for (const agent of planeAgents.agents) {
    const namespace = agentOfWholeId(agent.id).namespace;
    const held = namespaces.get(namespace) ?? [];
    held.push(agent);
    namespaces.set(namespace, held);
  }
  const last = (namespace: string): number => (namespace === PLATFORM_NAMESPACE ? 1 : 0);
  const first = (namespace: string): number => (namespace === DEFAULT_NAMESPACE ? 0 : 1);
  return [...namespaces.entries()]
    .sort(([a], [b]) => last(a) - last(b) || first(a) - first(b) || a.localeCompare(b))
    .map(([namespace, agents]) => ({
      key: `namespace:${namespace}`,
      title: namespace,
      hint: `Agents in ${namespace}`,
      agents: agents.sort((a, b) => a.id.localeCompare(b.id)),
      foldedAtFirst: true,
    }));
}

/** The parts of the list as the workspace's tree: a heading a folder. */
function partsByFolder(planeAgents: PlaneAgents): Part[] {
  const folders = new Map<string, PlaneAgent[]>();
  for (const agent of planeAgents.agents) {
    // The platform's agents are listed on the platform's own page.
    if (agent.platform) continue;
    const folder = idParts(agent.id).folder.replace(/\/$/, '') || '(no folder)';
    const held = folders.get(folder) ?? [];
    held.push(agent);
    folders.set(folder, held);
  }
  return [...folders.entries()]
    .sort(([a], [b]) => {
      const platform = (folder: string): number =>
        folder === 'cernanto' || folder.startsWith('cernanto/') ? 1 : 0;
      return platform(a) - platform(b) || a.localeCompare(b);
    })
    .map(([folder, agents]) => ({
      key: `folder:${folder}`,
      title: folder,
      agents: agents.sort((a, b) => a.id.localeCompare(b.id)),
      foldedAtFirst: folder === 'cernanto' || folder.startsWith('cernanto/'),
    }));
}

const NO_FOLDS: Record<string, boolean> = {};

/** The agent list: the head with its buttons, the filters with their
 * counts, and the agents in parts that fold. */
export function AgentList({
  planeAgents,
  chosen,
}: {
  planeAgents: PlaneAgents;
  chosen: string | undefined;
}): ReactNode {
  const search = route.useSearch();
  const navigate = useNavigate();
  const askAgain = useAskAgain();
  const [favorites, toggleFavorite] = useFavorites();
  const beside = useListBeside();
  const [order, setOrder] = usePref<Order>('list.order', 'activity');
  const [folds, setFolds] = usePref<Record<string, boolean>>('list.folds', NO_FOLDS);
  const [searching, setSearching] = useState(search.q !== undefined);
  const [held, setHeld] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const text = search.q ?? '';
  const sampledAt = planeAgents.sampledAt ?? '';

  const setSearch = (next: Patch<AgentsSearch>): void => {
    void navigate({ to: '.', search: (previous) => patched(previous, next), replace: true });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setSearching(true);
        window.setTimeout(() => fieldRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const { drafts } = useDrafts();
  const compiles = useCompiles();
  // Where the page's namespace has a repository, an agent says in one
  // word that it is not committed. The page of every namespace reads
  // no one namespace's status.
  const git = useGitStatus(!ALL_NAMESPACES);
  // The list is three things laid over each other by id: what the plane
  // says, the compiles this browser started, and this browser's drafts.
  // A draft is of the namespace its page stands in, so the page of
  // every namespace lists none.
  const unborn = useMemo(
    () =>
      ALL_NAMESPACES
        ? []
        : Object.values(drafts)
            .filter((draft) => !planeAgents.byId.has(draft.id))
            .sort((a, b) => a.id.localeCompare(b.id)),
    [drafts, planeAgents.byId],
  );
  const own = useMemo(
    () => planeAgents.agents.filter((agent) => !agent.platform && !agent.pair),
    [planeAgents.agents],
  );
  const counts: Record<ListFilter, number> = useMemo(
    () => ({
      active: own.filter((agent) => isActive(agent, sampledAt)).length,
      failed: own.filter((agent) => agent.ls.status === 'Failed').length,
      waiting: planeAgents.agents.filter((agent) => agent.asks.length > 0).length,
      drafts: Object.keys(drafts).length,
    }),
    [own, planeAgents.agents, sampledAt, drafts],
  );

  const keep = (agent: PlaneAgent): boolean => {
    if (text !== '' && !agent.id.toLowerCase().includes(text.toLowerCase())) return false;
    if (search.filter === 'active') return isActive(agent, sampledAt);
    if (search.filter === 'failed') return agent.ls.status === 'Failed';
    if (search.filter === 'waiting') return agent.asks.length > 0;
    if (search.filter === 'drafts') return drafts[agent.id] !== undefined;
    return true;
  };
  const shownUnborn = unborn.filter(
    (draft) =>
      (text === '' || draft.id.toLowerCase().includes(text.toLowerCase())) &&
      (search.filter === undefined || search.filter === 'drafts'),
  );
  const narrowed = text !== '' || search.filter !== undefined;
  // A plane that holds nothing of the reader's, deployed or drafted, and no failed reading.
  const newcomer =
    !planeAgents.loading &&
    (planeAgents.error === null || planeAgents.error === undefined) &&
    own.length === 0 &&
    unborn.length === 0 &&
    !narrowed;
  const parts = (
    ALL_NAMESPACES
      ? partsByNamespace(planeAgents)
      : order === 'folder'
        ? partsByFolder(planeAgents)
        : partsByActivity(planeAgents, favorites)
  )
    .map((part) => ({ ...part, agents: part.agents.filter(keep) }))
    .filter((part) => part.agents.length > 0);
  const flat = parts.flatMap((part) => part.agents.map((agent) => agent.id));
  const heldOrder = useHeldOrder(flat, held);
  const place = new Map(heldOrder.map((id, index) => [id, index]));
  const remaining = new Set(flat).size;
  // Of the agents this list holds: the page's own. The platform's, which
  // a page of a namespace reads beside them, stand on the platform's page.
  const listed = ALL_NAMESPACES
    ? planeAgents.agents.length
    : planeAgents.agents.filter((agent) => !agent.platform).length;

  const folded = (part: Part): boolean =>
    narrowed ? false : (folds[part.key] ?? part.foldedAtFirst === true);

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex h-12 shrink-0 items-center gap-1 pr-2 pl-4">
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight text-ink">
          Agents
        </h1>
        {/* The page of every namespace has one order, a part a namespace. */}
        {!ALL_NAMESPACES && (
          <Menu
            align="start"
            trigger={
              <IconButton label="Options">
                <Ellipsis size={16} />
              </IconButton>
            }
          >
            <MenuLabel>Order</MenuLabel>
            <MenuItem
              icon={order === 'activity' ? <Check size={14} /> : undefined}
              hint="What is going on"
              onSelect={() => {
                setOrder('activity');
              }}
            >
              By activity
            </MenuItem>
            <MenuItem
              icon={order === 'folder' ? <Check size={14} /> : undefined}
              hint="Where an agent lives"
              onSelect={() => {
                setOrder('folder');
              }}
            >
              By prefix
            </MenuItem>
          </Menu>
        )}
        <IconButton
          label="Filter by id"
          active={searching}
          onClick={() => {
            if (searching) setSearch({ q: undefined });
            setSearching(!searching);
            window.setTimeout(() => fieldRef.current?.focus(), 0);
          }}
        >
          <Search size={16} />
        </IconButton>
        {/* A new agent is of one namespace: it is made on that namespace's page. */}
        {!ALL_NAMESPACES && <AddMenu planeAgents={planeAgents} />}
      </div>

      {searching && (
        <div className="relative shrink-0 px-3 pb-2">
          <input
            ref={fieldRef}
            value={text}
            placeholder="Filter by id"
            aria-label="Filter agents by ID"
            className="h-8 w-full rounded-md border border-line-strong bg-sunken pr-20 pl-2.5 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            onChange={(event) => {
              setSearch({ q: event.target.value === '' ? undefined : event.target.value });
            }}
            onKeyDown={(event) => {
              // A key an input method takes while it composes is no word to this field.
              if (composing(event)) return;
              if (event.key === 'Escape') {
                setSearch({ q: undefined });
                setSearching(false);
              } else if (event.key === 'Enter' && flat[0] !== undefined) {
                void navigate({ to: '/agents/$', params: { _splat: flat[0] }, search });
              }
            }}
          />
          <span className="figures absolute top-1.5 right-11 text-xs text-ink-muted">
            {remaining} of {listed}
          </span>
          <button
            type="button"
            aria-label="Clear the filter"
            className="absolute top-1 right-4 flex size-6 items-center justify-center rounded-md text-ink-muted hover:text-ink"
            onClick={() => {
              setSearch({ q: undefined });
              setSearching(false);
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-4 pb-2.5">
        {LIST_FILTERS.filter((filter) => filter !== 'drafts' || counts[filter] > 0).map(
          (filter) => (
            <Chip
              key={filter}
              active={search.filter === filter}
              count={counts[filter]}
              onClick={() => {
                setSearch({ filter: search.filter === filter ? undefined : filter });
              }}
            >
              {filter === 'active'
                ? 'Active'
                : filter === 'failed'
                  ? 'Failed'
                  : filter === 'waiting'
                    ? 'Waiting'
                    : 'Drafts'}
            </Chip>
          ),
        )}
      </div>

      {planeAgents.error !== null && planeAgents.error !== undefined && (
        <div className="shrink-0 border-y bg-sunken px-4 py-2 text-xs text-bad">
          Could not reach the platform ({wordsOf(planeAgents.error)}).{' '}
          <button type="button" className="underline" onClick={askAgain}>
            Ask again
          </button>
        </div>
      )}

      <div
        className="min-h-0 flex-1 overflow-y-auto border-t pb-4"
        onMouseEnter={() => {
          setHeld(true);
        }}
        onMouseLeave={() => {
          setHeld(false);
        }}
      >
        {planeAgents.loading && <Quiet>Loading agents…</Quiet>}
        {!planeAgents.loading && parts.length === 0 && shownUnborn.length === 0 && (
          <Quiet>{narrowed ? 'No matching agents.' : `${holderWords()} has no agents yet.`}</Quiet>
        )}
        {/* On a narrow window the list is the whole screen, so the way to a newcomer's first
            reply stands in it; on a wide one it stands beside it, where an agent would. */}
        {newcomer && !beside && (
          <div className="px-6 text-center text-[13px]">
            <WelcomeLink />
          </div>
        )}
        {shownUnborn.length > 0 && (
          <section aria-label={planeAgents.read ? 'Not deployed yet' : 'Drafts'}>
            <div className="flex h-8 items-center gap-1 pr-4 pl-3 text-xs font-semibold text-ink-muted">
              <ChevronDown size={14} />
              {/* Where the listing was not read, a draft is not known to be undeployed. */}
              <span className="min-w-0 flex-1 truncate">
                {planeAgents.read ? 'Not deployed yet' : 'Drafts'}
              </span>
              <span className="figures font-normal">{shownUnborn.length}</span>
            </div>
            {shownUnborn.map((draft) => (
              <DraftEntry
                key={draft.id}
                draft={draft}
                chosen={draft.id === chosen}
                search={search}
                run={compiles.get(draft.id)}
                known={planeAgents.read}
              />
            ))}
          </section>
        )}
        {parts.map((part) => {
          const isFolded = folded(part);
          const agents = [...part.agents].sort(
            (a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0),
          );
          return (
            <section key={part.key} aria-label={part.title}>
              <button
                type="button"
                aria-expanded={!isFolded}
                title={part.hint}
                onClick={() => {
                  setFolds({ ...folds, [part.key]: !isFolded });
                }}
                className="flex h-8 w-full items-center gap-1 pr-4 pl-3 text-left text-xs font-semibold text-ink-muted hover:text-ink"
              >
                {isFolded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span className="min-w-0 flex-1 truncate">{part.title}</span>
                <span className="figures font-normal">{part.agents.length}</span>
              </button>
              {!isFolded &&
                agents.map((agent) => (
                  <Entry
                    key={agent.id}
                    agent={agent}
                    chosen={agent.id === chosen}
                    search={search}
                    mark={text}
                    short={order === 'folder'}
                    draft={drafts[agent.id] !== undefined}
                    run={compiles.get(agent.id)}
                    uncommitted={notCommitted(git.data, agent.id)}
                    favorite={favorites.includes(agent.id)}
                    onFavorite={() => {
                      toggleFavorite(agent.id);
                    }}
                  />
                ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
