// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { boundByThePlane } from '@cernanto/package-format/browser';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, ChevronDown, ChevronRight, Undo2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { chosenOnMap } from '../../../app/map-place.js';
import { usePlace } from '../../../app/place.js';
import type { MapSearch } from '../../../app/search.js';
import { plane, unwrap, wordsOf } from '../../../api/plane.js';
import { keys, usePackageFile } from '../../../api/queries.js';
import { Code } from '../../../components/code.js';
import { KindMark } from '../../../components/party.js';
import { Avatar, Button, cx, ErrorLine, Moment, Quiet, Tag } from '../../../components/ui.js';
import { useFileView, ViewSwitch } from '../../../components/view-switch.js';
import * as gateway from '../../../gateway/sdk.gen.js';
import type { CallSummary } from '../../../gateway/types.gen.js';
import { functionCards } from '../../../model/contract.js';
import { humanMs } from '../../../model/figures.js';
import { isFileGrantPath } from '../../../model/files.js';
import { functionCounts } from '../../../model/map/calls.js';
import type { LineFacts } from '../../../model/map/calls.js';
import { defaultRefusal, defaultWord, makeDefaultOffer } from '../../../model/map/defaults.js';
import { carriesTests } from '../../../model/map/picture.js';
import type { MapLine, MapThing, Mock, Picture, ThingPart } from '../../../model/map/picture.js';
import { CONTRACT, usePackage } from '../../../model/package.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { timeOfDay } from '../../../model/time.js';
import { useDrafts } from '../../../state/drafts.js';
import { useClock } from '../../../state/prefs.js';
import { sha256Hex } from '../../../state/sha256.js';
import { FunctionReading } from '../../agent/contract/tab.js';
import { NewSource, SourceTab } from '../../agent/source/tab.js';
import { Running } from '../../agent/trace/message.js';
import { thingName } from '../blocks.js';
import type { Sample } from '../reading.js';
import { PartHead, Party } from './parts.js';

/** How many of a connection's calls are listed before the rest is asked for. */
const CALLS_SHOWN = 6;

/** One call, on a line: a press opens it on the Map, over what it was opened from. */
export function CallLine({ call }: { call: CallSummary }): ReactNode {
  const [clock] = useClock();
  const place = usePlace();
  return (
    <button
      type="button"
      className="flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-hover"
      onClick={() => {
        // The call lies over the connection: closed, the connection is there again.
        place.patch({ call: call.callId });
      }}
    >
      <span className="mt-1 flex w-3.5 shrink-0 justify-center">
        {call.status === 'running' ? (
          <span className="ring text-[11px]" aria-label="Running" />
        ) : call.status === 'error' ? (
          <X size={13} strokeWidth={2.5} className="text-bad" aria-label="Failed" />
        ) : (
          <Check size={13} strokeWidth={2.5} className="text-good" aria-label="Answered" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline gap-2">
          <span className="mono min-w-0 flex-1 truncate text-ink">{call.function}</span>
          <span className="figures shrink-0 text-xs text-ink-muted">
            {call.status === 'running' ? <Running since={call.at} /> : humanMs(call.durationMs)}
          </span>
          <span className="figures w-[58px] shrink-0 text-right text-xs text-ink-muted">
            {timeOfDay(call.at, clock, true)}
          </span>
        </span>
        {call.status === 'error' && call.error !== undefined && (
          <span className="text-xs leading-snug text-bad">{call.error}</span>
        )}
      </span>
    </button>
  );
}

/** What the agent used offers: each function on one line, the ones
 * called on this connection marked with their count, each unfolding
 * into what it takes and what it answers. */
function Contract({
  agentId,
  digest,
  facts,
  name,
}: {
  agentId: string;
  /** The package whose contract is shown. */
  digest: string | undefined;
  facts: LineFacts | undefined;
  name: string;
}): ReactNode {
  const [view, setView] = useFileView('contract.view');
  const pack = usePackage(digest);
  const contract = usePackageFile(digest, CONTRACT);
  const cards = useMemo(
    () =>
      contract.data === undefined ? [] : functionCards(contract.data, pack.manifest?.functions),
    [contract.data, pack.manifest],
  );
  const counts = useMemo(() => functionCounts(facts), [facts]);
  const total = facts?.calls.length ?? 0;
  const [open, setOpen] = useState<string | undefined>(undefined);
  return (
    <>
      <PartHead word="Contract">
        <span className="min-w-0 truncate font-normal tracking-normal normal-case">
          what {name} offers
        </span>
        <span className="flex-1" />
        <span className="font-normal tracking-normal normal-case">
          <ViewSwitch view={view} onChoose={setView} label="How the contract is shown" />
        </span>
      </PartHead>
      {digest === undefined ? (
        <div className="text-[13px] text-ink-muted">The plane names no package for this agent.</div>
      ) : contract.isPending ? (
        <div className="text-[13px] text-ink-muted">Reading the contract…</div>
      ) : contract.isError ? (
        <ErrorLine>{wordsOf(contract.error)}</ErrorLine>
      ) : view === 'raw' ? (
        <div className="h-[320px] overflow-hidden rounded-md border">
          <Code key={digest} text={contract.data} language="typescript" label={CONTRACT} />
        </div>
      ) : cards.length === 0 ? (
        <div className="text-[13px] text-ink-muted">It offers no function.</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {cards.map((card) => {
            const called = counts.get(card.name);
            const unfolded = open === card.name;
            return (
              <div
                key={card.name}
                className={cx(
                  'rounded-md border',
                  called === undefined
                    ? 'border-line'
                    : 'border-accent bg-[color-mix(in_srgb,var(--accent)_9%,transparent)]',
                )}
              >
                <button
                  type="button"
                  aria-expanded={unfolded}
                  className="flex h-9 w-full items-center gap-2 px-2.5 text-left"
                  onClick={() => {
                    setOpen(unfolded ? undefined : card.name);
                  }}
                >
                  {unfolded ? (
                    <ChevronDown size={13} className="shrink-0 text-ink-secondary" />
                  ) : (
                    <ChevronRight size={13} className="shrink-0 text-ink-muted" />
                  )}
                  <span
                    className={cx(
                      'mono min-w-0 flex-1 truncate text-[13px]',
                      called === undefined ? 'text-ink-secondary' : 'font-semibold text-ink',
                    )}
                  >
                    {card.name}
                  </span>
                  {/* A count is among the connection's own calls, and never says "not called". */}
                  {facts !== undefined && total > 0 && (
                    <span
                      className={cx(
                        'figures shrink-0 text-xs',
                        called === undefined ? 'text-ink-muted' : 'font-semibold text-ink',
                      )}
                    >
                      {called === undefined ? 'none' : String(called)} of the {total}
                    </span>
                  )}
                </button>
                {unfolded && (
                  <div className="border-t px-2.5 [&>section]:border-b-0 [&>section]:py-3">
                    <FunctionReading card={card} agentId={agentId} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * A CONNECTION'S PANEL: who uses whom and who answered, how it stands,
 * the calls on that line among the calls that were read, and the
 * contract of the agent used. Every figure says what it was counted in.
 */
export function ConnectionPanel({
  line,
  picture,
  names,
  facts,
  sample,
  defaults,
  packages,
  search,
  writes,
  onRemove,
  onPutBack,
  onMock,
}: {
  line: MapLine;
  picture: Picture;
  names: ReadonlyMap<string, string>;
  /** What the sample holds of the line. */
  facts: LineFacts | undefined;
  sample: Sample;
  defaults: ReadonlyMap<string, string | undefined>;
  packages: ReadonlyMap<string, string>;
  search: MapSearch;
  writes: boolean;
  onRemove: () => void;
  onPutBack: () => void;
  /** Has the tests of the agent that uses replace the agent used with a mock, or no more. */
  onMock: (mocked: boolean) => void;
}): ReactNode {
  const [clock] = useClock();
  const client = useQueryClient();
  const [whole, setWhole] = useState(false);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const nameOf = (id: string): string => names.get(id) ?? id;
  const serves = line.kind === 'serves';
  // A line of an agent's tests: the tests use the agent, and no call of the plane's runs on it.
  const ofTests = line.kind === 'tests';
  const from = picture.byId.get(line.from);
  const to = picture.byId.get(line.to);
  const face = serves ? line.from : to?.type === 'interface' ? line.to : undefined;
  const setting = face === undefined ? undefined : defaults.get(face);
  const bound = face !== undefined && boundByThePlane(face);
  const choose = (id: string): MapSearch => chosenOnMap(search, { kind: 'agent', id });
  const calls = facts?.calls ?? [];
  const shown = whole ? calls : calls.slice(0, CALLS_SHOWN);
  const answered = [...(facts?.answerers ?? [])].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  const joint = cx(
    'ml-[13px] flex min-h-5 items-center gap-3 border-l py-0.5 pl-6 text-xs text-ink-muted',
    (facts?.running ?? 0) > 0 ? 'border-accent' : 'border-line-strong',
  );
  // The contract shown is the agent used's; of a line to an implementor, the interface's.
  const offers = serves ? line.from : line.to;
  const faceEntry = face === undefined ? undefined : picture.byId.get(face)?.entry;
  const offer = serves
    ? makeDefaultOffer({
        standing: line.standing,
        isDefault: setting === line.to,
        bound,
        stamped: to?.entry?.implements?.find((one) => one.id === line.from)?.contractHash,
        contract:
          faceEntry?.contract === undefined
            ? undefined
            : sha256Hex(new TextEncoder().encode(faceEntry.contract)),
        compatible: faceEntry?.contractCompatibleWith ?? [],
      })
    : undefined;
  const refusal =
    offer === undefined || offer.offered
      ? undefined
      : defaultRefusal(offer.why, nameOf(line.to), nameOf(line.from));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex w-full flex-col gap-3 px-4 pt-4 pb-4">
        <div className="flex flex-col gap-1">
          <Party agent={from} id={line.from} to={choose(line.from)} />
          <div className={joint}>{serves ? 'served by' : ofTests ? 'its tests use' : 'uses'}</div>
          <Party
            agent={to}
            id={line.to}
            {...(to === undefined ? {} : { to: choose(line.to) })}
            {...(serves && !bound ? { word: defaultWord(setting, line.to) } : {})}
          />
          {!serves && !ofTests && answered.length > 0 && (
            <>
              {/* Who answered is read off the calls: each agent that did,
                  with how many of them. Whether one is the default is the
                  setting's word. */}
              <div className={joint}>answered by</div>
              {answered.map(([answerer, count]) => (
                <Party
                  key={answerer}
                  agent={picture.byId.get(answerer)}
                  id={answerer}
                  to={choose(answerer)}
                  word={`${String(count)} of ${String(calls.length)}${bound ? '' : ` · ${defaultWord(setting, answerer)}`}`}
                />
              ))}
              <div className="ml-[38px] text-xs leading-snug text-ink-muted">
                Worked out: a call names who called and who answered, and not the interface between
                them.
              </div>
            </>
          )}
        </div>
        {line.standing === 'draft' ? (
          <div className="flex items-start gap-2">
            <Tag>Draft</Tag>
            <span className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">
              Not on the plane yet. It comes with the next deploy of {nameOf(line.owner)}.
            </span>
            {writes && (
              <Button small onClick={onRemove}>
                Remove
              </Button>
            )}
          </div>
        ) : line.standing === 'gone' ? (
          <div className="flex items-start gap-2">
            <Tag>Draft</Tag>
            <span className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">
              Removed in the draft. The plane keeps it until the next deploy of {nameOf(line.owner)}
              .
            </span>
            {writes && (
              <Button small onClick={onPutBack}>
                <Undo2 size={12} />
                Put back
              </Button>
            )}
          </div>
        ) : line.standing === 'discarded' ? (
          <div className="text-xs leading-snug text-ink-muted">
            Of a draft that was discarded. It is there again once the draft is put back.
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[13px] text-ink">
            {(facts?.running ?? 0) > 0 && <span className="ring" aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              {ofTests ? (
                <span className="text-ink-muted">
                  The tests call it when they run, at a deploy of {nameOf(line.owner)}.
                </span>
              ) : calls.length === 0 ? (
                <span className="text-ink-muted">
                  {sample.read === undefined
                    ? 'The calls are being read.'
                    : `None of the ${String(sample.size)} calls read ran on this connection.`}
                </span>
              ) : (
                <>
                  {facts?.running ?? 0} {facts?.running === 1 ? 'call' : 'calls'} now · last at{' '}
                  <span className="figures">{timeOfDay(calls[0]?.at ?? '', clock, true)}</span>
                </>
              )}
            </span>
            {writes && (
              <Button small look="quiet" onClick={onRemove}>
                Remove
              </Button>
            )}
          </div>
        )}
        {/* A MOCK IS OF THIS CONNECTION: the tests of the agent that uses
            replace the agent used, and it is said and changed here, where
            the connection is. */}
        {line.kind === 'uses' &&
          (line.standing === 'plane' || line.standing === 'draft') &&
          from !== undefined &&
          carriesTests(from) && <MockLine mock={line.mock} writes={writes} onMock={onMock} />}
        {serves && (
          // Make default now acts on the plane at once: it is the
          // Settings tab's own write of the setting, and no draft.
          <div className="flex flex-col gap-1">
            {offer?.offered === true && writes ? (
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">
                  It acts on the plane at once: from the next call on, a caller of{' '}
                  {nameOf(line.from)} that names no implementor is served by {nameOf(line.to)}.
                </span>
                <Button
                  small
                  onClick={() => {
                    setTrouble(undefined);
                    void gateway
                      .configSet({
                        client: plane,
                        body: { key: `${line.from}/default`, value: line.to },
                      })
                      .then((result) => {
                        unwrap(result, 'the default');
                        return client.invalidateQueries({ queryKey: keys.config(line.from) });
                      })
                      .catch((error: unknown) => {
                        setTrouble(wordsOf(error));
                      });
                  }}
                >
                  Make default now
                </Button>
              </div>
            ) : (
              refusal !== undefined && (
                <div className="text-xs leading-snug text-ink-muted">{refusal}</div>
              )
            )}
            {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
          </div>
        )}
        {(calls.length > 0 || (facts?.either ?? 0) > 0 || (facts?.before ?? 0) > 0) && (
          <>
            <PartHead word="Calls">
              <span className="flex-1" />
              {calls.length > CALLS_SHOWN && (
                <button
                  type="button"
                  className="figures font-normal tracking-normal text-ink-secondary normal-case hover:text-ink hover:underline"
                  onClick={() => {
                    setWhole(!whole);
                  }}
                >
                  {whole ? 'The newest' : `All ${String(calls.length)}`}
                </button>
              )}
            </PartHead>
            {/* ONE SAMPLE for the caption, the list and the counts: the calls that were read, each once. */}
            <div className="-mt-1.5 text-xs leading-snug text-ink-muted">
              {calls.length} of the {sample.size} calls read
              {sample.at !== undefined && (
                <>
                  {' '}
                  at <Moment at={sample.at}>{timeOfDay(sample.at, clock)}</Moment>
                </>
              )}{' '}
              ran on this connection{facts?.worked === true ? ', worked out' : ''}.
              {(facts?.either ?? 0) > 0 &&
                ` ${String(facts?.either ?? 0)} more ran between these two agents on this line or another: a call does not say which, so they count on neither.`}
              {(facts?.before ?? 0) > 0 &&
                ` ${String(facts?.before ?? 0)} more ran before the versions that run now, and count on no line.`}
            </div>
            <div className="-mx-2 flex flex-col">
              {shown.map((call) => (
                <CallLine key={call.callId} call={call} />
              ))}
            </div>
          </>
        )}
        <Contract
          agentId={offers}
          digest={packages.get(offers)}
          facts={facts}
          name={nameOf(offers)}
        />
      </div>
    </div>
  );
}

/**
 * Whether the tests of an agent replace what it uses with a mock: one
 * box to tick, in a few words, where the page may write, and the same
 * words where it may not. A mock is of a connection, and is changed
 * where it is.
 */
function MockLine({
  mock,
  writes,
  onMock,
}: {
  mock: Mock | undefined;
  writes: boolean;
  onMock: (mocked: boolean) => void;
}): ReactNode {
  if (!writes) {
    return mock === undefined ? null : (
      <div className="text-[13px] text-ink">Tests mock this agent</div>
    );
  }
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
      <input
        type="checkbox"
        className="accent-[var(--accent)]"
        checked={mock !== undefined}
        onChange={(event) => {
          onMock(event.target.checked);
        }}
      />
      <span>Tests mock this agent</span>
      {mock === 'draft' && <span className="text-xs text-ink-muted">· not on the plane yet</span>}
    </label>
  );
}

/** What joins an agent to a small thing of its own, in words. */
const JOINS: Record<ThingPart, string> = {
  uses: 'uses',
  tests: 'its tests use',
  serves: 'implements',
};

/**
 * What a small thing of an agent is, in words.
 *
 * @param thing - The thing.
 */
export function thingWords(thing: MapThing): string {
  const rest = thing.entry.slice(thing.entry.indexOf(':') + 1);
  const tests = thing.part === 'tests';
  if (thing.part === 'serves') {
    return `An OpenAPI document the agent implements: it answers the document's operations for itself. ${rest}`;
  }
  switch (thing.kind) {
    case 'npm':
      return `An npm package, by the name and the range the source asks: ${rest}.`;
    case 'mcp':
      return /^https?:\/\//.test(rest)
        ? `An MCP server, reached at ${rest}.`
        : `A local MCP server, run by the command ${rest}.`;
    case 'openapi':
      return `An OpenAPI document: ${rest}.`;
    case 'file':
      return rest.endsWith('/')
        ? `A folder of files the ${tests ? 'tests are' : 'agent is'} given: ${rest}.`
        : `A file the ${tests ? 'tests are' : 'agent is'} given: ${rest}.`;
    case 'platform':
      return 'A platform agent, which every namespace reaches by the same id.';
    case 'agent':
      return 'An agent of the namespace, outside the prefixes the Map is narrowed to.';
  }
}

/** The mark a small thing is told by in its panel. */
function ThingMark({ thing }: { thing: MapThing }): ReactNode {
  if (thing.kind === 'platform') return <KindMark kind="plane" size={24} />;
  if (thing.kind === 'agent') return <Avatar agentId={thing.entry} size={24} />;
  return <KindMark kind={thing.kind} size={22} />;
}

/**
 * A SMALL THING OF AN AGENT: what it or its tests use that is no agent
 * of the namespace, the document it implements. The panel says whose it
 * is and what it is, holds the file of an entry that names one, says
 * whether the tests replace a platform agent the agent uses with a
 * mock, and removes the entry.
 */
export function ThingPanel({
  thing,
  picture,
  planeAgents,
  search,
  writes,
  onRemove,
  onMock,
  onDiscardNew,
}: {
  thing: MapThing;
  picture: Picture;
  planeAgents: PlaneAgents;
  search: MapSearch;
  writes: boolean;
  onRemove: () => void;
  /** Has the tests of the agent replace the thing with a mock, or no more. */
  onMock: (mocked: boolean) => void;
  /** Discards the draft of an agent never deployed, kept to be put back. */
  onDiscardNew: (agentId: string) => void;
}): ReactNode {
  const { drafts } = useDrafts();
  const names = thing.kind === 'platform';
  const owner = picture.byId.get(thing.owner);
  // An entry that names a file has its file here: how it stands, and
  // the sheet that shows it, replaces it and gives it another path.
  const rest = thing.entry.slice(thing.entry.indexOf(':') + 1);
  const file =
    thing.kind === 'file' || (thing.part === 'serves' && isFileGrantPath(rest))
      ? {
          scope: thing.part === 'tests' ? ('tests' as const) : ('source' as const),
          entry: thing.entry,
        }
      : undefined;
  const deployed = planeAgents.byId.get(thing.owner);
  const draft = drafts[thing.owner];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cx('min-h-0 overflow-y-auto', file === undefined ? 'flex-1' : 'shrink-0')}>
        <div className="flex w-full flex-col gap-3 px-4 pt-4 pb-4">
          <div className="flex flex-col gap-1">
            <Party
              agent={picture.byId.get(thing.owner)}
              id={thing.owner}
              to={chosenOnMap(search, { kind: 'agent', id: thing.owner })}
            />
            <div className="ml-[13px] flex min-h-5 items-center border-l border-line-strong py-0.5 pl-6 text-xs text-ink-muted">
              {JOINS[thing.part]}
            </div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center">
                <ThingMark thing={thing} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] text-ink">
                  {names ? thing.entry : thingName(thing.entry)}
                </span>
                {!names && (
                  <span className="mono truncate text-[11px] text-ink-muted" title={thing.entry}>
                    {thing.entry}
                  </span>
                )}
              </div>
            </div>
          </div>
          <p className="text-[13px] leading-snug text-ink-secondary">{thingWords(thing)}</p>
          {/* A platform agent the agent uses may be replaced by a mock in its tests. */}
          {thing.part === 'uses' &&
            thing.kind === 'platform' &&
            owner !== undefined &&
            carriesTests(owner) && <MockLine mock={thing.mock} writes={writes} onMock={onMock} />}
          {thing.fresh && (
            <div className="flex items-start gap-2">
              <Tag>Draft</Tag>
              <span className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">
                Not on the plane yet. It comes with the next deploy of {thing.owner}.
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            {thing.kind === 'platform' && (
              <Link
                to="/map"
                search={{ agent: thing.entry }}
                className="text-xs text-accent-text hover:underline"
              >
                Open {thing.entry} on the platform&apos;s Map
              </Link>
            )}
            <span className="flex-1" />
            {writes && (
              <Button small look="quiet" onClick={onRemove}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {file !== undefined &&
        (deployed !== undefined ? (
          <SourceTab
            key={thing.id}
            agent={deployed}
            planeAgents={planeAgents}
            simple
            part={{ file }}
          />
        ) : (
          draft !== undefined && (
            <NewSource
              key={thing.id}
              draft={draft}
              planeAgents={planeAgents}
              simple
              part={{ file }}
              onDiscardNew={onDiscardNew}
            />
          )
        ))}
    </div>
  );
}

/** What stands in the column where the address names a connection the Map does not draw. */
export function NoConnection({ words }: { words: string }): ReactNode {
  return <Quiet>{words}</Quiet>;
}
