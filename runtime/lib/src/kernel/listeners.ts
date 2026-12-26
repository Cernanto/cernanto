// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The listeners a process opens, seen by the runtime: `net.Server.listen`
// is wrapped the way the transparent globals are, which covers http,
// https, http2 and tls, and the servers seen are kept. The copy's entry
// on the plane carries them: a listener is `accepting` from the moment
// its bind succeeds, with the bound address and the port, and `closed`
// once it has closed or the process has ended. What counts as an
// address: a port the code asked for, fixed and above zero, bound on a
// non-loopback address. A port the OS chose is observed and shown; a
// loopback bind is local. A fixed port is the machine's to give: one
// that is taken is waited for, since its holder is most often the
// agent's previous version on its way out, and ends the copy with the
// bind's error when it stays taken. A test form owns no port: its fixed
// bind, whatever the address, lands on the loopback at a port the OS
// chooses, shown like any ephemeral port, so the agent's own port stays
// the agent's on the machine the two share; the tester reaches the form
// by its calls. A COPY THAT ANOTHER TAKES THE PLACE OF OPENS NO PORT OF
// ITS AGENT'S: one closed for a reason the plane opens no copy again
// from (a newer version, a server that is emptied or gone, its own
// trouble), and started again to finish what its log holds and leave,
// would otherwise wait for the port the copy that serves in its place
// holds, and end with the bind's error before it finished, or take the
// port first and keep it from that copy. Its fixed bind lands on the
// loopback at a port the OS chooses, as a test form's does, so its
// code's listen completes and the agent's port stays with the copy that
// serves. A copy closed for a reason it may be opened again from has no
// other copy in its place and binds as an open copy does.

import net from 'node:net';

import { ownEntryKey, sayEntry } from './copy-entry.js';
import { copyRecordAt } from './copy-record.js';
import { processFacts } from './facts.js';
import { noteIdleChange } from './idle-signal.js';
import { mayBeOpenedAgain } from './seam.js';
import { kernelSay } from '../traces/observe.js';

/** One listener as the copy's entry reports it. */
export interface ListenerFact {
  protocol: 'tcp';
  port: number;
  address: string;
  family: string;
  state: 'accepting' | 'closed';
  fixed: boolean;
  bound: 'any' | 'loopback' | 'address';
  since: number;
}

interface Tracked {
  fact: ListenerFact;
  /** The server, for the fence's close and the announce. */
  handle: net.Server;
  /** The port and host the code asked for. */
  asked: { port: number; host: string | undefined };
}

let installed = false;
/** What ends the copy whose fixed port is taken: the bind's error,
 * written to the error stream, and the exit after the line's flush (a
 * pipe writes asynchronously on some systems, and the line is what the
 * host job keeps of the end). A proof hands its own. */
let end: (error: Error) => void = (error) => {
  kernelSay(`${error.message}; the copy ends\n`, () => {
    closeListeners();
    process.exit(1);
  });
};

/** The bind's error when a fixed port stays taken on this machine (a
 * copy of a previous life still on the port, a program of the machine's
 * own): the copy ends with it, and the start after the holder is gone
 * binds. A copy that stayed up without its listener would report ready
 * and serve nobody. */
function inUse(port: number, cause: Error): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(
    `port ${String(port)}/tcp is in use on this machine: ${cause.message}`,
  );
  error.code = 'EADDRINUSE';
  return error;
}

/** How long a copy waits on a fixed port that is taken before it ends:
 * the holder is most often this agent's previous version, which stops
 * listening once it is told that it is closed, and the code's own retry
 * of the bind lands as soon as the port frees; a holder that is a
 * stranger keeps the port past the patience, and the copy ends with the
 * bind's words as it would have at once. */
const DEFAULT_TAKEN_PORT_PATIENCE_MS = 120_000;
let patienceMs = DEFAULT_TAKEN_PORT_PATIENCE_MS;
/** The deadlines armed for taken fixed ports, one per port. */
const waiting = new Map<number, NodeJS.Timeout>();

/** The wait for a port ends: a bind landed on it, or this copy opens it
 * no more. */
function waitEnded(port: number): void {
  const timer = waiting.get(port);
  if (timer === undefined) return;
  clearTimeout(timer);
  waiting.delete(port);
}

/** Ends the copy when the bind the OS performs fails for a fixed port
 * that is taken and stays taken past the patience: the server's error
 * is read once per attempt, before the code's own listeners, which may
 * swallow it; the refused bind is not listed, and the code's own retry
 * is left to land once the holder is gone. */
function endOnTakenPort(server: net.Server, entry: Tracked): void {
  if (entry.asked.port <= 0) return;
  server.once('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EADDRINUSE') return;
    untrack(entry);
    scheduleWrite();
    const port = entry.asked.port;
    if (waiting.has(port)) return;
    // A bind that lands on the port meanwhile clears the deadline; a
    // deadline that fires found none.
    const timer = setTimeout(() => {
      waiting.delete(port);
      end(inUse(port, error));
    }, patienceMs);
    timer.unref();
    waiting.set(port, timer);
  });
}
const tracked: Tracked[] = [];
/** Whether the entry is being said again soon: the words coalesce. */
let writeQueued = false;

/** Says the listeners anew in the copy's entry on the plane, whole:
 * a reader sees all of them or the ones before. Coalesced to one word
 * per turn. */
function scheduleWrite(): void {
  if (writeQueued) return;
  writeQueued = true;
  queueMicrotask(() => {
    writeQueued = false;
    writeNow();
  });
}

function writeNow(): void {
  sayEntry({ listens: tracked.map((entry) => ({ ...entry.fact })) });
}

/** Whether an address is the loopback's. */
function isLoopback(address: string | undefined): boolean {
  if (address === undefined || address === '') return false;
  return (
    address === 'localhost' ||
    address.startsWith('127.') ||
    address === '::1' ||
    address === '0:0:0:0:0:0:0:1' ||
    address === '::ffff:127.0.0.1'
  );
}

/** How an address is bound: every interface, the loopback, or one
 * interface's own address. */
function boundOf(address: string | undefined): ListenerFact['bound'] {
  if (address === undefined || address === '' || address === '0.0.0.0' || address === '::')
    return 'any';
  return isLoopback(address) ? 'loopback' : 'address';
}

/** The port and host a listen asked for, read off its arguments;
 * nothing for a path, a handle or a descriptor. */
function requestedOf(args: unknown[]): { port: number; host: string | undefined } | undefined {
  const first = args[0];
  if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    const host = typeof args[1] === 'string' ? args[1] : undefined;
    return { port: Number(first), host };
  }
  if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
    const options = first as { port?: unknown; host?: unknown; path?: unknown };
    if (options.path !== undefined) return undefined;
    const port = options.port;
    if (port === undefined || port === null) return { port: 0, host: undefined };
    const number = typeof port === 'string' ? Number(port) : port;
    if (typeof number !== 'number' || !Number.isFinite(number)) return undefined;
    const host = typeof options.host === 'string' ? options.host : undefined;
    return { port: number, host };
  }
  if (first === undefined || typeof first === 'function') return { port: 0, host: undefined };
  return undefined;
}

/** A test form's fixed bind lands on the loopback at a port the OS
 * chooses: the form stands in for its agent and owns no port. The
 * agent's own copy may hold the port on the same machine, and a bind
 * of it beside that copy would fail, or take the machine's loopback
 * connections to the agent (a loopback bind sits beside a bind on every
 * interface and wins them); any other fixed port is as much another
 * agent's. The tester reaches the form by its calls, and the verify
 * leaves the port alone. */
function localized(
  args: unknown[],
  asked: { port: number; host: string | undefined },
  family: 4 | 6,
): { args: unknown[]; asked: { port: number; host: string | undefined } } {
  if (processFacts().callsAs === undefined || asked.port <= 0) return { args, asked };
  return onLoopback(args, family);
}

/** A listen's arguments turned to the loopback at a port the OS
 * chooses, whatever port and address the code asked for. */
function onLoopback(
  args: unknown[],
  family: 4 | 6,
): { args: unknown[]; asked: { port: number; host: string | undefined } } {
  const local = { port: 0, host: family === 6 ? '::1' : '127.0.0.1' };
  const first = args[0];
  if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
    const options = first as Record<string, unknown>;
    return { args: [{ ...options, port: 0, host: local.host }, ...args.slice(1)], asked: local };
  }
  // The positional form: the port, then whatever was given but a host.
  const rest = args.slice(1).filter((value) => typeof value !== 'string');
  return { args: [0, local.host, ...rest], asked: local };
}

/** What comes before a fixed bind. A copy that another takes the place
 * of binds on the loopback at a port the OS chooses (`goClosed`),
 * whatever address its code asked for; every other bind goes on as the
 * code asked it. The copy's own record says which it is, read here
 * since a listen at the code's load comes before the copy was told
 * anything. A process the plane placed nowhere has no record, and a
 * record that cannot be read decides nothing: the bind goes on, and a
 * copy that is closed is told so by its gate. */
function fixedBind(entry: Tracked, go: () => void, goClosed: () => void): void {
  const { port } = entry.asked;
  if (port <= 0 || ownEntryKey() === undefined) {
    go();
    return;
  }
  void placeTaken().then(
    (taken) => {
      if (!taken) {
        go();
        return;
      }
      kernelSay(
        `another copy takes this copy's place: it does not open its agent's port ${String(port)}, and its listen lands on the loopback\n`,
      );
      goClosed();
    },
    () => {
      go();
    },
  );
}

/** Whether this copy's own record says it is closed for a reason the
 * plane opens no copy again from: another copy takes its place. */
async function placeTaken(): Promise<boolean> {
  const key = ownEntryKey();
  if (key === undefined) return false;
  const closed = (await copyRecordAt(key))?.closed;
  return closed !== undefined && !mayBeOpenedAgain(closed);
}

/** Points a tracked listener at the loopback bind it lands on in the
 * place of its agent's port: shown like any port the OS chose. */
function unfixed(entry: Tracked, asked: { port: number; host: string | undefined }): void {
  entry.asked = asked;
  entry.fact.port = asked.port;
  entry.fact.address = asked.host ?? '';
  entry.fact.fixed = false;
  entry.fact.bound = boundOf(asked.host);
}

function track(handle: net.Server, asked: { port: number; host: string | undefined }): Tracked {
  const entry: Tracked = {
    handle,
    asked,
    fact: {
      protocol: 'tcp',
      port: asked.port,
      address: asked.host ?? '',
      family: '',
      state: 'closed',
      fixed: asked.port > 0,
      bound: boundOf(asked.host),
      since: Date.now(),
    },
  };
  tracked.push(entry);
  return entry;
}

function untrack(entry: Tracked): void {
  const at = tracked.indexOf(entry);
  if (at !== -1) tracked.splice(at, 1);
}

/** What the bind landed on: the address, the family and the port. */
function landed(entry: Tracked, address: net.AddressInfo | string | null): void {
  waitEnded(entry.fact.port);
  if (typeof address === 'object' && address !== null) {
    entry.fact.address = address.address;
    entry.fact.family = address.family;
    entry.fact.port = address.port;
    entry.fact.bound = boundOf(address.address);
  }
  entry.fact.state = 'accepting';
  entry.fact.since = Date.now();
  scheduleWrite();
}

/** Whether a server ends its open connections on its own (an http
 * server does; a plain net server has no such method). */
function closesConnections(
  server: net.Server,
): server is net.Server & { closeAllConnections(): void } {
  return (
    typeof (server as Partial<Record<'closeAllConnections', unknown>>).closeAllConnections ===
    'function'
  );
}

/** The real methods, read to be wrapped and called with their own
 * receiver, never as methods of this module. */
type Method<T> = (this: T, ...args: unknown[]) => T;
// eslint-disable-next-line @typescript-eslint/unbound-method
const realListen = net.Server.prototype.listen as unknown as Method<net.Server>;
// eslint-disable-next-line @typescript-eslint/unbound-method
const realServerClose = net.Server.prototype.close as unknown as Method<net.Server>;

/** The servers the kernel opens for itself (the copy's call server): no
 * listener of the agent's, never listed, and a port of the plane's
 * range taken by another copy is the next port's turn, not the copy's
 * end. */
const kernelOwned = new WeakSet<net.Server>();

/** Marks a server as the kernel's own: its binds pass the observer by. */
export function ownedByKernel(server: net.Server): void {
  kernelOwned.add(server);
}

/** How long a connection an agent's listener accepted may stay silent
 * before the system probes it. */
export const LISTENER_KEEP_ALIVE_MS = 60_000;

/** The servers whose connections are kept alive, each once. */
const keepingAlive = new WeakSet<net.Server>();

/** Keeps every connection a listener accepts alive by TCP. A call that
 * waits answers nothing for as long as it waits, and what stands
 * between a client and the listener (a load balancer, a network's own
 * tables) ends a flow that stays silent past its idle time; a probe a
 * minute keeps the flow, so the answer finds its way back. */
function keptAlive(server: net.Server): void {
  if (keepingAlive.has(server)) return;
  keepingAlive.add(server);
  server.on('connection', (socket: net.Socket) => {
    socket.setKeepAlive(true, LISTENER_KEEP_ALIVE_MS);
  });
}

/** The connections open now on the agent's fixed ports. */
let fixedConnections = 0;

/** The servers whose connections are counted, each once. */
const counted = new WeakSet<net.Server>();

/** How many connections the world holds open on this process's fixed
 * ports: what a listener that stopped listening still has to see
 * through. A connection on a port the OS chose is the agent's own
 * business and is in no count. */
export function fixedPortConnections(): number {
  return fixedConnections;
}

/** Counts every connection a fixed-port listener accepts until it
 * closes. */
function countedOnFixedPort(server: net.Server): void {
  if (counted.has(server)) return;
  counted.add(server);
  server.on('connection', (socket: net.Socket) => {
    fixedConnections += 1;
    noteIdleChange();
    socket.once('close', () => {
      fixedConnections -= 1;
      noteIdleChange();
    });
  });
  if (!tellsConnectionsAtRest(server)) return;
  // Each answer's end is heard from the first request on, so a request
  // in flight when the listener stops listening is followed to its end
  // like one that comes after.
  server.on('request', (_asked: unknown, answer: { once?: unknown }) => {
    if (typeof answer.once !== 'function') return;
    (answer as { once(event: 'close', heard: () => void): void }).once('close', () => {
      if (restingAfterStop.has(server)) server.closeIdleConnections();
    });
  });
}

/** A server that tells the connections that carry nothing from the
 * ones at work, and ends the first on request: an http server does. */
type TellsConnectionsAtRest = net.Server & { closeIdleConnections(): void };

function tellsConnectionsAtRest(server: net.Server): server is TellsConnectionsAtRest {
  return (
    typeof (server as Partial<Record<'closeIdleConnections', unknown>>).closeIdleConnections ===
    'function'
  );
}

/** The listeners that stopped listening while the process runs on: a
 * connection of one of them is ended when it comes to rest. */
const restingAfterStop = new WeakSet<net.Server>();

function patchedListen(this: net.Server, ...givenArgs: unknown[]): net.Server {
  if (kernelOwned.has(this)) return realListen.apply(this, givenArgs);
  const requested = requestedOf(givenArgs);
  if (requested === undefined) return realListen.apply(this, givenArgs);
  const family = net.isIPv6(requested.host ?? '') ? 6 : 4;
  const { args, asked } = localized(givenArgs, requested, family);
  const entry = track(this, asked);
  if (entry.fact.fixed) countedOnFixedPort(this);
  this.once('listening', () => {
    landed(entry, this.address());
  });
  this.once('close', () => {
    entry.fact.state = 'closed';
    untrack(entry);
    scheduleWrite();
  });
  keptAlive(this);
  fixedBind(
    entry,
    () => {
      endOnTakenPort(this, entry);
      try {
        realListen.apply(this, args);
      } catch (error) {
        untrack(entry);
        scheduleWrite();
        throw error;
      }
    },
    () => {
      // A wait an earlier try of this copy armed for the agent's port
      // ends here: the copy opens that port no more.
      waitEnded(asked.port);
      const local = onLoopback(args, family);
      unfixed(entry, local.asked);
      try {
        realListen.apply(this, local.args);
      } catch (error) {
        untrack(entry);
        scheduleWrite();
        process.nextTick(() => {
          this.emit('error', error);
        });
      }
    },
  );
  return this;
}

/** What the observer is told: `cernanto-agent` installs it before the
 * agent's code loads, since a server opened at the agent's load is a
 * listener too. */
interface ListenerObserverOptions {
  /** What ends the copy on a port that is taken; the process's own
   * exit by default. */
  end?: ((error: Error) => void) | undefined;
  /** How long a taken fixed port is waited for before the copy ends;
   * two minutes by default. */
  takenPortPatienceMs?: number | undefined;
}

/** Installs the wrapper once; a process the plane placed nowhere keeps
 * its listeners in memory alone. */
export function installListenerObserver(options: ListenerObserverOptions = {}): void {
  end = options.end ?? end;
  patienceMs = options.takenPortPatienceMs ?? patienceMs;
  if (installed) return;
  installed = true;
  Object.assign(net.Server.prototype, { listen: patchedListen });
  process.once('exit', () => {
    for (const entry of tracked) entry.fact.state = 'closed';
    writeNow();
  });
}

/** The listeners seen so far, as the entry reports them. */
export function listenersSeen(): ListenerFact[] {
  return tracked.map((entry) => ({ ...entry.fact }));
}

/** Closes every listener the process holds: no new connection lands,
 * the open ones are ended. The fence's road, and the end of a process
 * that must stop serving at once. */
export function closeListeners(): void {
  for (const entry of [...tracked]) {
    entry.fact.state = 'closed';
    const server = entry.handle;
    try {
      realServerClose.call(server);
      if (closesConnections(server)) server.closeAllConnections();
    } catch {
      // Already closed.
    }
    untrack(entry);
  }
  writeNow();
}

/** Stops listening on every fixed port the process holds, and cuts
 * nothing that is in flight: a copy that is closed takes no new
 * connection from the world, the port is free for the copy that serves
 * in its place, and a request that is being answered is answered to
 * its end. A CONNECTION THAT CARRIES NOTHING IS ENDED, now and each
 * time one comes to rest: a client that keeps its connection open
 * would go on sending its requests to this copy, which would then
 * never come to hold nothing, and its next request opens a connection
 * to the copy that serves. A listener that does not tell its
 * connections at rest (a plain socket server) keeps them until they
 * close by themselves. */
export function stopListeningOnFixedPorts(): void {
  let stopped = false;
  for (const entry of [...tracked]) {
    if (!entry.fact.fixed) continue;
    entry.fact.state = 'closed';
    const server = entry.handle;
    try {
      realServerClose.call(server);
      if (tellsConnectionsAtRest(server)) {
        restingAfterStop.add(server);
        server.closeIdleConnections();
      }
    } catch {
      // Already closed.
    }
    untrack(entry);
    stopped = true;
  }
  if (stopped) writeNow();
}

/** Says the listeners anew after a restore elsewhere: the record says
 * them where the process now runs, since a restored process runs no
 * `listen` again. */
export function announceListeners(): Promise<void> {
  const moment = Date.now();
  for (const entry of tracked) entry.fact.since = moment;
  writeNow();
  return Promise.resolve();
}
