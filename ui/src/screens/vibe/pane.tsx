// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import { Check, Maximize2, Minimize2, MoreHorizontal, SquarePen } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { plane, unwrap } from '../../api/plane.js';
import { useAskAgain, useAssistant } from '../../api/queries.js';
import { AGENT_TABS } from '../../app/search.js';
import type { AgentTab } from '../../app/search.js';
import { Button, IconButton, Menu, MenuItem, Quiet } from '../../components/ui.js';
import { VibeMark } from '../../components/vibe-mark.js';
import * as gateway from '../../gateway/sdk.gen.js';
import { useNamedAgents, usePlaneAgents } from '../../model/plane-agents.js';
import { VIBE_AGENT } from '../../model/vibe.js';
import type { About } from '../../model/vibe.js';
import { useClock, usePref } from '../../state/prefs.js';
import {
  letOfferBe,
  newConversation,
  sendTurn,
  takeOffer,
  unpinVibe,
  useRowChoice,
  useVibeConversation,
  useVibeOffers,
  useVibeOpen,
  useVibePinned,
  useVibeWide,
  vibeWorking,
} from '../../state/vibe.js';
import type { Offer } from '../../state/vibe.js';
import { Column } from '../column.js';
import { Box } from './box.js';
import { Turn } from './turn.js';

// The coding assistant's pane: one of the two things the right column
// holds, on every screen, closed until the reader asks for it. The
// reader writes what they want of the plane's agents, and the plane's
// own coding assistant does it by itself; what is on the screen is what
// the request is about.

/** The words of an agent's tabs, as its screen says them. */
const TAB_WORDS: Record<AgentTab, string> = {
  trace: 'Trace',
  calls: 'Calls',
  source: 'Source',
  settings: 'Settings',
  contract: 'Contract',
  code: 'Compiled',
};

/** What the screen shows of where the reader stands: the agent that is
 * open, its tab, and the call that is open. */
function useScreenAbout(): About | undefined {
  const location = useRouterState({ select: (state) => state.location });
  return useMemo(() => {
    const path = location.pathname;
    if (!path.startsWith('/agents/') || path.length <= '/agents/'.length) return undefined;
    const agent = decodeURIComponent(path.slice('/agents/'.length));
    const search = location.search as { tab?: unknown; call?: unknown };
    const tab = (AGENT_TABS as readonly string[]).includes(String(search.tab))
      ? (search.tab as AgentTab)
      : 'trace';
    return {
      agent,
      tab: TAB_WORDS[tab],
      ...(typeof search.call === 'string' && search.call !== '' ? { call: search.call } : {}),
    };
  }, [location.pathname, location.search]);
}

/**
 * A result of an earlier turn that this browser began to take and did
 * not keep whole: the reader takes it again, having seen what stands
 * now, or lets it be, the result staying on the plane.
 */
function OfferLine({ offer }: { offer: Offer }): ReactNode {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-3 mt-3 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-[13px] text-ink-secondary">
      <span className="min-w-0 flex-1">
        Some changes from message {offer.number} couldn't be saved in this browser.
        {offer.trouble !== undefined && (
          <span className="mt-0.5 block text-xs text-bad">{offer.trouble}</span>
        )}
      </span>
      <Button
        small
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void takeOffer(offer).finally(() => {
            setBusy(false);
          });
        }}
      >
        Apply changes again
      </Button>
      <Button
        small
        look="quiet"
        disabled={busy}
        onClick={() => {
          letOfferBe(offer);
        }}
      >
        Leave unchanged
      </Button>
    </div>
  );
}

/** The most of a selected text that rides a request. */
const SELECTED_MOST = 4000;

/**
 * The text the reader selected last in the source on the screen. A
 * press into the pane's box takes the browser's selection with it, so
 * the text is kept as it is selected, and let go when the reader puts
 * the cursor back in the source with nothing selected, or stands
 * elsewhere.
 */
function useSourceSelection(source: string | undefined): string | undefined {
  const [kept, setKept] = useState<{ source: string; text: string } | undefined>(undefined);
  useEffect(() => {
    if (source === undefined) return;
    const heard = (): void => {
      const selection = window.getSelection();
      if (selection === null) return;
      const node = selection.anchorNode;
      const element = node instanceof Element ? node : (node?.parentElement ?? null);
      if (element === null || element.closest('.cm-content') === null) return;
      const text = selection.isCollapsed ? '' : selection.toString().trim();
      setKept(text === '' ? undefined : { source, text: text.slice(0, SELECTED_MOST) });
    };
    document.addEventListener('selectionchange', heard);
    return () => {
      document.removeEventListener('selectionchange', heard);
    };
  }, [source]);
  return kept !== undefined && kept.source === source ? kept.text : undefined;
}

/** The pane. */
export function VibePane({ focus }: { focus: number }): ReactNode {
  const [, setOpen] = useVibeOpen();
  const [wide, setWide] = useVibeWide();
  const [allSteps, setAllSteps] = usePref<boolean>('vibe.steps', false);
  const assistant = useAssistant();
  const [choice, setChoice] = useRowChoice(assistant.data?.assistant);
  const [clock] = useClock();
  const utc = clock === 'utc';
  const conversation = useVibeConversation();
  const working = vibeWorking(conversation);
  const planeAgents = usePlaneAgents();
  const agent = planeAgents.byId.get(VIBE_AGENT);
  const offers = useVibeOffers(agent !== undefined, assistant.data?.assistant);
  const askAgain = useAskAgain();
  const client = useQueryClient();
  const onScreen = useScreenAbout();
  const selected = useSourceSelection(
    onScreen?.tab === TAB_WORDS.source ? onScreen.agent : undefined,
  );
  const screen = useMemo(
    () => (onScreen === undefined || selected === undefined ? onScreen : { ...onScreen, selected }),
    [onScreen, selected],
  );
  const pinned = useVibePinned();
  // The reader took the line off: it stays off until they stand elsewhere.
  const [off, setOff] = useState<string | undefined>(undefined);
  const shown = pinned ?? screen;
  const shownKey = JSON.stringify({ ...shown, selected: undefined });
  const about = off === shownKey ? undefined : shown;
  const [turnedOn, setTurnedOn] = useState(false);

  const agents = useNamedAgents(planeAgents);

  // An agent of the release stores nothing while nobody set its traces,
  // and a conversation is read from what is stored: the pane sets them
  // at its first opening, with the operation the agent's Settings tab
  // uses. It does so once: a reader who turned them off again is told
  // what that costs, and nothing is set over their choice.
  const [tracesSet, setTracesSet] = usePref<boolean>('vibe.traces', false);
  const traces = agent?.ls.traces;
  const setting = useRef(false);
  useEffect(() => {
    if (traces !== 'off' || tracesSet || setting.current) return;
    setting.current = true;
    void (async () => {
      try {
        unwrap(
          await gateway.agentTraces({
            client: plane,
            path: { agentId: VIBE_AGENT },
            body: { traces: 'on' },
          }),
          'the traces',
        );
        setTracesSet(true);
        setTurnedOn(true);
        askAgain();
      } catch {
        // The pane works without them, and keeps no conversation over a reload.
        setting.current = false;
      }
    })();
  }, [traces, tracesSet, setTracesSet, askAgain]);

  // A turn that ended may have added, changed or removed an agent, and
  // the folder's own commands: the screens ask the plane again.
  const ended = conversation.turns.filter((turn) => turn.endedAt !== undefined).length;
  const endedBefore = useRef(ended);
  useEffect(() => {
    if (ended === endedBefore.current) return;
    endedBefore.current = ended;
    askAgain();
    void client.invalidateQueries({ queryKey: ['vibe', 'offers'] });
  }, [ended, askAgain, client]);

  // The conversation follows its last line while the reader stands at its foot.
  const scroll = useRef<HTMLDivElement>(null);
  const atFoot = useRef(true);
  useEffect(() => {
    const element = scroll.current;
    if (element !== null && atFoot.current) element.scrollTop = element.scrollHeight;
  }, [conversation]);

  const missing = !planeAgents.loading && planeAgents.read && agent === undefined;
  const unconnected = assistant.data === null;
  return (
    <Column
      label="The coding assistant"
      icon={<VibeMark size={18} />}
      title="Coding assistant"
      over={wide}
      onClose={() => {
        setOpen(false);
      }}
      actions={
        <>
          <IconButton
            label="New conversation"
            disabled={working && !conversation.left}
            onClick={newConversation}
          >
            <SquarePen size={15} />
          </IconButton>
          <IconButton
            label={wide ? 'Back beside the screen' : 'Lay it over the middle'}
            active={wide}
            className="max-lg:hidden"
            onClick={() => {
              setWide(!wide);
            }}
          >
            {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </IconButton>
          <Menu
            trigger={
              <button
                type="button"
                aria-label="More"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink data-[state=open]:bg-hover"
              >
                <MoreHorizontal size={16} />
              </button>
            }
          >
            <MenuItem
              icon={allSteps ? <Check size={14} /> : <span />}
              hint="Expand all groups and show full responses"
              onSelect={() => {
                setAllSteps(!allSteps);
              }}
            >
              All steps
            </MenuItem>
          </Menu>
        </>
      }
    >
      <div
        ref={scroll}
        className="quiet-scroll min-h-0 flex-1 overflow-y-auto pb-3"
        onScroll={(event) => {
          const element = event.currentTarget;
          atFoot.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48;
        }}
      >
        {conversation.turns.length === 0 && (
          <div className="px-4 pt-4 text-[13px] text-ink-secondary">
            {missing ? (
              <Quiet>
                The coding assistant needs <span className="mono text-xs">{VIBE_AGENT}</span>, which
                isn't deployed on this platform.
              </Quiet>
            ) : unconnected ? (
              <p>
                Connect a coding assistant to this platform in{' '}
                <Link to="/settings" className="text-accent-text hover:underline">
                  Settings
                </Link>
                .
              </p>
            ) : turnedOn ? (
              <p className="text-ink-muted">
                Tracing is now on for <span className="mono text-xs">{VIBE_AGENT}</span>. This
                conversation is saved in its traces.
              </p>
            ) : (
              traces === 'off' && (
                <p className="text-ink-muted">
                  The traces of <span className="mono text-xs">{VIBE_AGENT}</span> are off.
                  Reloading the page will clear this conversation.
                </p>
              )
            )}
          </div>
        )}
        {conversation.turns.map((turn, index) => (
          <Turn
            key={turn.id}
            turn={turn}
            first={index === 0}
            agents={agents}
            whole={allSteps}
            utc={utc}
          />
        ))}
        {conversation.offers.map((one) => (
          <OfferLine key={one.turn} offer={one} />
        ))}
      </div>
      <Box
        about={about}
        onAboutOff={() => {
          unpinVibe();
          setOff(JSON.stringify({ ...screen, selected: undefined }));
        }}
        commands={offers.data?.commands ?? []}
        offered={offers.data?.offered ?? { models: [], efforts: [] }}
        choice={choice}
        onChoice={setChoice}
        busy={working}
        disabled={missing || unconnected}
        focus={focus}
        onSend={(message, files, sent) => {
          atFoot.current = true;
          // A request about nothing on the screen carries no word of it.
          const named = about !== undefined && Object.keys(about).length > 0;
          sendTurn(message, named ? about : undefined, files, sent);
          unpinVibe();
        }}
      />
    </Column>
  );
}
