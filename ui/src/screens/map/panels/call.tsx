// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { ArrowLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { chosenOnMap } from '../../../app/map-place.js';
import { usePlace } from '../../../app/place.js';
import type { MapSearch } from '../../../app/search.js';
import { standingHere } from '../../../app/search.js';
import { wordsOf } from '../../../api/plane.js';
import { readCallInput } from '../../../api/queries.js';
import { FoldHead } from '../../../components/fold-head.js';
import { Button, cx, ErrorLine, IconButton, Moment, Quiet } from '../../../components/ui.js';
import type { CallSummary } from '../../../gateway/types.gen.js';
import { callable, spoken } from '../../../model/agent.js';
import { humanMs } from '../../../model/figures.js';
import type { Picture } from '../../../model/map/picture.js';
import { noLineWords, offMapWords } from '../../../model/map/route.js';
import type { Hop, Route } from '../../../model/map/route.js';
import { timeOfDay } from '../../../model/time.js';
import { offerBox } from '../../../state/boxed.js';
import { useCallConversation, useCallStanding } from '../../../state/live.js';
import { useClock, usePref } from '../../../state/prefs.js';
import { useOwnCalls } from '../../../state/sent.js';
import { CallMenu } from '../../agent/trace/callmenu.js';
import { ConversationView } from '../../agent/trace/conversation.js';
import { Running } from '../../agent/trace/message.js';
import type { RouteRead } from '../reading.js';
import { PartHead, Party } from './parts.js';

/** One call of a route, on a line of the list. */
function HopLine({
  hop,
  nameOf,
  onOpen,
}: {
  hop: Hop;
  nameOf: (id: string) => string;
  onOpen: () => void;
}): ReactNode {
  const { call, place } = hop;
  const failed = call.status === 'error';
  const worked = place.on === 'line' && place.worked;
  const through = place.on === 'line' && place.worked ? place.through : undefined;
  return (
    <button
      type="button"
      className="-mx-2 flex items-start gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-hover"
      onClick={onOpen}
    >
      {/* A filled place is the call's own record. A hollow one is worked out. */}
      <span
        className={cx(
          'mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
          worked ? 'border text-ink' : place.on === 'none' ? 'text-ink-muted' : 'text-ground',
        )}
        style={
          worked
            ? { borderColor: 'var(--ink)' }
            : place.on === 'none'
              ? {}
              : { background: failed ? 'var(--ui-red)' : 'var(--ink)' }
        }
      >
        {hop.order}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-ink">
          {call.callerAgentId === undefined ? 'An operator' : nameOf(call.callerAgentId)}{' '}
          <span className="text-ink-muted">calls</span>{' '}
          {through === undefined ? nameOf(call.agentId) : nameOf(through)}
        </span>
        {through !== undefined && (
          <span className="truncate text-xs text-ink-muted">
            answered by {nameOf(call.agentId)} · worked out
          </span>
        )}
        {worked && through === undefined && (
          <span className="truncate text-xs text-ink-muted">its line is worked out</span>
        )}
        <span className="mono truncate text-xs text-ink-secondary">{call.function}</span>
        {place.on === 'none' && (
          <span className="truncate text-xs text-ink-muted">{offMapWords(place.why)}</span>
        )}
        {/* Each failure is its own call's record. The Map does not say which caused which. */}
        {failed && call.error !== undefined && (
          <span className="text-xs leading-snug text-bad">{call.error}</span>
        )}
      </span>
      <span className="figures mt-0.5 shrink-0 text-xs text-ink-muted">
        {call.status === 'running' ? <Running since={call.at} /> : humanMs(call.durationMs)}
      </span>
      {call.status === 'running' ? (
        <span className="ring mt-1 shrink-0 text-[11px]" aria-label="Running" />
      ) : failed ? (
        <X size={13} strokeWidth={2.5} className="mt-0.5 shrink-0 text-bad" aria-label="Failed" />
      ) : (
        <Check
          size={13}
          strokeWidth={2.5}
          className="mt-0.5 shrink-0 text-good"
          aria-label="Answered"
        />
      )}
    </button>
  );
}

/**
 * A CHOSEN CALL: what it is, the call menu's own Load in send box, the
 * route it took on the Map as a list, the calls it caused that no line
 * of the Map shows, and its conversation. Each failure the route holds
 * is told as its own call recorded it: the Map does not say which
 * failure caused which. WHAT IS SAID OF THE CALL IS SAID OF THE
 * NAMESPACE: the agent that answered it is looked for among all its
 * agents, whatever prefixes the Map is narrowed to, so its box, its
 * traces and the way to it are there for an agent that is not drawn.
 */
export function CallPanel({
  callId,
  read,
  route,
  namespace,
  names,
  search,
}: {
  callId: string;
  /** The call with the calls it caused, as far as they were read. */
  read: RouteRead;
  /** The call's route on what the Map draws. */
  route: Route | undefined;
  /** The namespace's own picture, every agent of it. */
  namespace: Picture;
  names: ReadonlyMap<string, string>;
  search: MapSearch;
}): ReactNode {
  const [clock] = useClock();
  const place = usePlace();
  const [ownCalls] = useOwnCalls();
  const [folded, setFolded] = usePref<boolean>('map.call.conversation', true);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  // The agent is the read call's own: a stream's word of the call names no other.
  const agent = read.tree === undefined ? undefined : namespace.byId.get(read.tree.call.agentId);
  const debug = agent?.ls?.traces === 'debug';
  const followed = useCallConversation(callId, { utc: clock === 'utc', debug });
  // HOW THE CALL STANDS is told by the one rule of whoever shows a call:
  // as it was read, with the end its own stream brought, so a call that
  // ends while its panel is open is said to have ended and its cancel
  // leaves with its run. Once the stream closed the route is read once
  // more, and each call of it says how it ended.
  const call: CallSummary | undefined = useCallStanding(callId, followed, {
    call: read.tree?.call,
    again: read.again,
  });
  const nameOf = (id: string): string => names.get(id) ?? id;
  const back = (
    <IconButton
      label="Back"
      onClick={() => {
        place.patch({ call: undefined });
      }}
    >
      <ArrowLeft size={16} />
    </IconButton>
  );
  if (call === undefined) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center px-2">{back}</div>
        <Quiet>
          {read.loading ? (
            'Reading the call…'
          ) : (
            <>
              No call found with this ID.
              <span className="mt-1 block">
                By default, the platform keeps completed calls for one day. Links work for as long
                as the platform keeps the call.
              </span>
              <span className="mono mt-3 block text-xs break-all">{callId}</span>
            </>
          )}
        </Quiet>
      </div>
    );
  }
  // The call's own line of its route says what its head says.
  const hops = (route?.hops ?? []).map((hop) =>
    hop.call.callId === callId ? { ...hop, call } : hop,
  );
  const onLine = hops.filter((hop) => hop.place.on !== 'none');
  // Why the open call itself is on no line, where it is on none: its own reason, and no other's.
  const own = hops.find((hop) => hop.call.callId === callId)?.place;
  const ownWhy = own?.on === 'none' ? own.why : 'outside';
  const offMap = hops.filter((hop) => hop.place.on === 'none' && hop.order > 1);
  const failures = hops.filter((hop) => hop.call.status === 'error').length;
  const load = (): void => {
    setTrouble(undefined);
    const here = standingHere();
    void readCallInput(call.callId).then(
      (args) => {
        if (!here()) return;
        // It fills the box and sends nothing: the reader presses Send.
        // The box is the agent's own page's, and the reader is taken there.
        offerBox(call.agentId, call.function, args);
        place.page(call.agentId, {});
      },
      (error: unknown) => {
        if (here()) setTrouble(wordsOf(error));
      },
    );
  };
  const open = (hop: Hop): void => {
    if (hop.call.callId !== callId) place.patch({ call: hop.call.callId });
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cx('min-h-0 overflow-y-auto', folded ? 'flex-1' : 'max-h-[55%] shrink-0')}>
        <div className="flex w-full flex-col gap-3 px-4 pt-2 pb-4">
          <div className="flex flex-col gap-2">
            <div className="-ml-2 flex items-center gap-1">
              {back}
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">
                {spoken(call.function)}{' '}
                <span className="mono ml-1 text-xs font-normal text-ink-muted">
                  {call.function}
                </span>
              </span>
              <CallMenu call={call} debug={debug} standing />
            </div>
            <Party
              agent={agent}
              id={call.agentId}
              {...(agent === undefined
                ? {}
                : { to: chosenOnMap(search, { kind: 'agent', id: call.agentId }) })}
            />
            <div className="flex items-start gap-2 text-[13px] text-ink">
              {call.status === 'running' ? (
                <span className="ring mt-0.5" aria-hidden="true" />
              ) : call.status === 'error' ? (
                <X size={13} strokeWidth={2.5} className="mt-0.5 shrink-0 text-bad" />
              ) : (
                <Check size={13} strokeWidth={2.5} className="mt-0.5 shrink-0 text-good" />
              )}
              <span className="min-w-0 flex-1">
                {call.status === 'running' ? (
                  <>
                    Running <Running since={call.at} />
                  </>
                ) : call.status === 'error' ? (
                  <>
                    <span className="font-semibold text-bad">Failed</span> after{' '}
                    {humanMs(call.durationMs)}
                  </>
                ) : (
                  <>Answered in {humanMs(call.durationMs)}</>
                )}{' '}
                · at <Moment at={call.at}>{timeOfDay(call.at, clock, true)}</Moment>
                {call.status === 'error' && call.error !== undefined && (
                  <span className="mt-0.5 block text-xs leading-snug text-bad">{call.error}</span>
                )}
              </span>
            </div>
          </div>
          {agent?.ls !== undefined && callable(agent.ls.type) && (
            <div className="flex items-center gap-2">
              {/* The call menu's own action, by its own name. */}
              <Button small onClick={load} title="Load the arguments without sending the call">
                Load in send box
              </Button>
              {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
            </div>
          )}
          <PartHead word="Route">
            <span className="flex-1" />
            <span className="figures font-normal tracking-normal text-ink-secondary normal-case">
              {hops.length} {hops.length === 1 ? 'call' : 'calls'}
              {failures > 0 && ` · ${String(failures)} failed`}
            </span>
          </PartHead>
          {route === undefined ? (
            <div className="text-[13px] text-ink-muted">Reading the calls it caused…</div>
          ) : (
            <div className="flex flex-col gap-1">
              {onLine.map((hop) => (
                <HopLine
                  key={hop.call.callId}
                  hop={hop}
                  nameOf={nameOf}
                  onOpen={() => {
                    open(hop);
                  }}
                />
              ))}
              {onLine.length === 0 && (
                <div className="text-[13px] text-ink-muted">
                  This call doesn't appear on the Map because {noLineWords(ownWhy)}. None of the
                  calls it started appear here either.
                </div>
              )}
              {read.cut && (
                <div className="text-xs leading-snug text-ink-muted">
                  This route contains more calls. Open the conversation to see the rest.
                </div>
              )}
            </div>
          )}
          {offMap.length > 0 && (
            <>
              <PartHead word="Outside this Map" />
              <div className="flex flex-col gap-1">
                {offMap.map((hop) => (
                  <HopLine
                    key={hop.call.callId}
                    hop={hop}
                    nameOf={nameOf}
                    onOpen={() => {
                      open(hop);
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="shrink-0 border-t px-4 pb-1 pl-[35px]">
        <FoldHead
          first
          word="Conversation"
          open={!folded}
          onToggle={() => {
            setFolded(!folded);
          }}
        />
      </div>
      {!folded && (
        <div className="flex min-h-0 flex-1 flex-col border-t">
          <ConversationView
            open={call.agentId}
            followed={followed}
            ownCalls={ownCalls}
            debug={debug}
            empty={
              followed.state === 'failed' ? (
                <ErrorLine>{followed.error}</ErrorLine>
              ) : (
                <Quiet>
                  {call.status === 'running'
                    ? 'This call is still running. No further details have been recorded yet.'
                    : 'This function may not record calls, or the records may have expired.'}
                </Quiet>
              )
            }
          />
        </div>
      )}
    </div>
  );
}
