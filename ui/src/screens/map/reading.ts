// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { boundByThePlane } from '@cernanto/package-format/browser';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { plane, unwrap, wordsOf } from '../../api/plane.js';
import { callsQuery, keys, readPackageFile, useAgents, useHistory } from '../../api/queries.js';
import { followNamespace } from '../../api/streams.js';
import type { StreamHandle } from '../../api/streams.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type { CallSummary, VersionSummary } from '../../gateway/types.gen.js';
import { holdsACall, readCalls } from '../../model/map/calls.js';
import type { CallsRead, Deployed, Running } from '../../model/map/calls.js';
import {
  liveOf,
  hear,
  holdRunning,
  nothingHeard,
  runningOf,
  toldWhole,
} from '../../model/map/live.js';
import type { Heard, Live } from '../../model/map/live.js';
import type { CallTree } from '../../model/map/route.js';
import { SOURCE } from '../../model/package.js';
import type { PlaneAgent, PlaneAgents } from '../../model/plane-agents.js';
import { Again } from '../../state/again.js';
import { settingsQuery } from '../agent/settings/config.js';

// WHAT THE MAP READS OF THE PLANE, beside the listing and the entries
// every screen holds. Nothing here asks on a clock: each answer is as
// fresh as the page's reading, and is asked again when the page is.

/** How many of the namespace's newest calls a reading asks for. */
const NAMESPACE_CALLS = 300;
/** How many of the newest calls of an agent that holds a call now. */
const AGENT_CALLS = 100;

/** The agents the Map draws: the page's own, a compile's pairs left out. */
export function ownAgents(planeAgents: PlaneAgents): PlaneAgent[] {
  return planeAgents.agents.filter((agent) => !agent.platform && !agent.pair);
}

/**
 * The package each agent runs: its active version's, or the one its
 * entry carries for an agent that runs inside others.
 */
export function packagesOf(
  agents: readonly PlaneAgent[],
  versions: readonly VersionSummary[],
): Map<string, string> {
  const active = new Map<string, VersionSummary>();
  for (const version of versions) {
    const held = active.get(version.agentId);
    const better =
      held === undefined ||
      (version.status === 'active' && held.status !== 'active') ||
      (version.status === held.status && version.version > held.version);
    if (better) active.set(version.agentId, version);
  }
  const packages = new Map<string, string>();
  for (const agent of agents) {
    const digest = active.get(agent.id)?.digest ?? agent.entry?.digest;
    if (digest !== undefined) packages.set(agent.id, digest);
  }
  return packages;
}

/**
 * The source each agent runs, by the agent's id. A source never changes
 * under its package, so each is read once and kept. The Map is drawn
 * from the listing and the entries before any of them is read: what
 * only a source says, the things an agent uses that are no agents, its
 * Tests section and the document it serves, comes as each is read. A
 * module started by itself has no source of its own.
 *
 * @param fetched - Whether the sources are asked for; where they are not, the ones already read are told.
 */
export function useSources(
  agents: readonly PlaneAgent[],
  packages: ReadonlyMap<string, string>,
  fetched = true,
): { sources: Map<string, string>; read: boolean } {
  const asked = useMemo(
    () =>
      agents
        .filter((agent) => agent.standaloneOf === undefined)
        .flatMap((agent) => {
          const digest = packages.get(agent.id);
          return digest === undefined ? [] : [{ id: agent.id, digest }];
        }),
    [agents, packages],
  );
  const results = useQueries({
    queries: asked.map((one) => ({
      queryKey: keys.packageFile(one.digest, SOURCE),
      queryFn: () => readPackageFile(one.digest, SOURCE),
      staleTime: Infinity,
      retry: false,
      // A part that only asks reads what another part already read.
      enabled: fetched,
    })),
  });
  // The results' own identity changes at every render: what was read is told by its count.
  const stamp = results.map((result) => (result.data === undefined ? 0 : 1)).join('');
  const read = results.every((result) => !result.isPending);
  const atHand = useMemo(() => {
    const sources = new Map<string, string>();
    asked.forEach((one, index) => {
      const text = results[index]?.data;
      if (text !== undefined) sources.set(one.id, text);
    });
    return sources;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, stamp]);
  // THE SOURCES ARE TOLD TOGETHER, once every one was read or could not
  // be: a picture that took each as it came was laid out anew for each,
  // seventy-eight times for a namespace of as many agents. While some
  // are read again, after a deploy, what was told before stands.
  const [told, setTold] = useState<Map<string, string> | undefined>(undefined);
  if (fetched && read && asked.length > 0 && told !== atHand) setTold(atHand);
  return useMemo(() => {
    // A part that only asks is told what is at hand, as it stands.
    if (!fetched || read) return { sources: atHand, read };
    return { sources: told ?? NO_SOURCES, read: told !== undefined };
  }, [fetched, read, atHand, told]);
}

const NO_SOURCES = new Map<string, string>();

/** What one reading's calls say of the Map, and when they were read. */
export interface Sample {
  read: CallsRead | undefined;
  /** The moment the calls were read. */
  at: string | undefined;
  /** How many calls the reading brought, each once. */
  size: number;
  /** The calls the reading tells as running now, of its lists that were
   * read after the stream opened; nothing where none of them was. */
  runs: readonly CallSummary[] | undefined;
  /** The agents whose calls the reading told whole, after the stream
   * opened: each one that held a call at the listing and of whose calls
   * a list holds every one. */
  whole: ReadonlySet<string>;
  /** Each agent of the Map as the plane runs it: what a call is read against. */
  deployed: ReadonlyMap<string, Deployed>;
  /** The versions that run and what ran before. */
  running: Running;
}

/**
 * THE CALLS OF A READING ARE ONE SAMPLE: the namespace's newest calls,
 * and the newest calls of each agent that holds a call now, since a
 * namespace's newest may all be of a few busy agents. Every call they
 * brought is kept once, and every list, count and caption of the Map
 * is taken over that one sample.
 *
 * @param agents - The agents the Map draws.
 * @param packages - The package each of them runs.
 * @param asked - Whether calls are read at all: not before the stream of the namespace's calls answered, where one is asked.
 * @param openedAt - The moment the stream of the namespace's calls opened, on the page's own clock; nothing where none is open.
 */
export function useSample(
  agents: readonly PlaneAgent[],
  packages: ReadonlyMap<string, string>,
  asked: boolean,
  openedAt: number | undefined,
): Sample {
  const shipped = useAgents();
  const history = useHistory(undefined, asked);
  const namespace = useQuery({ ...callsQuery(undefined, NAMESPACE_CALLS), enabled: asked });
  const busy = useMemo(
    () =>
      holdsACall(
        agents.map((agent) => ({ id: agent.id, incomingActive: agent.ls.incomingActive })),
      ),
    [agents],
  );
  const theirs = useQueries({
    queries: busy.map((id) => ({ ...callsQuery(id, AGENT_CALLS), enabled: asked })),
  });
  const stamp = theirs.map((result) => String(result.dataUpdatedAt)).join('|');
  // THE CALLS ARE READ AFTER THE STREAM OPENED, each time it opens: a
  // reading older than the stream may hold a call as running whose end
  // the stream never told. The first reading waits for the stream; one
  // that stands when a stream opens is made again, EACH LIST OF IT BY
  // ITS OWN MOMENT: one that was read since stands, and one that was
  // not is read again, whatever the others are.
  const again = useRef({ namespace, theirs });
  useEffect(() => {
    again.current = { namespace, theirs };
  });
  useEffect(() => {
    if (openedAt === undefined) return;
    const now = again.current;
    for (const one of [now.namespace, ...now.theirs]) {
      if (one.data !== undefined && one.dataUpdatedAt <= openedAt) void one.refetch();
    }
  }, [openedAt]);
  const deployed = useMemo(() => {
    const map = new Map<string, Deployed>();
    for (const agent of agents) {
      map.set(agent.id, {
        uses: agent.entry?.uses ?? [],
        implements: (agent.entry?.implements ?? []).map((one) => one.id),
        digest: packages.get(agent.id),
      });
    }
    return map;
  }, [agents, packages]);
  const running = useMemo(
    (): Running => ({ versions: shipped.data?.versions ?? [], history: history.data }),
    [shipped.data, history.data],
  );
  return useMemo(() => {
    if (!asked || namespace.data === undefined) {
      return {
        read: undefined,
        at: undefined,
        size: 0,
        runs: undefined,
        whole: NOBODY,
        deployed,
        running,
      };
    }
    const parts = [{ calls: namespace.data, at: namespace.dataUpdatedAt }];
    for (const result of theirs) {
      if (result.data !== undefined) parts.push({ calls: result.data, at: result.dataUpdatedAt });
    }
    const read = readCalls(
      parts.map((part) => part.calls),
      deployed,
      running,
    );
    // Whose calls this reading told whole: a list as long as its limit tells none so.
    const whole = toldWhole({
      busy,
      own: (id) => {
        const one = theirs[busy.indexOf(id)];
        return one?.data === undefined
          ? undefined
          : { length: one.data.length, asked: AGENT_CALLS, at: one.dataUpdatedAt };
      },
      namespace: {
        length: namespace.data.length,
        asked: NAMESPACE_CALLS,
        at: namespace.dataUpdatedAt,
      },
      openedAt,
    });
    return {
      read,
      at: new Date(namespace.dataUpdatedAt).toISOString(),
      size: read.sample.length,
      // What runs now is told by the lists read since the stream opened, and by no older one.
      runs: runningOf(parts, openedAt),
      whole,
      deployed,
      running,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, namespace.data, namespace.dataUpdatedAt, stamp, busy, openedAt, deployed, running]);
}

const NOBODY: ReadonlySet<string> = new Set();

/**
 * THE DEFAULT OF EACH INTERFACE: the implementor its setting names, and
 * nothing else. With no setting no agent is the default, however many
 * implement the interface. The interfaces of the plane's own store are
 * bound by the plane, and have no default to read.
 *
 * @param interfaces - The ids of the interfaces the Map draws.
 * @returns Each interface's default by its id, where its setting names one, and whether every setting was read.
 */
export function useDefaults(interfaces: readonly string[]): {
  defaults: Map<string, string | undefined>;
  read: boolean;
} {
  const asked = useMemo(() => interfaces.filter((id) => !boundByThePlane(id)), [interfaces]);
  const results = useQueries({ queries: asked.map((id) => settingsQuery(id)) });
  const stamp = results
    .map((result) => {
      const standing = result.data?.['default'];
      return typeof standing === 'string' ? standing : '';
    })
    .join('|');
  const read = results.every((result) => !result.isPending);
  return useMemo(() => {
    const defaults = new Map<string, string | undefined>();
    asked.forEach((id, index) => {
      const standing = results[index]?.data?.['default'];
      defaults.set(id, typeof standing === 'string' && standing !== '' ? standing : undefined);
    });
    return { defaults, read };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, stamp, read]);
}

/** How many calls of a route are read: a call may cause many. */
const ROUTE_MOST = 80;

/** A call with the calls it caused, as far as they were read. */
export interface RouteRead {
  tree: CallTree | undefined;
  /** Whether the route was cut short: it holds more calls than are read. */
  cut: boolean;
  loading: boolean;
  error: unknown;
  /** Reads the route again: once the call's stream closed, the plane has kept how each call of it ended. */
  again: () => void;
}

/**
 * A CALL'S ROUTE IS FOLLOWED CALL BY CALL: the plane answers one call
 * with the calls it caused, and each of those is asked in its turn,
 * down to the last, as far as a route is read.
 */
export function useCallTree(callId: string | undefined): RouteRead {
  const read = useQuery({
    queryKey: ['call-route', callId ?? ''],
    enabled: callId !== undefined,
    staleTime: 10_000,
    retry: false,
    queryFn: async (): Promise<{ tree: CallTree; cut: boolean }> => {
      const one = async (id: string): Promise<{ call: CallSummary; children: CallSummary[] }> =>
        unwrap(await gateway.call({ client: plane, path: { callId: id } }), 'this call');
      const root = await one(callId ?? '');
      const tree: CallTree = { call: root.call, children: [] };
      let level: { at: CallTree; children: CallSummary[] }[] = [
        { at: tree, children: root.children },
      ];
      let count = 1;
      let cut = false;
      while (level.length > 0) {
        const next: { at: CallTree; children: CallSummary[] }[] = [];
        for (const { at, children } of level) {
          for (const child of children) {
            if (count >= ROUTE_MOST) {
              cut = true;
              break;
            }
            count += 1;
            const node: CallTree = { call: child, children: [] };
            at.children.push(node);
            // A call whose own record cannot be read still stands in
            // the route, as its caller's record tells it.
            const caused = await one(child.callId).catch(() => undefined);
            if (caused !== undefined) {
              node.call = caused.call;
              next.push({ at: node, children: caused.children });
            }
          }
        }
        level = next;
      }
      return { tree, cut };
    },
  });
  const { refetch } = read;
  const again = useCallback(() => {
    void refetch();
  }, [refetch]);
  return {
    tree: read.data?.tree,
    cut: read.data?.cut ?? false,
    loading: read.isPending && callId !== undefined,
    error: read.error,
    again,
  };
}

/** How long the events of a burst are gathered before the Map is told. */
const GATHER_MS = 80;

/** What the Map's following tells. */
export interface Following {
  /** Whether the stream is open now. */
  open: boolean;
  /** Whether the stream answered at all: it opened, or it could not be opened. */
  settled: boolean;
  /** The moment the stream opened, on the page's own clock; nothing while it is not open. */
  openedAt: number | undefined;
  /** While a stream that ended by itself is taken up again: what ended
   * it, in words, empty where it ended with none. Nothing while the
   * stream is open and before it first answered. */
  broken: string | undefined;
  /** What the stream told runs now; it is changed in place, and `stamp` moves with it. */
  heard: Heard;
  /** A count that moves whenever what runs now changed. */
  stamp: number;
  /** Says that what runs now changed in place. */
  tell: () => void;
}

const NOTHING_FOLLOWED: Following = {
  open: false,
  settled: false,
  openedAt: undefined,
  broken: undefined,
  heard: nothingHeard(),
  stamp: 0,
  tell: () => undefined,
};

/**
 * THE NAMESPACE IS LIVE, AND IT IS TOLD BY EVENTS ALONE. The copies
 * that run the namespace's agents are followed over one stream, for as
 * long as the Map paints its activity: so the Map's lines start and
 * stop with the calls. Nothing is read of the plane for an event and
 * nothing is asked on a clock: a change is an event, and a copy that
 * starts later is followed from the moment it serves. THE STREAM IS
 * OPENED BEFORE THE CALLS ARE READ, and it says when it opened, so the
 * reading that follows holds nothing the stream could have missed. A
 * STREAM THAT ENDED BY ITSELF IS TAKEN UP AGAIN BY THE PAGE'S ONE RULE
 * (`Again`), and at once at a reading made while it waits to be asked
 * for; while it is down the Map is told so, with what ended it. WHAT A STREAM TOLD IS OF THAT
 * STREAM ALONE: the calls that began or ended while none was open were
 * told by nobody, so a stream that is taken up again starts with
 * nothing heard, and the reading made after it opened says what runs.
 *
 * @param active - Whether the namespace is followed: while its activity is painted.
 * @param at - The moment of the page's reading of the calls.
 * @returns Whether the stream is open and since when, what it told runs now, and what ended it while it is down.
 */
export function useFollowing(active: boolean, at: string | undefined): Following {
  const [told, setTold] = useState<Following>(NOTHING_FOLLOWED);
  const retry = useRef<Again | undefined>(undefined);
  useEffect(() => {
    retry.current?.sooner();
  }, [at]);
  useEffect(() => {
    if (!active) {
      setTold(NOTHING_FOLLOWED);
      return undefined;
    }
    let timer: number | undefined;
    let stopped = false;
    let handle: StreamHandle | undefined;
    const now = {
      open: false,
      settled: false,
      openedAt: undefined as number | undefined,
      broken: undefined as string | undefined,
      stamp: 0,
    };
    let heard = nothingHeard();
    const show = (): void => {
      if (!stopped) setTold({ ...now, heard, tell });
    };
    // The events of a burst are told together.
    const tell = (): void => {
      if (stopped || timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        now.stamp += 1;
        show();
      }, GATHER_MS);
    };
    const open = (): void => {
      if (stopped) return;
      handle?.stop();
      const mine = nothingHeard();
      heard = mine;
      now.open = false;
      now.openedAt = undefined;
      show();
      handle = followNamespace(
        {
          onOpen: () => {
            again.opened();
            now.open = true;
            now.settled = true;
            now.openedAt = Date.now();
            now.broken = undefined;
            show();
          },
          onEnd: (error) => {
            // A stream that closed tells nothing more: nothing moves by it.
            now.open = false;
            now.settled = true;
            now.openedAt = undefined;
            now.broken = error === undefined ? '' : wordsOf(error);
            show();
            again.ended();
          },
        },
        (record) => {
          if (hear(mine, record)) tell();
        },
      );
    };
    const again = new Again(open);
    retry.current = again;
    again.start();
    open();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      again.stop();
      handle?.stop();
      retry.current = undefined;
    };
  }, [active]);
  return told;
}

/**
 * WHAT A READING SAYS RUNS NOW IS TAKEN FROM WHAT WAS READ AFTER THE
 * STREAM OPENED, and from nothing older: each call it tells as running
 * runs until an event tells its end, and a call that only an earlier
 * reading told is let go. A reading arrives in parts, the namespace's
 * calls and then each busy agent's own, and each part is taken as it
 * comes, by its own moment.
 *
 * @param following - The stream of the namespace's calls.
 * @param runs - The calls the reading tells as running, of its lists read after the stream opened.
 * @param whole - The agents whose own calls the reading told.
 */
export function useRunning(
  following: Following,
  runs: readonly CallSummary[] | undefined,
  whole: ReadonlySet<string>,
): void {
  const { open, openedAt, heard, tell } = following;
  useEffect(() => {
    if (!open || openedAt === undefined || runs === undefined) return;
    if (holdRunning(heard, runs, whole)) tell();
  }, [open, openedAt, heard, tell, runs, whole]);
}

/** The full Map and all the maps in a notebook each follow their namespace once.
 * Keep the call history and stream in sync even when the visible focus changes. */
export function useMapActivity(
  planeAgents: PlaneAgents,
  packages: ReadonlyMap<string, string>,
  activity: boolean,
  enabled = true,
): {
  following: Following;
  sample: Sample;
  live: Live | undefined;
} {
  const own = useMemo(() => ownAgents(planeAgents), [planeAgents]);
  // THE STREAM OF THE NAMESPACE'S CALLS IS OPENED FIRST, and the calls
  // are read once it answered: what the reading says runs now is then
  // no older than the stream. The whole namespace is followed while
  // its activity is painted; with no stream asked, the calls are read
  // at once. The stream is one namespace's, the one the calls are read
  // in: the Map is drawn on a page of one namespace alone.
  const [streamAt, setStreamAt] = useState<string | undefined>(undefined);
  const following = useFollowing(enabled && activity, streamAt);
  const [ready, setReady] = useState(false);
  if (!ready && enabled && (!activity || following.settled)) setReady(true);
  if (ready && !enabled) setReady(false);
  const sample = useSample(own, packages, enabled && ready, following.openedAt);
  if (sample.at !== streamAt) setStreamAt(sample.at);
  useRunning(following, sample.runs, sample.whole);
  // The agent that made a call, where the reading knows the call: an
  // event of a call that began before its stream's first event names none.
  const callers = useMemo(() => {
    const by = new Map<string, string>();
    for (const call of sample.read?.sample ?? []) {
      if (call.callerAgentId !== undefined) by.set(call.callId, call.callerAgentId);
    }
    return by;
  }, [sample.read]);
  const live = useMemo(
    () =>
      activity && following.open
        ? liveOf(following.heard, sample.deployed, (callId) => callers.get(callId))
        : undefined,
    // What the streams told is changed in place: its stamp says when.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activity, following.open, following.heard, following.stamp, sample.deployed, callers],
  );

  return { following, sample, live };
}
