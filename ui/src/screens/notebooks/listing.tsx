// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { AgentSelection } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { embedded, standaloneURL } from '../../api/connection.js';
import { wordsOf } from '../../api/plane.js';
import { lsQuery } from '../../api/queries.js';
import { patched } from '../../app/search.js';
import type { AgentsSearch } from '../../app/search.js';
import { ErrorLine, Moment, Quiet } from '../../components/ui.js';
import { costWord, countWord, cpuWord, mebibytesWord } from '../../model/figures.js';
import type { PlaneAgent, PlaneAgents } from '../../model/plane-agents.js';
import { factMoment } from '../../model/time.js';
import { usageOf } from '../../model/usage.js';
import { useClock } from '../../state/prefs.js';
import { useSeen } from '../../state/sight.js';
import { AgentsTable } from '../agents/table.js';
import { RawAnswer } from './results.js';

function Usage({ rows, usageSince }: { rows: PlaneAgent[]; usageSince: string }): ReactNode {
  const [clock] = useClock();
  if (!rows.length) return null;
  const totals = usageOf(rows.map((row) => row.ls));
  const show = (value: number | undefined, word: (n: number) => string) =>
    value === undefined ? '-' : word(value);
  const since = totals.since ?? usageSince;
  const tokens =
    totals.inputTokens === undefined && totals.outputTokens === undefined
      ? '-'
      : countWord(totals.inputTokens ?? 0) + ' / ' + countWord(totals.outputTokens ?? 0);
  const active =
    totals.active === undefined ? '-' : String(totals.active) + (totals.partial ? '+' : '');
  const cost =
    totals.costUsd === undefined ? '-' : (totals.unpriced ? '≥ ' : '') + costWord(totals.costUsd);
  const stats = [
    ['RAM', show(totals.memoryMi, mebibytesWord)],
    ['CPU', show(totals.cpuMillicores, cpuWord)],
    ['Active calls', active],
    ['AI tokens in / out', tokens],
    ['AI cost', cost],
  ] as const;
  return (
    <div className="border-b bg-ground px-3 py-2">
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        {stats.map(([title, value]) => (
          <div key={title} className="flex items-baseline gap-1.5">
            <dt className="text-xs text-ink-muted">{title}</dt>
            <dd className="figures font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 text-xs text-ink-muted">
        AI usage since <Moment at={since}>{factMoment(since, clock)}</Moment>
        {totals.excludesInterfaces && ' · Totals exclude interface rows.'}
        {totals.unpriced && ' · Some calls have no reported price.'}
      </div>
    </div>
  );
}

/** An ls cell follows only its command's selection. Sort and filter state
 * stays in this cell and never changes the Overview page or a sibling. */
export default function NotebookListing({
  selection,
  planeAgents,
}: {
  selection: AgentSelection;
  planeAgents: PlaneAgents;
}): ReactNode {
  const [search, setSearch] = useState<AgentsSearch>({});
  const [ref, visible] = useSeen<HTMLElement>('while-visible');
  const read = useQuery({
    ...lsQuery(selection),
    enabled: visible,
    refetchInterval: visible ? 3000 : false,
  });
  const sample = read.data;
  const rows = useMemo(
    () =>
      (sample?.agents ?? []).map((ls): PlaneAgent => {
        const agent = planeAgents.byId.get(ls.agentId);
        return {
          id: ls.agentId,
          ls,
          entry: agent?.entry,
          asks: agent?.asks ?? [],
          platform: agent?.platform ?? false,
          pair: agent?.pair ?? false,
          standaloneOf: agent?.standaloneOf,
          lastCallAt: agent?.lastCallAt,
        };
      }),
    [sample, planeAgents.byId],
  );
  const functions = selection.agent
    ? sample?.agents.find((row) => row.agentId === selection.agent)?.functions
    : undefined;
  return (
    <section
      ref={ref}
      data-notebook-ls=""
      aria-label="Agent usage"
      className="min-w-0 overflow-hidden rounded-md border bg-surface text-[13px] text-ink-secondary"
      onMouseDown={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-1.5">
        <span className="font-semibold text-ink">Agent usage</span>
        {visible && sample && !read.error && (
          <span className="flex items-center gap-1 text-xs text-ink-muted">
            <span className="size-1.5 rounded-full bg-good" />
            Live
          </span>
        )}
        {embedded ? (
          <a
            href={standaloneURL('/overview')}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-xs font-medium hover:underline"
          >
            Open full Overview <ArrowUpRight size={14} />
          </a>
        ) : (
          <Link
            to="/overview"
            search={{}}
            className="ml-auto inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-hover"
          >
            Open full Overview <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      {read.error ? (
        <ErrorLine className="px-3 py-2">{wordsOf(read.error)}</ErrorLine>
      ) : !sample ? (
        <Quiet>Reading agents…</Quiet>
      ) : (
        <>
          <AgentsTable
            planeAgents={{ agents: rows, sampledAt: sample.sampledAt, loading: false }}
            search={search}
            setSearch={(patch) => {
              setSearch((current) => patched(current, patch));
            }}
            focus={selection.agent}
            summary={(shown) => <Usage rows={shown} usageSince={sample.usageSince} />}
          />
          {sample.notices.map((notice, i) => (
            <div key={i} className="px-3 py-1 text-xs text-ink-muted">
              {notice}
            </div>
          ))}
          {functions && functions.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-2 border-t px-3 py-2 text-xs">
              <span className="text-ink-muted">Functions</span>
              {functions.map((fn) => (
                <code key={fn.name} className="mono">
                  {fn.name}
                </code>
              ))}
            </div>
          )}
          <div className="border-t px-3 py-2">
            <RawAnswer value={sample} />
          </div>
        </>
      )}
    </section>
  );
}
