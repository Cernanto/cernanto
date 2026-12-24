// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { ChevronDown, ChevronRight, PanelRight } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { PlaceLink } from '../../app/place.js';
import { PLANE_ORIGIN, wordsOf } from '../../api/plane.js';
import { useHistory } from '../../api/queries.js';
import { TypeWord } from '../../components/agent-type.js';
import { AssistantWord } from '../../components/assistant.js';
import { partyKind, PartyPicture } from '../../components/party.js';
import { AgentName, Avatar, cx, Moment } from '../../components/ui.js';
import { addressesOf } from '../../model/addresses.js';
import { dotOf, shownTypeOf } from '../../model/agent.js';
import { activeWord, costWord, countWord, cpuWord, mebibytesWord } from '../../model/figures.js';
import { usersOf } from '../../model/plane-agents.js';
import type { PlaneAgents, PlaneAgent } from '../../model/plane-agents.js';
import { codeWord, MODIFIED_WORDS, useVersions } from '../../model/package.js';
import { factMoment, tableMoment } from '../../model/time.js';
import { useClock, usePref } from '../../state/prefs.js';
import { Column } from '../column.js';
import { AddressRows } from './addresses.js';
import { CopyButton } from './trace/body.js';
import { Running } from './trace/message.js';

const NO_FOLDS: Record<string, boolean> = {};

/** A part of the panel under a small heading that folds and remembers. */
function Part({
  name,
  title,
  count,
  children,
}: {
  name: string;
  title: string;
  count?: number | undefined;
  children: ReactNode;
}): ReactNode {
  const [folds, setFolds] = usePref<Record<string, boolean>>('panel.folds', NO_FOLDS);
  const folded = folds[name] === true;
  return (
    <section className="border-b last:border-b-0">
      <button
        type="button"
        aria-expanded={!folded}
        onClick={() => {
          setFolds({ ...folds, [name]: !folded });
        }}
        className="flex h-9 w-full items-center gap-1.5 px-4 text-left text-[11px] font-semibold tracking-wider text-ink-muted uppercase hover:text-ink"
      >
        {folded ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {count !== undefined && (
          <span className="figures font-normal tracking-normal">{count}</span>
        )}
      </button>
      {!folded && <div className="px-4 pb-4">{children}</div>}
    </section>
  );
}

/** A name and its figure, a line each. */
function Facts({ rows }: { rows: [string, ReactNode][] }): ReactNode {
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 text-[13px]">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-ink-muted">{name}</dt>
          <dd className="figures min-w-0 text-right break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How many colleagues a list shows before it is asked for the rest. */
const COLLEAGUES_SHOWN = 8;

/**
 * A list of colleagues under its word, each on a line of its own: its
 * picture with the dot of its state, its name, and how it stands. An
 * agent of the plane's is a way to that agent. A long list shows its
 * first ones and the way to the rest.
 */
export function Colleagues({
  title,
  ids,
  planeAgents,
  way,
}: {
  title: string;
  ids: string[];
  planeAgents: PlaneAgents;
  /** The way a line leads, where it is another than to the agent it
   * names: on the Map, to the connection with it. It is handed the id,
   * the line's drawing and the frame a line stands in. */
  way?: (id: string, line: ReactNode, frame: string) => ReactNode;
}): ReactNode {
  const [whole, setWhole] = useState(false);
  if (ids.length === 0) return null;
  const shown = whole || ids.length <= COLLEAGUES_SHOWN + 1 ? ids : ids.slice(0, COLLEAGUES_SHOWN);
  return (
    <div className="py-1">
      <div className="mb-0.5 flex items-baseline gap-1.5 text-xs text-ink-muted">
        <span>{title}</span>
        {ids.length > 1 && <span className="figures">{ids.length}</span>}
      </div>
      <ul className="-mx-1.5 flex flex-col">
        {shown.map((id) => {
          const other = planeAgents.byId.get(id);
          const line = (
            <>
              {/* An agent of the plane's is drawn as itself here, the gateway among them:
                  in a conversation its id stands for an operator, and here it is the agent. */}
              {other === undefined ? (
                <PartyPicture id={id} size={24} ground="var(--surface)" />
              ) : (
                <Avatar
                  agentId={id}
                  size={24}
                  dot={dotOf(other.ls)}
                  status={other.ls.status}
                  ground="var(--surface)"
                />
              )}
              {other !== undefined || partyKind(id) === 'agent' ? (
                <AgentName agentId={id} className="flex-1 text-left text-[13px]" />
              ) : (
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink" title={id}>
                  {id}
                </span>
              )}
              {other !== undefined && (
                <span className="shrink-0 text-xs text-ink-muted">{other.ls.status}</span>
              )}
            </>
          );
          const frame = 'flex h-8 items-center gap-2 rounded-md px-1.5';
          return (
            <li key={id}>
              {way !== undefined ? (
                way(id, line, cx(frame, 'hover:bg-hover'))
              ) : other === undefined ? (
                <div className={frame}>{line}</div>
              ) : (
                <PlaceLink agent={id} title={`Open ${id}`} className={cx(frame, 'hover:bg-hover')}>
                  {line}
                </PlaceLink>
              )}
            </li>
          );
        })}
      </ul>
      {ids.length > shown.length && (
        <button
          type="button"
          className="mt-0.5 text-xs text-ink-muted hover:text-ink hover:underline"
          onClick={() => {
            setWhole(true);
          }}
        >
          and {ids.length - shown.length} more
        </button>
      )}
    </div>
  );
}

/**
 * The agent's info, one of the two things the right column holds: how
 * the agent stands, beside the work. It is the
 * agent's, so it follows the agent chosen in the list, whichever tab is
 * open in the middle. What a person gives the agent, its settings, its
 * accounts and the logins that wait for them, needs the width and
 * stands in the Settings tab, whose word in the row of tabs counts what
 * waits.
 */
export function SidePanel({
  agent,
  planeAgents,
  onClose,
}: {
  agent: PlaneAgent;
  planeAgents: PlaneAgents;
  onClose: () => void;
}): ReactNode {
  const [clock] = useClock();
  const line = agent.ls;
  const shipped = agent.entry;
  // Said only of code that was modified; code written whole is said nothing of.
  const modified = codeWord(shipped?.compiled?.amendDepth ?? 0);
  const versions = useVersions(agent.id);
  const history = useHistory(agent.id);
  const active = versions.find((entry) => entry.status === 'active');
  const uses = (shipped?.uses ?? []).filter((id) => id !== agent.id);
  const usedBy = usersOf(agent.id, planeAgents);
  const implementors = planeAgents.agents
    .filter((other) => other.entry?.implements?.some((entry) => entry.id === agent.id) === true)
    .map((other) => other.id);
  const runs = line.type !== 'module' && line.type !== 'interface';
  const addresses = addressesOf(PLANE_ORIGIN, agent);
  const [ready, wanted] = line.ready.split('/');
  const partial =
    (line.copiesAsked ?? 0) > 0 &&
    (line.copiesAnswered ?? line.copiesAsked ?? 0) < (line.copiesAsked ?? 0);

  return (
    <Column label="Agent info" icon={<PanelRight size={18} />} title="Agent info" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Whose info it is: the agent, by its picture, its id and how it stands. */}
        <div className="flex items-center gap-3 px-4 pt-3 pb-1">
          <Avatar agentId={agent.id} size={32} dot={dotOf(line)} status={line.status} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="mono min-w-0 truncate text-xs text-ink" title={agent.id}>
                {agent.id}
              </span>
              <CopyButton text={agent.id} label="Copy the id" className="size-5" size={11} />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <TypeWord type={shownTypeOf(agent)} />
              <span aria-hidden="true">·</span>
              <span className={cx(line.status === 'Failed' && 'text-bad')}>{line.status}</span>
            </div>
          </div>
        </div>
        <Part name="now" title="Now">
          <Facts
            rows={[
              ['Status', line.status],
              ...(runs
                ? ([
                    ['Copies', `${ready ?? '0'} ready of ${wanted ?? '0'}`],
                    [
                      'Version',
                      active === undefined ? (
                        'none active'
                      ) : (
                        <>
                          {active.version}, active for <Running since={active.createdAt} />
                        </>
                      ),
                    ],
                    ['Restarts', String(line.restarts)],
                    ['CPU', line.cpuMillicores === undefined ? '-' : cpuWord(line.cpuMillicores)],
                    ['RAM', line.memoryMi === undefined ? '-' : mebibytesWord(line.memoryMi)],
                    [
                      'Snapshot',
                      line.snapshotMi === undefined ? '-' : mebibytesWord(line.snapshotMi),
                    ],
                    ['Journal', line.journalMi === undefined ? '-' : mebibytesWord(line.journalMi)],
                  ] satisfies [string, ReactNode][])
                : []),
            ]}
          />
        </Part>

        {(uses.length > 0 || usedBy.length > 0 || implementors.length > 0) && (
          <Part name="colleagues" title="Colleagues">
            <Colleagues title="Uses" ids={uses} planeAgents={planeAgents} />
            <Colleagues title="Used by" ids={usedBy} planeAgents={planeAgents} />
            <Colleagues title="Served by" ids={implementors} planeAgents={planeAgents} />
          </Part>
        )}

        <Part name="calls" title="Calls">
          <Facts
            rows={[
              ['Calls in', line.incomingTotal === undefined ? '-' : countWord(line.incomingTotal)],
              ['Active in', activeWord(line, line.incomingActive)],
              ['Calls out', line.outgoingTotal === undefined ? '-' : countWord(line.outgoingTotal)],
              ['Active out', activeWord(line, line.outgoingActive)],
            ]}
          />
          {line.totalsSince !== undefined && (
            <p className="mt-2 text-xs text-ink-muted">
              Counted since{' '}
              <Moment at={line.totalsSince}>{tableMoment(line.totalsSince, clock)}</Moment>.
            </p>
          )}
          {partial && (
            <p className="mt-1 text-xs text-ink-muted">
              {line.copiesAnswered ?? 0} of {line.copiesAsked ?? 0} copies answered for what they
              hold now, so the two active figures are partial.
            </p>
          )}
        </Part>

        {(line.inputTokens !== undefined || line.costUsd !== undefined) && (
          <Part name="ai" title="AI">
            <Facts
              rows={[
                ['Tokens in', line.inputTokens === undefined ? '-' : countWord(line.inputTokens)],
                [
                  'Tokens out',
                  line.outputTokens === undefined ? '-' : countWord(line.outputTokens),
                ],
                ['Cost', line.costUsd === undefined ? '-' : costWord(line.costUsd)],
              ]}
            />
          </Part>
        )}

        {runs && (
          <Part name="versions" title="Versions" count={versions.length}>
            {versions.length === 0 ? (
              <div className="text-[13px] text-ink-muted">No version runs.</div>
            ) : (
              <ul className="flex flex-col gap-2">
                {versions.map((entry) => (
                  <li key={entry.version} className="text-[13px]">
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-ink">Version {entry.version}</span>
                      <span className="text-xs text-ink-muted">{entry.status}</span>
                      <span className="flex-1" />
                      <PlaceLink
                        patch={{ tab: 'code', version: entry.version }}
                        className="text-xs text-accent-text hover:underline"
                      >
                        {shownTypeOf(agent) === 'loop' ? 'its declarations' : 'its compiled code'}
                      </PlaceLink>
                    </div>
                    <div className="mono truncate text-[11px] text-ink-muted" title={entry.digest}>
                      {entry.digest.replace('sha256:', '').slice(0, 16)}
                    </div>
                    <div className="text-xs text-ink-muted">
                      Planned{' '}
                      <Moment at={entry.createdAt}>{tableMoment(entry.createdAt, clock)}</Moment>
                    </div>
                    {entry.composition !== undefined && (
                      <div className="text-xs text-ink-muted">
                        Composed of {Object.keys(entry.composition).join(', ')}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Part>
        )}

        <Part name="history" title="History" count={history.data?.length}>
          {history.data === undefined || history.data.length === 0 ? (
            <div className="text-[13px] text-ink-muted">
              {history.isError ? wordsOf(history.error) : 'No version is recorded.'}
            </div>
          ) : (
            <ul className="flex flex-col gap-1 text-[13px]">
              {history.data.slice(0, 12).map((entry) => (
                <li
                  key={`${String(entry.version)}:${entry.at}`}
                  className="flex items-baseline gap-2"
                >
                  <span className="text-ink">Version {entry.version}</span>
                  {entry.packageVersion !== undefined && (
                    <span className="text-xs text-ink-muted">{entry.packageVersion}</span>
                  )}
                  <span className="text-xs text-ink-muted">{entry.status}</span>
                  <span className="flex-1" />
                  <Moment at={entry.at} className="text-xs text-ink-muted">
                    {factMoment(entry.at, clock)}
                  </Moment>
                </li>
              ))}
            </ul>
          )}
        </Part>

        <Part name="about" title="About">
          <Facts
            rows={[
              ['Type', <TypeWord key="type" type={shownTypeOf(agent)} />],
              [
                'Live tests',
                shownTypeOf(agent) === 'loop' ? (
                  "A loop agent's tests are not run"
                ) : shipped?.verified === undefined ? (
                  'Not run on this package'
                ) : (
                  <span key="verified">
                    Passed{' '}
                    <Moment at={shipped.verified.at}>
                      {factMoment(shipped.verified.at, clock)}
                    </Moment>
                  </span>
                ),
              ],
              ...(shipped?.compiled?.assistant === undefined
                ? []
                : ([
                    [
                      'Coding assistant',
                      <AssistantWord key="assistant" assistant={shipped.compiled.assistant.name} />,
                    ],
                    ...(shipped.compiled.assistant.model === undefined
                      ? []
                      : ([['Model', shipped.compiled.assistant.model]] satisfies [
                          string,
                          ReactNode,
                        ][])),
                    ...(modified === undefined
                      ? []
                      : ([
                          [
                            'Compiled',
                            <span key="code" title={MODIFIED_WORDS} className="block text-balance">
                              {modified.replace(/^./, (first) => first.toUpperCase())}
                            </span>,
                          ],
                        ] satisfies [string, ReactNode][])),
                  ] satisfies [string, ReactNode][])),
              ...(shipped?.package === undefined
                ? []
                : ([
                    ['Installed', shipped.package.version ?? 'from a package'],
                    ...(shipped.package.publisher === undefined
                      ? []
                      : ([['Publisher', shipped.package.publisher]] satisfies [
                          string,
                          ReactNode,
                        ][])),
                  ] satisfies [string, ReactNode][])),
            ]}
          />
          {(shipped?.implements ?? []).length > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              Implements {(shipped?.implements ?? []).map((entry) => entry.id).join(', ')}
            </p>
          )}
        </Part>

        {addresses !== undefined && (
          <Part name="address" title="Address">
            <AddressRows addresses={addresses} />
          </Part>
        )}
      </div>
    </Column>
  );
}
