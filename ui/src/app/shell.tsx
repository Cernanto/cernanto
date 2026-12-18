// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  ArrowDown,
  Check,
  ChevronDown,
  GitBranch,
  LayoutGrid,
  Minus,
  Moon,
  Network,
  NotebookPen,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Popover, Tooltip } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';

import {
  DEFAULT_NAMESPACE,
  NAMESPACE_FORM,
  NAMESPACE_PATTERN,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';

import { PLANE_ADDRESS, PLANE_ORIGIN, PlaneError, unansweredWords, wordsOf } from '../api/plane.js';
import {
  makeNamespace,
  removeNamespace,
  useAskAgain,
  useAuth,
  useGitStatus,
  useGitStatuses,
  useLs,
  useNamespaces,
  usePlaneReach,
} from '../api/queries.js';
import { Mark } from '../components/mark.js';
import { PlaneKinds, PlaneNameField, WhatAKindDecides } from '../components/plane.js';
import { VibeMark } from '../components/vibe-mark.js';
import {
  Button,
  Count,
  cx,
  Field,
  IconButton,
  Menu,
  MenuItem,
  MenuLabel,
  MenuLine,
  Moment,
  Tag,
  Tip,
} from '../components/ui.js';
import { isPlatform } from '../model/agent.js';
import { barLine, railCount } from '../model/git.js';
import {
  chooserNamespaces,
  deletableNamespace,
  deleteQuestion,
  noNamespaceOf,
  placeOfEveryNamespace,
  screenPlace,
} from '../model/namespaces.js';
import type { NoNamespace } from '../model/namespaces.js';
import { useNotebooks, useWorkspaceFiles } from '../state/notebooks.js';
import { ownMachine, planeLabel } from '../model/plane.js';
import { usePlaneAgents } from '../model/plane-agents.js';
import { asLeft } from '../model/map/prefix.js';
import { RAIL_WIDTH, screenToKeep } from '../model/screens.js';
import { readTurn, turnNeedsReader } from '../model/vibe.js';
import { VibePane } from '../screens/vibe/pane.js';
import { ACTS_IN, ALL_NAMESPACES, goToNamespace, HERE, NAMESPACE } from '../state/namespace.js';
import { usePlane } from '../state/plane.js';
import { getPrefIn, setPref, useClock, usePref } from '../state/prefs.js';
import { useLook } from '../state/theme.js';
import {
  openVibe,
  useAgentPanel,
  useListBeside,
  useVibeConversation,
  useVibeOpen,
  useVibeOpenings,
  vibeWorking,
} from '../state/vibe.js';
import { chosenOf, mapPlace } from './map-place.js';
import { PlaceProvider } from './place.js';
import { mapSearch } from './search.js';
import { SearchField } from './search-field.js';

/** What the reader says of this plane, under the bar: its kind, one of
 * four with what they decide, and a name of their own for it. Each is
 * kept as it is chosen or typed, so the bar above shows it at once. */
function ThisPlane({ asking, onDone }: { asking: boolean; onDone: () => void }): ReactNode {
  const [plane, say] = usePlane();
  return (
    <div className="flex w-[380px] max-w-[calc(100vw-24px)] flex-col gap-4 p-4">
      <div>
        <div className="flex items-baseline gap-2">
          <h2 className="shrink-0 text-[14px] font-semibold text-ink">
            {asking ? 'What kind of plane is this?' : 'This plane'}
          </h2>
          <span className="mono min-w-0 truncate text-xs text-ink-muted">{PLANE_ADDRESS}</span>
        </div>
        <p className="mt-1 text-xs leading-snug text-ink-muted">
          Its kind and its name stand at the top of every screen, so a call or a delete is never
          made on the wrong plane.
        </p>
        {!plane.chosen && (
          <p className="mt-1.5 text-xs leading-snug text-ink-secondary">
            {ownMachine(PLANE_ADDRESS)
              ? "It was reached at this machine's own address, so it starts as LOCAL."
              : 'It was reached at another address, so it is handled as PRODUCTION until you choose.'}
          </p>
        )}
      </div>
      <section>
        <h3 className="mb-1.5 text-xs font-semibold text-ink">Kind</h3>
        <PlaneKinds />
        <div className="mt-3">
          <WhatAKindDecides />
        </div>
      </section>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">
          Name <span className="font-normal text-ink-muted">· optional</span>
        </span>
        <PlaneNameField />
        <span className="text-xs leading-snug text-ink-muted">
          A word of your own, shown at the top in place of the address.
        </span>
      </label>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">Kept in this browser.</span>
        <Button
          look="main"
          onClick={() => {
            // Asked what the plane is, the reader who leaves the kind as it stands has answered.
            if (asking) say({ kind: plane.kind });
            onDone();
          }}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

/** Where the reader is, always in sight: the plane's kind beside its
 * name, or beside its address while the reader gave it no name. A plane
 * reached at another address than this machine's is asked about once. */
function WhereTheReaderIs(): ReactNode {
  const [plane] = usePlane();
  const [asked, setAsked] = usePref<boolean>('plane.asked', false);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const unasked = !plane.chosen && !asked && !ownMachine(PLANE_ADDRESS);
  useEffect(() => {
    if (!unasked) return;
    setAsking(true);
    setOpen(true);
  }, [unasked]);
  const close = (): void => {
    setOpen(false);
    setAsked(true);
  };
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setAsking(false);
          setOpen(true);
        } else close();
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-left hover:bg-hover data-[state=open]:bg-hover"
          aria-label={`This plane, ${planeLabel(plane, PLANE_ADDRESS)}, ${plane.kind}. Choose its kind or name it`}
          title="This plane's kind and name"
        >
          <span
            className={cx(
              'truncate text-[13px] text-ink',
              plane.name === '' ? 'mono' : 'font-semibold',
            )}
          >
            {planeLabel(plane, PLANE_ADDRESS)}
          </span>
          <Tag filled={plane.kind === 'PRODUCTION'}>{plane.kind}</Tag>
          <ChevronDown size={13} className="shrink-0 text-ink-muted" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} className="sheet z-[60]">
          <ThisPlane asking={asking} onDone={close} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One line of the chooser: a namespace, with the count of its agents,
 * the one the page stands in checked. */
function NamespaceLine({
  name,
  on,
  count,
  here,
  onChoose,
}: {
  name: string;
  /** The branch, the tag or the commit its repository has it at, with what waits to be pulled. */
  on?: { on: string; toPull: number } | undefined;
  count?: number | undefined;
  here: boolean;
  onChoose: () => void;
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onChoose}
      aria-current={here ? 'true' : undefined}
      className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-hover"
    >
      <span className="flex w-4 shrink-0 justify-center">{here && <Check size={14} />}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {on !== undefined && (
        <span className="mono flex max-w-[110px] shrink-0 items-center gap-1 truncate text-[11px] text-ink-muted">
          <span className="truncate">{on.on}</span>
          {on.toPull > 0 && (
            <span className="flex shrink-0 items-center">
              <ArrowDown size={10} />
              {on.toPull}
            </span>
          )}
        </span>
      )}
      {count !== undefined && <span className="text-xs text-ink-muted">{count}</span>}
    </button>
  );
}

/** From how many namespaces of the reader's own the chooser's list has
 * a filter at its head. */
const MANY_NAMESPACES = 9;

/** The one namespace this page stands in, as the bar says it: none on
 * the page of every namespace and where the address names none. */
const STANDS_IN: string | undefined =
  ALL_NAMESPACES || HERE.refused !== undefined ? undefined : NAMESPACE;

/**
 * The namespace the page stands in, always in sight beside the plane,
 * with the way to another: the reader's namespaces, the platform's own,
 * and every namespace at once; and, at the foot, the delete of the one
 * the page stands in, when a person made it, and the making of a new
 * one. Choosing one opens the page there, so the whole screen is of the
 * namespace the bar names.
 */
function NamespaceChooser(): ReactNode {
  const namespaces = useNamespaces();
  const [open, setOpen] = useState(false);
  // Another namespace opens on the screen the reader is on. ITS MAP IS
  // OPENED AS IT WAS LEFT THERE: the address the page is led to says the
  // prefixes that namespace's Map was narrowed to, which the browser
  // keeps for it, since an address that names none is the whole Map.
  const place = screenPlace(useRouterState({ select: (state) => state.location.pathname }));
  const placeIn = (namespace: string): string =>
    place === '#/map'
      ? mapPlace(asLeft(getPrefIn<unknown>(namespace, 'map.prefix', undefined)))
      : place;
  // Where the page's namespace is in its repository stands under its
  // name; the list says it for every namespace, read when it opens.
  const git = useGitStatus(STANDS_IN !== undefined);
  const everywhere = useGitStatuses(open);
  const line = barLine(git.data);
  const lineOf = (name: string): { on: string; toPull: number } | undefined =>
    barLine((everywhere.data ?? []).find((status) => status.namespace === name));
  const [filter, setFilter] = useState('');
  const [naming, setNaming] = useState(false);
  const [typed, setTyped] = useState('');
  const [making, setMaking] = useState(false);
  const [refused, setRefused] = useState('');
  const [asking, setAsking] = useState(false);
  // The notebooks of the namespace's own go with it, so the question counts them: asked for at the press alone.
  const books = useNotebooks(asking && STANDS_IN !== undefined);
  const workspaceFiles = useWorkspaceFiles(asking && STANDS_IN !== undefined);
  const readyToRemove =
    books.isSuccess && workspaceFiles.isSuccess && !books.isFetching && !workspaceFiles.isFetching;
  const ownFiles = (workspaceFiles.data ?? []).filter((f) => f.origin === 'namespace').length;
  const ownBooks = (books.data ?? []).filter((one) => one.origin === 'namespace').length;
  const [removing, setRemoving] = useState(false);
  const [step, setStep] = useState('');
  const deletable = deletableNamespace(namespaces.data ?? [], STANDS_IN);
  const { own, platform } = useMemo(
    () => chooserNamespaces(namespaces.data ?? []),
    [namespaces.data],
  );
  const shown = filter.trim() === '' ? own : own.filter((one) => one.name.includes(filter.trim()));
  const name = typed.trim();
  const make = (): void => {
    if (name === '' || making) return;
    if (!NAMESPACE_PATTERN.test(name)) {
      setRefused(`${NAMESPACE_FORM.charAt(0).toUpperCase()}${NAMESPACE_FORM.slice(1)}.`);
      return;
    }
    setMaking(true);
    setRefused('');
    makeNamespace(name).then(
      () => {
        goToNamespace(name, placeIn(name));
      },
      (error: unknown) => {
        setMaking(false);
        setRefused(wordsOf(error));
      },
    );
  };
  // A delete asks once, on its own line: the namespace goes with its
  // agents, their settings and their logins, and its notebooks.
  const remove = (): void => {
    if (deletable === undefined || removing || !readyToRemove) return;
    setRemoving(true);
    setRefused('');
    removeNamespace(deletable.name, (line) => {
      setStep(line.replace(/\n$/, ''));
    }).then(
      () => {
        // The page of a namespace that is gone opens in the one every plane has.
        goToNamespace(DEFAULT_NAMESPACE, '#/agents');
      },
      (error: unknown) => {
        setRemoving(false);
        setStep('');
        setRefused(wordsOf(error));
      },
    );
  };
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        // A delete under way keeps the chooser open until it ends.
        if (!next && removing) return;
        setOpen(next);
        if (next) return;
        // Left, the chooser forgets what was typed into it.
        setFilter('');
        setNaming(false);
        setTyped('');
        setRefused('');
        setAsking(false);
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-left hover:bg-hover data-[state=open]:bg-hover"
          aria-label={
            STANDS_IN !== undefined
              ? `The namespace ${STANDS_IN}. Choose another`
              : ALL_NAMESPACES && HERE.refused === undefined
                ? 'Every namespace of this plane. Choose a namespace'
                : 'No namespace. Choose one'
          }
        >
          <span className="flex max-w-[150px] flex-col justify-center leading-tight">
            <span className="truncate text-[13px] text-ink">
              {STANDS_IN ??
                (ALL_NAMESPACES && HERE.refused === undefined ? 'All namespaces' : 'No namespace')}
            </span>
            {line !== undefined && (
              <span className="mono flex items-center gap-1 text-[10px] text-ink-muted">
                <span className="truncate">{line.on}</span>
                {line.toPull > 0 && (
                  <span className="flex shrink-0 items-center">
                    <ArrowDown size={9} />
                    {line.toPull}
                  </span>
                )}
              </span>
            )}
          </span>
          <ChevronDown size={13} className="shrink-0 text-ink-muted" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} className="sheet z-[60]">
          <div className="flex w-[260px] max-w-[calc(100vw-24px)] flex-col p-1">
            {own.length >= MANY_NAMESPACES && (
              <div className="px-1 pt-1 pb-1.5">
                <Field
                  value={filter}
                  placeholder="Filter"
                  aria-label="Filter the namespaces"
                  spellCheck={false}
                  onChange={(event) => {
                    setFilter(event.target.value);
                  }}
                />
              </div>
            )}
            <div className="max-h-[50vh] overflow-y-auto">
              {shown.map((one) => (
                <NamespaceLine
                  key={one.name}
                  name={one.name}
                  on={lineOf(one.name)}
                  count={one.agents}
                  here={one.name === STANDS_IN}
                  onChoose={() => {
                    goToNamespace(one.name, placeIn(one.name));
                  }}
                />
              ))}
            </div>
            <div className="my-1 h-px bg-line" />
            <NamespaceLine
              name={PLATFORM_NAMESPACE}
              count={platform?.agents}
              here={STANDS_IN === PLATFORM_NAMESPACE}
              onChoose={() => {
                goToNamespace(PLATFORM_NAMESPACE, placeIn(PLATFORM_NAMESPACE));
              }}
            />
            <NamespaceLine
              name="All namespaces"
              here={ALL_NAMESPACES && HERE.refused === undefined}
              onChoose={() => {
                goToNamespace({ all: true }, placeOfEveryNamespace(place));
              }}
            />
            <div className="my-1 h-px bg-line" />
            {deletable !== undefined &&
              (asking ? (
                <div className="flex min-h-8 w-full items-center gap-2 py-1 pr-1 pl-2 text-[13px] text-ink">
                  <span className="min-w-0 flex-1 leading-snug">
                    {removing && step !== ''
                      ? step
                      : readyToRemove
                        ? deleteQuestion(deletable, ownBooks, ownFiles)
                        : books.isError || workspaceFiles.isError
                          ? 'Could not load the notebooks and files.'
                          : 'Checking notebooks and files…'}
                  </span>
                  <Button
                    small
                    look="danger"
                    disabled={removing || !readyToRemove}
                    onClick={remove}
                  >
                    Delete
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAsking(true);
                    void books.refetch();
                    void workspaceFiles.refetch();
                    setNaming(false);
                    setRefused('');
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-hover"
                >
                  <span className="flex w-4 shrink-0 justify-center">
                    <Minus size={14} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">Delete {deletable.name}</span>
                </button>
              ))}
            {naming ? (
              <form
                className="flex items-center gap-1.5 px-1 pb-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  make();
                }}
              >
                <Field
                  autoFocus
                  value={typed}
                  aria-label="The new namespace's name"
                  maxLength={63}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  className="mono"
                  onChange={(event) => {
                    setTyped(event.target.value);
                    setRefused('');
                  }}
                />
                <Button type="submit" look="main" disabled={name === '' || making}>
                  Make
                </Button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNaming(true);
                  setAsking(false);
                }}
                className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-ink hover:bg-hover"
              >
                <span className="flex w-4 shrink-0 justify-center">
                  <Plus size={14} />
                </span>
                New namespace
              </button>
            )}
            {refused !== '' && (
              <p className="px-2 pb-1.5 text-xs leading-snug text-bad" role="alert">
                {refused}
              </p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Whether the screen is fresh, and whether the plane is reached: when
 * the plane last answered the list of agents, with the button that
 * asks again. It says so in red from the first request of the page's
 * that got no answer until the next that gets one, and where the plane
 * answered but its list could not be read; the moment of the last list
 * that was read stays beside it, and the reason is under the pointer.
 */
function Freshness(): ReactNode {
  const ls = useLs();
  const reach = usePlaneReach();
  const askAgain = useAskAgain();
  // The plane answering again, after a request it did not answer, is
  // the moment to ask it for what the screens show: once, and by no clock.
  const wasLost = useRef(false);
  useEffect(() => {
    if (!reach.answered) {
      wasLost.current = true;
      return;
    }
    if (wasLost.current) {
      wasLost.current = false;
      askAgain();
    }
  }, [reach.answered, askAgain]);
  if (!reach.answered || ls.isError) {
    const why = reach.answered ? wordsOf(ls.error) : unansweredWords(reach.cause ?? '');
    return (
      // The plane's own words may end with no stop of their own.
      <Tip label={`${/[.!?]$/.test(why) ? why : `${why}.`} Press to ask again.`}>
        <button
          type="button"
          onClick={askAgain}
          className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-bad hover:bg-hover"
        >
          <RefreshCw size={13} className={cx('shrink-0', ls.isFetching && 'animate-spin')} />
          <span className="whitespace-nowrap">
            {reach.answered ? 'Not updated' : 'Not connected'}
          </span>
          {ls.data !== undefined && (
            <span className="whitespace-nowrap text-ink-muted max-md:hidden">
              {/* The blank before the point is for a reader who hears the line. */}
              {' · updated '}
              <Moment at={ls.data.sampledAt} />
            </span>
          )}
        </button>
      </Tip>
    );
  }
  return (
    <Tip label="Ask the plane again">
      <button
        type="button"
        onClick={askAgain}
        className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink"
      >
        <RefreshCw size={13} className={cx(ls.isFetching && 'animate-spin')} />
        {ls.data === undefined ? (
          'Loading'
        ) : (
          <span>
            Updated <Moment at={ls.data.sampledAt} />
          </span>
        )}
      </button>
    </Tip>
  );
}

/** The reader's menu: the clock, the look, and Settings. */
function ReaderMenu(): ReactNode {
  const [clock, setClock] = useClock();
  const [look, turnLook] = useLook();
  const navigate = useNavigate();
  return (
    <Menu
      trigger={
        <button
          type="button"
          aria-label="Your menu"
          className="flex size-8 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-secondary hover:text-ink"
        >
          <User size={16} />
        </button>
      }
    >
      <MenuLabel>Signed in</MenuLabel>
      <div className="px-2 pb-1 text-[13px] text-ink-secondary">
        The operator of this machine, <span className="mono text-xs">local</span>
      </div>
      <MenuLine />
      <MenuLabel>Clock</MenuLabel>
      <MenuItem
        icon={clock === 'local' ? <Check size={14} /> : undefined}
        onSelect={() => {
          setClock('local');
        }}
      >
        Local time
      </MenuItem>
      <MenuItem
        icon={clock === 'utc' ? <Check size={14} /> : undefined}
        onSelect={() => {
          setClock('utc');
        }}
      >
        UTC
      </MenuItem>
      <MenuLine />
      <MenuItem icon={look === 'dark' ? <Sun size={14} /> : <Moon size={14} />} onSelect={turnLook}>
        {look === 'dark' ? 'Light look' : 'Dark look'}
      </MenuItem>
      <MenuItem
        icon={<SettingsIcon size={14} />}
        onSelect={() => {
          void navigate({ to: '/settings' });
        }}
      >
        Settings
      </MenuItem>
    </Menu>
  );
}

/** Whether an agent stands open beside the list. A way to the Agents
 * screen then leads nowhere new, and is held from opening the agent
 * afresh: its tab and its place in the conversation stay. */
function useAgentOpen(): boolean {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const beside = useListBeside();
  return beside && path.startsWith('/agents/') && path.length > '/agents/'.length;
}

/** What holds a link where the reader already is: a press of it goes nowhere. */
const STAY = {
  onClick: (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault();
  },
};

/**
 * A button of the right column, in the bar. The column holds one thing
 * at a time, the open agent's info or the coding assistant, and the
 * buttons that open them stand side by side and look alike: a drawing
 * with no word, named when the reader points at it, as the column's
 * head names what it holds. They are the largest buttons of the bar, a
 * step over every other drawing of the screen, since with no word
 * beside them the drawing is all a reader has to find them by. The one
 * whose thing is open stands pressed, and a press on it closes the
 * column. Pressed, it is drawn as the bar's field is, since the bar's
 * own ground is the tone a pressed button has elsewhere.
 */
function ColumnButton({
  label,
  pressed,
  onPress,
  children,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
  children: ReactNode;
}): ReactNode {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-pressed={pressed}
        aria-label={label}
        onClick={onPress}
        className={cx(
          'relative flex size-9 shrink-0 items-center justify-center rounded-md border transition-colors duration-150',
          pressed
            ? 'border-line-strong bg-surface text-ink'
            : 'border-transparent text-ink-secondary hover:bg-hover hover:text-ink',
        )}
      >
        {children}
      </button>
    </Tip>
  );
}

/** Whether an agent the plane holds stands open: the screen that has an agent's info. */
function useAgentShown(): boolean {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const planeAgents = usePlaneAgents();
  if (!path.startsWith('/agents/') || path.length <= '/agents/'.length) return false;
  return planeAgents.byId.has(decodeURIComponent(path.slice('/agents/'.length)));
}

/**
 * What the Map has for the right column, in the column's own name for
 * it: what is chosen on the picture, and the namespace itself while
 * nothing is. The Map always has something for the column, so its
 * button stands in the bar for as long as the reader is on the Map;
 * nothing on every other screen.
 */
function useMapColumn(): string | undefined {
  const onTheMap = useRouterState({ select: (state) => state.location.pathname === '/map' });
  const said = useRouterState({ select: (state) => state.location.search });
  if (!onTheMap) return undefined;
  const chosen = chosenOf(mapSearch(said));
  if (chosen === undefined) return 'Namespace';
  return chosen.kind === 'agent'
    ? 'Agent'
    : chosen.kind === 'line'
      ? 'Connection'
      : chosen.kind === 'tests'
        ? 'Tests'
        : 'Call';
}

/** The button of the column's first content: the open agent's info, and
 * on the Map what is chosen there. It is there while there is one. */
function InfoButton({ label = 'Agent info' }: { label?: string }): ReactNode {
  const [shown, show] = useAgentPanel();
  return (
    <ColumnButton
      label={label}
      pressed={shown}
      onPress={() => {
        show(!shown);
      }}
    >
      <PanelRight size={20} />
    </ColumnButton>
  );
}

/**
 * The coding assistant's button, on every screen. While the pane is
 * closed a small mark on it says how the conversation stands: working,
 * or ended with something the reader has not seen.
 */
function VibeButton(): ReactNode {
  const [open, setOpen] = useVibeOpen();
  const conversation = useVibeConversation();
  const working = vibeWorking(conversation);
  const last = conversation.turns.at(-1);
  const [seen, setSeen] = usePref<string | null>('vibe.seen', null);
  // What ended while the pane stood open was seen.
  useEffect(() => {
    if (open && last?.endedAt !== undefined && seen !== last.id) setSeen(last.id);
  }, [open, last?.id, last?.endedAt, seen, setSeen]);
  const unseen = !open && last?.endedAt !== undefined && seen !== last.id;
  const needs = useMemo(
    () =>
      last !== undefined &&
      turnNeedsReader(last.state !== 'done', readTurn(last.lines), last.text ?? ''),
    [last],
  );
  const standing = working ? 'Working' : !unseen ? undefined : needs ? 'Needs you' : 'Done';
  const label = standing === undefined ? 'Coding assistant' : `Coding assistant · ${standing}`;
  return (
    <ColumnButton
      label={label}
      pressed={open}
      onPress={() => {
        if (open) setOpen(false);
        else openVibe();
      }}
    >
      <VibeMark size={20} />
      {!open && working && (
        <span className="ring absolute top-0 right-0 text-[10px]" aria-hidden="true" />
      )}
      {!working && unseen && (
        <span
          className={cx(
            'absolute top-0.5 right-0.5 size-2 rounded-full',
            needs ? 'bg-bad' : 'bg-accent',
          )}
          aria-hidden="true"
        />
      )}
    </ColumnButton>
  );
}

/** The bar across the top. */
function TopBar({ pane }: { pane: boolean }): ReactNode {
  const [plane] = usePlane();
  const [clock] = useClock();
  const [searching, setSearching] = useState(false);
  const agentOpen = useAgentOpen();
  const agentShown = useAgentShown();
  const mapColumn = useMapColumn();
  return (
    <header
      className={cx(
        // The mark stands over the middle of the rail under it.
        'relative flex h-12 shrink-0 items-center gap-2 border-b bg-sunken pr-3 pl-[7px]',
        plane.kind === 'PRODUCTION' && 'border-b-2 border-b-ink',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <Tip label="Agents">
          <Link
            to="/agents"
            className="flex h-8 shrink-0 items-center gap-2 rounded-md px-1.5 hover:bg-hover"
            aria-label="Cernanto, to the agents"
            {...(agentOpen ? STAY : {})}
          >
            <Mark />
            {/* The plane and the namespace say where the reader is, and take the
                room first: the word beside the mark stands where a window has it. */}
            <span className="hidden text-[15px] font-semibold tracking-tight text-ink min-[1440px]:inline">
              Cernanto
            </span>
          </Link>
        </Tip>
        <span className="mx-1 hidden h-5 w-px bg-line-strong sm:block" />
        <WhereTheReaderIs />
        <NamespaceChooser />
      </div>
      <SearchField open={searching} onOpenChange={setSearching} />
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1">
        {/* Where the bar has no room for the field, this button lays it across the bar. */}
        <IconButton
          label="Go to an agent or a function"
          className="md:hidden"
          onClick={() => {
            setSearching(true);
          }}
        >
          <Search size={16} />
        </IconButton>
        {/* The buttons of the right column, side by side and alike; then
            what is the reader's own, at the bar's end. */}
        {agentShown && <InfoButton />}
        {mapColumn !== undefined && <InfoButton label={mapColumn} />}
        {/* A page with no pane to open has no button for one. */}
        {pane && <VibeButton />}
        <span className="mx-1 h-5 w-px shrink-0 bg-line-strong" aria-hidden="true" />
        {clock === 'utc' && <Tag title="Every time on the screen is in UTC">UTC</Tag>}
        <Freshness />
        <ReaderMenu />
      </div>
    </header>
  );
}

/** How large a picture of the rail is: half the rail's width, as an
 * editor's own bar of pictures has them, so little room is left empty
 * at its two sides. */
const RAIL_ICON = RAIL_WIDTH / 2;

/** One button of the rail: an icon with its word under it. */
function RailButton({
  to,
  search,
  label,
  active,
  stay = false,
  count,
  countLabel,
  children,
}: {
  to: '/agents' | '/map' | '/notebooks' | '/overview' | '/git' | '/settings';
  /** What the screen is opened on, where the button says more than the screen. */
  search?: { prefix?: string };
  label: string;
  active: boolean;
  /** The reader stands where the button leads: a press of it goes nowhere. */
  stay?: boolean;
  count?: number;
  countLabel?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <Link
      to={to}
      {...(search === undefined ? {} : { search })}
      {...(stay ? STAY : {})}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex h-[50px] w-full flex-col items-center justify-center gap-[3px] text-[8.5px] leading-none transition-colors duration-150',
        active ? 'text-ink' : 'text-ink-muted hover:text-ink',
      )}
    >
      {/* The mark of the open screen stands beside its picture: the word under it has the rail's whole width. */}
      {active && (
        <span className="absolute top-[6px] left-0 h-[26px] w-[3px] rounded-r-sm bg-accent" />
      )}
      <span className="relative">
        {children}
        {count !== undefined && count > 0 && (
          <span className="absolute -top-1.5 -right-2.5">
            <Count value={count} {...(countLabel === undefined ? {} : { label: countLabel })} />
          </span>
        )}
      </span>
      <span>{label}</span>
    </Link>
  );
}

/** The rail at the far left, the whole before its parts: the namespace
 * as one picture, then its agents, where the work is, then the whole on
 * one screen, with the count of what needs a person. */
function Rail(): ReactNode {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const agentOpen = useAgentOpen();
  const auth = useAuth();
  const ls = useLs();
  // The Git button is always there: with no repository its screen is
  // where one is connected.
  const git = useGitStatus();
  // The prefixes the Map was left with, as the browser keeps them for the namespace.
  const [mapLeft] = usePref<unknown>('map.prefix', undefined);
  const waiting = auth.data?.asks.length ?? 0;
  const failed =
    ls.data?.agents.filter((line) => line.status === 'Failed' && !isPlatform(line.agentId))
      .length ?? 0;
  return (
    <nav
      aria-label="Screens"
      style={{ width: RAIL_WIDTH }}
      className="flex shrink-0 flex-col items-center border-r bg-sunken pt-1 pb-2"
    >
      {/* The page of every namespace has no Map: no id reaches another
          namespace, so it would be several maps side by side. */}
      {!ALL_NAMESPACES && (
        <RailButton
          to="/map"
          // The Map is opened as it was left: on the prefixes it was narrowed to.
          search={asLeft(mapLeft)}
          label="Map"
          active={path.startsWith('/map')}
          stay={path.startsWith('/map')}
        >
          <Network size={RAIL_ICON} strokeWidth={1.75} />
        </RailButton>
      )}
      <RailButton to="/agents" label="Agents" active={path.startsWith('/agents')} stay={agentOpen}>
        <Users size={RAIL_ICON} strokeWidth={1.75} />
      </RailButton>
      {/* With no notebook yet, its screen is where one is loaded or begun.
          The page of every namespace has none: a notebook is of one
          namespace, and its cells act in it. */}
      {!ALL_NAMESPACES && (
        <RailButton to="/notebooks" label="Notebooks" active={path.startsWith('/notebooks')}>
          <NotebookPen size={RAIL_ICON} strokeWidth={1.75} />
        </RailButton>
      )}
      <RailButton
        to="/overview"
        label="Overview"
        active={path.startsWith('/overview')}
        count={waiting + failed}
        countLabel="Needs a person"
      >
        <LayoutGrid size={RAIL_ICON} strokeWidth={1.75} />
      </RailButton>
      <RailButton
        to="/git"
        label="Git"
        active={path.startsWith('/git')}
        count={railCount(git.data)}
        countLabel="Not committed"
      >
        <GitBranch size={RAIL_ICON} strokeWidth={1.75} />
      </RailButton>
      <span className="flex-1" />
      <RailButton to="/settings" label="Settings" active={path.startsWith('/settings')}>
        <SettingsIcon size={RAIL_ICON} strokeWidth={1.75} />
      </RailButton>
    </nav>
  );
}

/**
 * What the window shows where the plane refuses a reader that carries
 * no token. The gateway takes such a request from its own machine
 * alone, and this UI asks for no token, so it serves that machine: from
 * another one it says so, with the two ways on.
 */
function Refused(): ReactNode {
  const port = PLANE_ADDRESS.split(':').at(-1) ?? '';
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="max-w-[540px] text-[13px] text-ink-secondary">
        <h1 className="text-lg font-semibold text-ink">
          This screen serves the machine the plane runs on
        </h1>
        <p className="mt-3">
          The plane at <span className="mono text-ink">{PLANE_ADDRESS}</span> answers a request that
          carries no token from its own machine alone, and this browser reached it from another.
        </p>
        <p className="mt-2">
          On the plane's machine, open{' '}
          <span className="mono text-ink">http://127.0.0.1:{port}/</span>.
        </p>
        <p className="mt-2">
          From this machine the cli reaches the plane with an operator's token, made on the plane's
          machine by <span className="mono text-ink">cernanto token create</span>:
        </p>
        <pre className="mono mt-2 overflow-x-auto rounded-md bg-sunken px-3 py-2 text-xs text-ink">
          cernanto login {PLANE_ORIGIN} --token &lt;token&gt;
        </pre>
      </div>
    </div>
  );
}

/**
 * What stands in the screen's place where the page stands in no
 * namespace: its address names one wrongly, or names one the plane does
 * not have. Nothing of a namespace is shown or sent from here, `default`
 * least of all; the chooser in the bar leads on, and makes a namespace.
 */
function NoNamespaceHere({ none }: { none: NoNamespace }): ReactNode {
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="max-w-[540px] text-[13px] text-ink-secondary">
        <h1 className="text-lg font-semibold text-ink">
          {none.why === 'form' ? (
            <>
              <span className="mono">{none.said}</span> is no namespace's name
            </>
          ) : (
            <>
              This plane has no namespace <span className="mono">{none.said}</span>
            </>
          )}
        </h1>
        <p className="mt-3">
          {none.why === 'form'
            ? `This page's address names a namespace by a text that is none: a namespace's name is ${NAMESPACE_FORM}.`
            : `This page's address names the namespace ${none.said}, and the plane at ${PLANE_ADDRESS} lists none of that name: it was mistyped, or removed since the address was kept.`}
        </p>
        <p className="mt-2">
          Nothing of a namespace is shown or sent from this page. Choose a namespace in the bar, or
          make one there.
        </p>
      </div>
    </div>
  );
}

/** The window: the bar across the top, the rail, the screen, and at
 * its right the coding assistant's pane while the reader has it open. */
export function Shell(): ReactNode {
  const ls = useLs();
  const refused =
    ls.data === undefined && ls.error instanceof PlaneError && ls.error.status === 401;
  const namespaces = useNamespaces();
  const none = noNamespaceOf(
    HERE,
    namespaces.data?.map((one) => one.name),
  );
  const [vibe] = useVibeOpen();
  // The coding assistant works in one namespace's own folder, and keeps
  // a conversation for each: a page that stands in none (the page of
  // every namespace, a page whose address names no namespace the plane
  // has) has no pane to open, and neither has a page the plane refused.
  const pane = ACTS_IN !== undefined && !refused && none === undefined;
  // Each opening of the pane puts the cursor in its box.
  const openings = useVibeOpenings();
  // The screen its reader stands on is kept, for the next opening of a
  // page whose address names none.
  const screen = useRouterState({ select: (state) => screenToKeep(state.location.pathname) });
  useEffect(() => {
    if (screen !== undefined) setPref('screen.last', screen);
  }, [screen]);
  // One key opens the pane from anywhere, with the cursor in its box.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== '.' || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      openVibe();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return (
    <Tooltip.Provider delayDuration={350} skipDelayDuration={200}>
      {/* Everything the window shows of an agent is handed where it stands. */}
      <PlaceProvider>
        <div className="flex h-full flex-col">
          <TopBar pane={pane} />
          <div className="relative flex min-h-0 flex-1">
            <Rail />
            <main className="flex min-w-0 flex-1">
              {refused ? (
                <Refused />
              ) : none !== undefined ? (
                <NoNamespaceHere none={none} />
              ) : (
                <Outlet />
              )}
            </main>
            {vibe && pane && <VibePane focus={openings} />}
          </div>
        </div>
      </PlaceProvider>
    </Tooltip.Provider>
  );
}
