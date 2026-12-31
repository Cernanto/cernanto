// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { patched } from '../../app/search.js';
import type { AgentsSearch, Patch, TableView } from '../../app/search.js';
import { TypeWord } from '../../components/agent-type.js';
import { AgentName, Avatar, Button, Chip, cx, Moment, Quiet, Tip } from '../../components/ui.js';
import { dotOf, notReady, shownTypeOf } from '../../model/agent.js';
import { activeWord, costWord, countWord, cpuWord, mebibytesWord } from '../../model/figures.js';
import { isActive } from '../../model/plane-agents.js';
import type { PlaneAgents, PlaneAgent } from '../../model/plane-agents.js';
import { composing } from '../../model/keys.js';
import { tableMoment } from '../../model/time.js';
import { useClock, usePref } from '../../state/prefs.js';
import { saveFile } from '../../state/save.js';

const route = getRouteApi('/overview');

interface Column {
  key: string;
  head: string;
  hint: string;
  /** What the column sorts by; text sorts by the alphabet, a number the largest first. */
  value: (agent: PlaneAgent) => string | number | undefined;
  cell: (agent: PlaneAgent) => ReactNode;
  /** What the column writes into a saved file. */
  text: (agent: PlaneAgent) => string;
  left?: boolean;
}

const dash = '-';

/** The cli's own columns, in its order. */
const COLUMNS: Column[] = [
  {
    key: 'type',
    head: 'TYPE',
    hint: 'The kind of agent',
    value: (agent) => shownTypeOf(agent),
    cell: (agent) => <TypeWord type={shownTypeOf(agent)} />,
    text: (agent) => shownTypeOf(agent),
    left: true,
  },
  {
    key: 'status',
    head: 'STATUS',
    hint: 'Current status reported by the platform',
    value: (agent) => agent.ls.status,
    cell: (agent) => (
      <span className={cx(agent.ls.status === 'Failed' && 'font-semibold text-bad')}>
        {agent.ls.status}
        {agent.ls.copies > 1 && <span className="ml-1.5 text-ink-muted">{agent.ls.ready}</span>}
      </span>
    ),
    text: (agent) => agent.ls.status,
    left: true,
  },
  {
    key: 'cpu',
    head: 'CPU',
    hint: "CPU used by this agent's copies, in thousandths of a core",
    value: (agent) => agent.ls.cpuMillicores,
    cell: (agent) =>
      agent.ls.cpuMillicores === undefined ? dash : cpuWord(agent.ls.cpuMillicores),
    text: (agent) => String(agent.ls.cpuMillicores ?? ''),
  },
  {
    key: 'ram',
    head: 'RAM',
    hint: "Memory used by this agent's copies",
    value: (agent) => agent.ls.memoryMi,
    cell: (agent) => (agent.ls.memoryMi === undefined ? dash : mebibytesWord(agent.ls.memoryMi)),
    text: (agent) => String(agent.ls.memoryMi ?? ''),
  },
  {
    key: 'snapshot',
    head: 'SNAPSHOT',
    hint: 'Saved memory that the agent loads on restart',
    value: (agent) => agent.ls.snapshotMi,
    cell: (agent) =>
      agent.ls.snapshotMi === undefined ? dash : mebibytesWord(agent.ls.snapshotMi),
    text: (agent) => String(agent.ls.snapshotMi ?? ''),
  },
  {
    key: 'journal',
    head: 'JOURNAL',
    hint: 'Changes since the last snapshot that the agent replays on restart',
    value: (agent) => agent.ls.journalMi,
    cell: (agent) => (agent.ls.journalMi === undefined ? dash : mebibytesWord(agent.ls.journalMi)),
    text: (agent) => String(agent.ls.journalMi ?? ''),
  },
  {
    key: 'calls-in',
    head: 'CALLS IN',
    hint: 'Incoming calls since counting began',
    value: (agent) => agent.ls.incomingTotal,
    cell: (agent) =>
      agent.ls.incomingTotal === undefined ? dash : countWord(agent.ls.incomingTotal),
    text: (agent) => String(agent.ls.incomingTotal ?? ''),
  },
  {
    key: 'active-in',
    head: 'ACTIVE IN',
    hint: 'Incoming calls awaiting a reply from this agent',
    value: (agent) => agent.ls.incomingActive,
    cell: (agent) => activeWord(agent.ls, agent.ls.incomingActive),
    text: (agent) => String(agent.ls.incomingActive ?? ''),
  },
  {
    key: 'calls-out',
    head: 'CALLS OUT',
    hint: 'Outgoing calls since counting began',
    value: (agent) => agent.ls.outgoingTotal,
    cell: (agent) =>
      agent.ls.outgoingTotal === undefined ? dash : countWord(agent.ls.outgoingTotal),
    text: (agent) => String(agent.ls.outgoingTotal ?? ''),
  },
  {
    key: 'active-out',
    head: 'ACTIVE OUT',
    hint: 'Outgoing calls awaiting a reply',
    value: (agent) => agent.ls.outgoingActive,
    cell: (agent) => activeWord(agent.ls, agent.ls.outgoingActive),
    text: (agent) => String(agent.ls.outgoingActive ?? ''),
  },
  {
    key: 'tokens',
    head: 'AI TOKENS',
    hint: 'Input and output tokens used by AI calls',
    value: (agent) =>
      agent.ls.inputTokens === undefined && agent.ls.outputTokens === undefined
        ? undefined
        : (agent.ls.inputTokens ?? 0) + (agent.ls.outputTokens ?? 0),
    cell: (agent) =>
      agent.ls.inputTokens === undefined && agent.ls.outputTokens === undefined
        ? dash
        : `${countWord(agent.ls.inputTokens ?? 0)} / ${countWord(agent.ls.outputTokens ?? 0)}`,
    text: (agent) => `${String(agent.ls.inputTokens ?? '')}/${String(agent.ls.outputTokens ?? '')}`,
  },
  {
    key: 'cost',
    head: 'AI COST',
    hint: 'Total cost of AI calls',
    value: (agent) => agent.ls.costUsd,
    cell: (agent) => (agent.ls.costUsd === undefined ? dash : costWord(agent.ls.costUsd)),
    text: (agent) => String(agent.ls.costUsd ?? ''),
  },
  {
    key: 'restarts',
    head: 'RESTARTS',
    hint: "Number of times this agent's copies restarted",
    value: (agent) => agent.ls.restarts,
    cell: (agent) => (agent.ls.restarts === 0 ? dash : String(agent.ls.restarts)),
    text: (agent) => String(agent.ls.restarts),
  },
];

// Keep RAM and AI usage visible beside the ID on a narrower notebook page.
// Additional Overview columns automatically remain available in the cell.
const FIRST = ['status', 'ram', 'cpu', 'tokens', 'cost', 'calls-in', 'active-in'];
const NOTEBOOK_COLUMNS = [
  ...FIRST.flatMap((key) => COLUMNS.filter((column) => column.key === key)),
  ...COLUMNS.filter((column) => !FIRST.includes(column.key)),
];

const VIEWS: { key: TableView; title: string; hint: string }[] = [
  { key: 'not-ready', title: 'Not ready', hint: 'Starting, Degraded, Failed or Unknown' },
  { key: 'not-verified', title: 'Not verified', hint: 'Packages without a passing test result' },
  { key: 'restarted', title: 'Restarted', hint: 'Most restarts first' },
  { key: 'most-cost', title: 'Highest AI cost', hint: 'Highest AI cost first' },
];

function compare(a: string | number | undefined, b: string | number | undefined): number {
  if (a === undefined && b === undefined) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') return b - a;
  return String(a).localeCompare(String(b));
}

/** Only the Overview page persists the view in its URL and can add
 * the platform's agents. A notebook's command sets its own scope. */
export function OverviewTable({ planeAgents }: { planeAgents: PlaneAgents }): ReactNode {
  const search = route.useSearch();
  const navigate = useNavigate();
  const [withPlatform, setWithPlatform] = usePref<boolean>('table.platform', false);
  return (
    <AgentsTable
      planeAgents={planeAgents}
      search={search}
      setSearch={(next) => {
        void navigate({ to: '.', search: (previous) => patched(previous, next), replace: true });
      }}
      platform={{ visible: withPlatform, set: setWithPlatform }}
    />
  );
}

/** Keep sorting, filtering, navigation, export and all columns in one table. */
export function AgentsTable({
  planeAgents,
  search,
  setSearch,
  platform,
  summary,
  focus,
}: {
  planeAgents: Pick<PlaneAgents, 'agents' | 'sampledAt' | 'loading'>;
  search: AgentsSearch;
  setSearch: (patch: Patch<AgentsSearch>) => void;
  platform?: { visible: boolean; set: (value: boolean) => void };
  summary?: (visible: PlaneAgent[]) => ReactNode;
  focus?: string | undefined;
}): ReactNode {
  const navigate = useNavigate();
  const [clock] = useClock();
  const withPlatform = platform?.visible ?? true;
  const embedded = platform === undefined;
  const sampledAt = planeAgents.sampledAt ?? '';
  const columns = embedded ? NOTEBOOK_COLUMNS : COLUMNS;
  const sortKey = search.sort?.replace(/^-/, '');
  const turned = search.sort?.startsWith('-') === true;

  const sorted = useMemo(() => {
    const text = (search.q ?? '').toLowerCase();
    let shown = planeAgents.agents.filter((agent) => {
      if (!withPlatform && (agent.platform || agent.pair)) return false;
      if (text !== '' && !agent.id.toLowerCase().includes(text)) return false;
      if (search.filter === 'active' && !isActive(agent, sampledAt)) return false;
      if (search.filter === 'failed' && agent.ls.status !== 'Failed') return false;
      if (search.filter === 'waiting' && agent.asks.length === 0) return false;
      if (search.status !== undefined && agent.ls.status !== search.status) return false;
      if (search.view === 'not-ready' && !notReady(agent.ls.status)) return false;
      if (search.view === 'not-verified') {
        if (agent.entry === undefined || agent.entry.verified !== undefined) return false;
        if (agent.ls.type === 'interface' || agent.ls.type === 'worker') return false;
        // A loop agent's tests are not run: it carries no stamp by its kind.
        if (shownTypeOf(agent) === 'loop') return false;
      }
      if (search.view === 'restarted' && agent.ls.restarts === 0) return false;
      if (search.view === 'most-cost' && (agent.ls.costUsd ?? 0) === 0) return false;
      return true;
    });
    const column = COLUMNS.find((entry) => entry.key === sortKey);
    if (sortKey === 'agent' || (column === undefined && search.view === undefined)) {
      shown = shown.sort((a, b) => a.id.localeCompare(b.id));
    } else if (column !== undefined) {
      shown = shown.sort(
        (a, b) => compare(column.value(a), column.value(b)) || a.id.localeCompare(b.id),
      );
    } else if (search.view === 'restarted') {
      shown = shown.sort((a, b) => b.ls.restarts - a.ls.restarts || a.id.localeCompare(b.id));
    } else if (search.view === 'most-cost') {
      shown = shown.sort(
        (a, b) => (b.ls.costUsd ?? 0) - (a.ls.costUsd ?? 0) || a.id.localeCompare(b.id),
      );
    } else {
      shown = shown.sort((a, b) => a.id.localeCompare(b.id));
    }
    if (focus && !search.sort && !search.view) {
      const index = shown.findIndex((row) => row.id === focus);
      if (index > 0) shown.unshift(...shown.splice(index, 1));
    }
    return turned ? shown.reverse() : shown;
  }, [planeAgents.agents, search, sortKey, turned, withPlatform, sampledAt, focus]);

  const platformCount = planeAgents.agents.filter((agent) => agent.platform || agent.pair).length;

  const save = (): void => {
    const head = ['AGENT', ...columns.map((column) => column.head)];
    const lines = sorted.map((agent) => [agent.id, ...columns.map((column) => column.text(agent))]);
    const cell = (value: string): string =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    saveFile(
      'agents.csv',
      [head, ...lines].map((line) => line.map(cell).join(',')).join('\n') + '\n',
      'text/csv',
    );
  };

  // Text sorts A to Z first. Figures start with the largest value.
  const order = (key: string, text: boolean) =>
    sortKey !== key ? undefined : turned !== text ? 'ascending' : 'descending';
  const headButton = (key: string, head: string, hint: string, left: boolean): ReactNode => {
    const chosen = sortKey === key;
    return (
      <Tip label={hint} side="bottom">
        <button
          type="button"
          onClick={() => {
            setSearch({ sort: chosen ? (turned ? undefined : `-${key}`) : key });
          }}
          className={cx(
            'inline-flex h-9 w-full items-center gap-1 px-3 text-[11px] font-semibold tracking-wider whitespace-nowrap hover:text-ink',
            left ? 'justify-start' : 'justify-end',
            chosen ? 'text-ink' : 'text-ink-muted',
          )}
        >
          {head}
          {chosen &&
            (order(key, left) === 'ascending' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </Tip>
    );
  };

  return (
    <div className={cx('flex min-w-0 flex-col', !embedded && 'h-full flex-1')}>
      {summary?.(sorted)}
      <div
        className={cx(
          'flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b py-2',
          embedded ? 'px-3' : 'px-5',
        )}
      >
        {/* The table's title is its own count: the agents it shows, in the words the cli's `ls` lists them by. */}
        <h2 className="figures text-[15px] font-semibold text-ink">
          {sorted.length} {sorted.length === 1 ? 'agent' : 'agents'}
        </h2>
        {planeAgents.sampledAt !== undefined && (
          <span className="figures text-xs text-ink-muted">
            as of{' '}
            <Moment at={planeAgents.sampledAt}>{tableMoment(planeAgents.sampledAt, clock)}</Moment>
          </span>
        )}
        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-1.5">
          {(!embedded || planeAgents.agents.length > 1 || search.q || search.view) && (
            <>
              <input
                value={search.q ?? ''}
                placeholder="Filter by id"
                aria-label="Filter agents by ID"
                spellCheck={false}
                className="mr-1 h-7 w-44 rounded-md border border-line-strong bg-sunken px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                onChange={(event) => {
                  setSearch({ q: event.target.value === '' ? undefined : event.target.value });
                }}
                onKeyDown={(event) => {
                  // The Escape that leaves an input method's composition clears nothing.
                  if (event.key === 'Escape' && !composing(event)) setSearch({ q: undefined });
                }}
              />
              {VIEWS.map((view) => (
                <Tip key={view.key} label={view.hint}>
                  <span>
                    <Chip
                      active={search.view === view.key}
                      onClick={() => {
                        setSearch({
                          view: search.view === view.key ? undefined : view.key,
                          sort: undefined,
                        });
                      }}
                    >
                      {view.title}
                    </Chip>
                  </span>
                </Tip>
              ))}
            </>
          )}
          {platform && (
            <>
              <span className="mx-1 h-4 w-px bg-line-strong" />
              <Chip
                active={withPlatform}
                count={platformCount}
                onClick={() => {
                  platform.set(!withPlatform);
                }}
              >
                Platform
              </Chip>
            </>
          )}
          <Tip label="Download the visible agents as CSV">
            <span>
              <Button
                look="quiet"
                small
                onClick={save}
                aria-label="Download the visible agents as CSV"
              >
                <Download size={14} />
              </Button>
            </span>
          </Tip>
        </div>
      </div>
      <div className={cx('min-h-0 overflow-auto', embedded ? 'max-h-[min(50vh,440px)]' : 'flex-1')}>
        {sorted.length === 0 ? (
          <Quiet>{planeAgents.loading ? 'Loading agents…' : 'No agents to display.'}</Quiet>
        ) : (
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr>
                <th
                  aria-sort={order('agent', true)}
                  className="sticky top-0 left-0 z-20 border-b bg-ground p-0 text-left"
                >
                  {headButton('agent', 'AGENT', 'The agent, by its id', true)}
                </th>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    aria-sort={order(column.key, column.left === true)}
                    className="sticky top-0 z-10 border-b bg-ground p-0"
                  >
                    {headButton(column.key, column.head, column.hint, column.left === true)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((agent) => (
                <tr
                  key={agent.id}
                  data-agent-id={agent.id}
                  tabIndex={0}
                  className="group cursor-pointer hover:bg-hover focus-visible:bg-hover"
                  // A line opens its agent; the table's own view and order stay with the table.
                  onClick={() => {
                    void navigate({ to: '/agents/$', params: { _splat: agent.id } });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      void navigate({ to: '/agents/$', params: { _splat: agent.id } });
                    }
                  }}
                >
                  <td
                    className={cx(
                      'sticky left-0 z-[5] h-9 border-b bg-ground px-3 group-hover:bg-hover group-focus-visible:bg-hover',
                      embedded ? 'max-w-[min(240px,40vw)]' : 'max-w-[360px]',
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Avatar
                        agentId={agent.id}
                        size={22}
                        dot={dotOf(agent.ls)}
                        status={agent.ls.status}
                        ground="var(--ground)"
                      />
                      <AgentName agentId={agent.id} className="text-left" />
                    </span>
                  </td>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      data-column={column.key}
                      className={cx(
                        'figures h-9 border-b px-3 whitespace-nowrap text-ink-secondary',
                        column.left === true ? 'text-left' : 'text-right',
                      )}
                    >
                      {column.cell(agent)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
