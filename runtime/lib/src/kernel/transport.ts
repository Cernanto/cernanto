// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Calls travel directly over HTTP. A request names its copy and deployment
// life. Each attempt resolves the current address, then checks that the
// exact request is still owed. An accepted call and its reply have separate
// acknowledgements. The journal retains durable deliveries after the caller
// returns. A live caller owns its wait in memory. Resends progress separately
// per destination. Missing destinations can request a controller pass.

import { backoffMs } from './units.js';
import { freshUUID } from './entropy.js';
import { debuglog } from 'node:util';

import { sleepMs, untilAborted } from './lifetime.js';
import { CernantoError, markRoadAnswer, retriesAttempt } from '../language/errors.js';
import { CONTROL_WAIT_MS, formTarget, processFacts } from './facts.js';
import { agentOfWholeId } from '../language/naming.js';
import {
  ownInbox,
  stableInbox,
  planeStore,
  storeClosed,
  storeSuspended,
  storeTrouble,
} from './connection.js';
import { wallElapsedMs, wallNowMs } from './clock.js';
import { callServerAddress, openCallServer, holdCallServer } from './call-server.js';
import type { CallAddress } from './copy-entry.js';
import type { CallIntake, CallMessage, HandedMessage, PostAnswer } from './call-server.js';
import { encodeJson, wireValue } from './json.js';
import type { CallEnvelope } from './envelope.js';
import {
  DEAD_LOG_RETENTION_MS,
  RESEND_EVERY_MS,
  failureIn,
  logNameOf,
  callToken,
  forgetUnposted,
  unposted,
  callAt,
  saysAgain,
} from './log.js';
import type {
  AcceptanceCopy,
  Destination,
  Outcome,
  PreparedCall,
  RecordedError,
  RequestSent,
  ResponseAck,
  ResponseSent,
} from './log.js';
import { errorFromRecord } from './journal.js';
import type { Journal } from './journal.js';
import { portsOfAgents } from './agents-record.js';
import { COPIES_PREFIX, copyKey, lifeKey, lifeOfRecord } from './store.js';
import {
  hostFoundGone,
  lifeOfCopy,
  readCopyRecord,
  saysClosed,
  saysLeave,
  saysServing,
  currentEntry,
} from './copy-record.js';
import type { CopyRead } from './copy-record.js';
import { CONTROLLER_AGENT, HOST_AGENT, ORDERS_PREFIX, SEAM } from './seam.js';
import type { OrderRecord, SeamFunction } from './seam.js';
import type { Records } from './store.js';
import { crashAt, faultAt } from './faults.js';
import { kernelSay } from '../traces/observe.js';

/** The identity a call carries, read by the called agent for attribution. */
export interface CallIdentity {
  agentId: string;
  callId: string;
  hostAgentId?: string | undefined;
  hostCallId?: string | undefined;
  /** The agent a verification form stands for, when the caller is one
   * (the process facts' `target`). */
  target?: string | undefined;
  /** The story the call is a child of in the traces. */
  story?: string | undefined;
  /** The agent a model request made under the call is charged to. */
  charge?: { agentId: string; life: string } | undefined;
  /** The paths of the arguments that are credentials, which the
   * called agent's records name without their values. */
  credentials?: string[] | undefined;
  /** The interface the call is bound through, which the called agent checks
   * it implements. */
  bound?: { interface: string; sha: string } | undefined;
}

// A live answer carries the same call ID as the receiving journal.
export type WireReply = ({ result: unknown } | { error: RecordedError }) & {
  version?: string;
  callId?: string;
};

const debug = debuglog('cernanto-transport');

/** The id a call from this process names as its caller: the process's
 * own served id reads as the agent it calls out as (a test form calls
 * as the agent it is the form of); any other id, a linked module's,
 * stays its own. */
function callsAs(agentId: string): string {
  const facts = processFacts();
  if (facts.callsAs !== undefined && agentId === facts.agentId) return facts.callsAs;
  // A module's test form is linked into its tester under its test-form
  // id: its calls name the module it stands for, the tester's target.
  if (
    facts.form === 'tester' &&
    facts.target !== undefined &&
    facts.testOf !== undefined &&
    agentId === facts.testOf
  )
    return facts.target;
  return agentId;
}

/** The target a verification form states beside its caller: on the
 * form's own calls, none on a linked module's. */
function targetField(callerAgentId: string): { target?: string } {
  const target = formTarget(callerAgentId);
  return target === undefined ? {} : { target };
}

// --- Deployed, and of one life ---------------------------------------
//
// A delete and redeploy can reuse an agent ID, but each deployment after deletion has its own
// life. An agent counts as deployed only if its name record identifies a life and a current
// order or copy record matches it. Bind the call to that life on the first lookup and check it
// every time we choose a copy. A replacement agent must never receive an earlier agent's
// pending calls.

/** How often a waiting call checks whether its original agent is still deployed. */
const LANE_SEEN_MS = 15_000;

// These hints have no authority over a request's destination or owner.
// Limit them in long-lived callers that see a succession of agent IDs.
function rememberAgent<T>(map: Map<string, T>, id: string, value: T): void {
  map.delete(id);
  map.set(id, value);
  if (map.size > 4096) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

/** A copy record and the key it was listed under. */
interface CopyFound {
  key: string;
  record: CopyRead;
}

interface Routes {
  copies: CopyFound[];
  ports?: readonly number[] | undefined;
}
interface Batch {
  of: Records;
  wanted: Set<string>;
  found: Promise<Map<string, Routes>>;
}

// Coalesce concurrent decisions, never reuse a listing that began
// before the caller asked. A slot can change at every selection.
let listingNext: Batch | undefined;
let listingUnderWay: Promise<void> = Promise.resolve();

function readCopies(records: Records, agentId: string): Promise<Map<string, Routes>> {
  if (listingNext?.of === records) {
    listingNext.wanted.add(agentId);
    return listingNext.found;
  }
  const waited = listingUnderWay;
  const mine: Batch = {
    of: records,
    wanted: new Set([agentId]),
    found: waited.then(async () => {
      if (listingNext === mine) listingNext = undefined;
      const ports = await portsOfAgents(records, mine.wanted);
      const prefixes = ports
        ? [...ports.values()]
            .flat()
            .map((port) => COPIES_PREFIX + String(port) + '/')
            .sort()
        : [COPIES_PREFIX];
      const lists = await Promise.all(prefixes.map((prefix) => records.list(prefix)));
      const routes = new Map<string, Routes>();
      for (const id of mine.wanted) routes.set(id, { copies: [], ports: ports?.get(id) });
      for (const { entries } of lists)
        for (const { key, value } of entries) {
          const record = readCopyRecord(value);
          if (!record) continue;
          for (const id of new Set([record.agentId, record.launch?.agentId]))
            if (id) routes.get(id)?.copies.push({ key, record });
        }
      return routes;
    }),
  };
  listingNext = mine;
  listingUnderWay = mine.found.then(
    () => undefined,
    () => undefined,
  );
  return mine.found;
}

async function routesFor(records: Records, agentId: string): Promise<Routes> {
  return (await readCopies(records, agentId)).get(agentId) ?? { copies: [] };
}

async function copiesOfAgent(records: Records, agentId: string): Promise<CopyFound[]> {
  return (await routesFor(records, agentId)).copies;
}

/** The life an agent is deployed under, given its copies as one listing
 * found them, or nothing: the life its name's record names, when a copy's
 * record or an order that stands names the agent under it. One of
 * either that names no life counts for the life that stands. The copies
 * are read first, which every choice of a copy lists anyway, and the
 * orders only where no copy names the agent. */
async function deployedAmong(
  records: Records,
  agentId: string,
  { copies, ports }: Routes,
): Promise<string | undefined> {
  const standing = lifeOfRecord((await records.read(lifeKey(agentId))).value);
  if (standing === undefined) return undefined;
  const under = (named: string | undefined): boolean => named === undefined || named === standing;
  if (copies.some(({ record }) => under(lifeOfCopy(record)))) return standing;
  const entries = ports
    ? await Promise.all(ports.map((port) => records.read(ORDERS_PREFIX + String(port))))
    : (await records.list(ORDERS_PREFIX)).entries;
  const ordered = entries.some((entry) => {
    try {
      if (!entry.value) return false;
      const order = JSON.parse(entry.value) as OrderRecord;
      const named = order.launch?.agentId;
      const life = order.launch?.life;
      return (
        named === agentId &&
        order.retiredAt === undefined &&
        under(typeof life === 'string' && life !== '' ? life : undefined)
      );
    } catch {
      return false;
    }
  });
  return ordered ? standing : undefined;
}

/** The life an agent is deployed under, or nothing when it is not
 * deployed: a module, which has a life and neither an order nor a copy,
 * is not, and neither is an id whose orders and copies are of a life
 * its name no longer stands under. */
export async function deployedLife(agentId: string): Promise<string | undefined> {
  const { records } = await planeStore();
  return deployedAmong(records, agentId, await routesFor(records, agentId));
}

/** Whether an agent is deployed. */
export async function agentDeployed(agentId: string): Promise<boolean> {
  return (await deployedLife(agentId)) !== undefined;
}

/** The last look at each agent while calls wait on it: every call that
 * waits on an agent shares one look for half the time between two. The
 * time between two looks, here and for a call that waits, is time that
 * passed: counted on the monotonic clock, from a mark taken on it. */
const agentLooks = new Map<
  string,
  { at: number; found: Promise<{ life: string | undefined } | undefined> }
>();

/** Whether an agent is still deployed under a life, as a recent look
 * saw it: not when no life stands, or another does. A request that
 * names no life asks whether the agent is deployed at all, and a look
 * that could not be made counts as standing. */
async function stillDeployed(agentId: string, life: string | undefined): Promise<boolean> {
  let look = agentLooks.get(agentId);
  if (look === undefined || wallElapsedMs() - look.at >= LANE_SEEN_MS / 2) {
    look = {
      at: wallElapsedMs(),
      found: deployedLife(agentId).then(
        (found) => ({ life: found }),
        () => undefined,
      ),
    };
    rememberAgent(agentLooks, agentId, look);
  }
  const found = await look.found;
  if (found === undefined) return true;
  return life === undefined ? found.life !== undefined : found.life === life;
}

/** The failure of a call whose agent is no longer deployed under the
 * call's life: final, so no caller asks it again of the agent deployed
 * again under its id. */
function targetGone(agentId: string): RecordedError {
  return {
    kind: 'terminal',
    message: `agent "${agentId}" is not deployed any more; the call that waited for it is over`,
  };
}

// --- The desk --------------------------------------------------------

/** A word to this copy, as the desk hands it to whoever serves: the
 * ask, and how to answer it. */
export interface Word {
  body: unknown;
  answer: (reply: unknown) => void;
}

/** Who serves the words to this copy. */
type WordServer = (word: Word) => void;

/** A response as it arrived: the outcome as the wire carries it. */
export interface ArrivedResponse {
  outcome: Outcome;
}

/** The journals of this process whose requests the desk acks: the
 * copy's own log. */
const journals = new Set<Journal>();

/** Registers a journal with the desk: a response for a request it sent
 * is recorded in it. */
export function registerJournal(journal: Journal): () => void {
  journals.add(journal);
  // A request sent or a response sent arms the resend: a quiet loop
  // would otherwise never post again what a first post lost.
  const unlisten = journal.onEntry((entry) => {
    if (entry.type === 'request sent' || entry.type === 'response sent') resendLoop.consider();
  });
  resendLoop.consider();
  return () => {
    unlisten();
    journals.delete(journal);
  };
}

/** The journal a request was sent from, when one of this process's
 * holds it. */
function journalOfRequest(request: string): Journal | undefined {
  for (const journal of journals) if (journal.sentOf(request) !== undefined) return journal;
  return undefined;
}

/** The desk of this process: where the responses to every request it
 * sent and the words to it land. A response is recorded in the journal
 * that sent the request (write-ahead: before the post is answered),
 * then handed to the call that waits for it; one for a request no
 * journal here holds and nobody waits for is acked and dropped. */
class ReplyDesk {
  private readonly waiting = new Map<
    string,
    { from: string | undefined; settle: (arrived: ArrivedResponse) => void }
  >();
  private onWord: WordServer | undefined;

  words(server: WordServer | undefined): void {
    this.onWord = server;
  }

  /** A message the road brought to this process's own inbox: a
   * response, or a word to the copy. */
  hand(message: HandedMessage): void {
    if (message.kind === 'publish confirmed') {
      for (const journal of journals) journal.notePublishConfirmed(message.id);
      message.taken();
      return;
    }
    if (message.kind === 'word') {
      const server = this.onWord;
      if (server === undefined) {
        message.release(1000);
        return;
      }
      const from = message.from;
      const id = message.id;
      try {
        server({
          body: message.body,
          answer: (reply) => {
            if (from === '') return;
            void postWordAnswer(from, id, reply).catch(() => undefined);
          },
        });
      } catch {
        message.release(1000);
        return;
      }
      message.taken();
      return;
    }
    if (message.kind !== 'answer') {
      message.release();
      return;
    }
    const body = message.body as { outcome?: unknown } | undefined;
    const outcome = outcomeOf(body?.outcome);
    if (outcome === undefined) {
      message.taken();
      return;
    }
    void this.take(message.id, outcome, message.from).then(
      () => {
        message.taken();
      },
      () => {
        message.release(1000);
      },
    );
  }

  /** The end of a request this process sent, as a post of the response
   * or the answer to a post of the request brought it: the journal that
   * sent the request records it under the request, and the call that
   * waits for an answer is handed the outcome. Nobody waits for a
   * publish's end: its record is all of it. */
  async take(request: string, ended: ResponseAck['outcome'], from?: string): Promise<void> {
    // A service can hand the same id to its successor. A late answer
    // from the former owner cannot complete the new delivery.
    const journal = journalOfRequest(request);
    const delivery = journal?.sentOf(request);
    const sent = delivery?.sent;
    const waiter = this.waiting.get(request);
    const expected = sent ? logNameOf(sent.to) : waiter?.from;
    if (from && expected && from !== expected) return;
    // A reply from the desk can arrive before the post has returned.
    // Refusing a request before taking it is not evidence of acceptance.
    const posting = acceptanceHearers.get(request)?.posting;
    const accepted = !('accepted' in ended) && !('error' in ended && ended.error.refused);
    if (posting !== undefined && accepted) heardAccepted(request, posting);
    if (journal && sent?.notify && accepted)
      await journal.accept(request, acceptanceOf(sent, sent.notify));
    const end = journal === undefined ? ended : asWritten(ended, sent);
    if (journal !== undefined) {
      if (journal.sentOf(request) !== delivery) return;
      crashAt('response ack:before');
      await journal.ackResponse(request, end);
      crashAt('response ack:after');
    }
    if ('accepted' in end || !waiter || this.waiting.get(request) !== waiter) return;
    this.waiting.delete(request);
    waiter.settle({ outcome: end });
  }

  /** Waits for the response of one request: the one that names it,
   * when it lands. */
  wait(
    request: string,
    to?: Destination,
  ): { arrived: Promise<ArrivedResponse>; leave: () => void } {
    const hold = holdCallServer();
    let leave: () => void = () => undefined;
    const arrived = new Promise<ArrivedResponse>((resolve) => {
      const waiter = {
        from: to && logNameOf(to),
        settle: (answer: ArrivedResponse) => {
          hold();
          resolve(answer);
        },
      };
      this.waiting.set(request, waiter);
      leave = () => {
        hold();
        if (this.waiting.get(request) === waiter) this.waiting.delete(request);
      };
    });
    return { arrived, leave };
  }

  /** Whether a call of this process waits for a request's response. */
  waits(request: string): boolean {
    return this.waiting.has(request);
  }
}

const desk = new ReplyDesk();

/** WHAT IS AN ANSWER IS WRITTEN AS ONE, in the journal of the caller
 * and nowhere else. An end that says again by its kind and is the
 * answer to what was asked stands in the log under a final kind, the
 * kind the code reads kept beside it: the called function's own
 * declared answer, which the runner's one test takes for final; what a
 * host that was named said; and what a copy said of a word of the
 * kernel's. The wire carries it as it always did, and no record
 * written before reads another way. */
function asWritten(
  end: ResponseAck['outcome'],
  sent: RequestSent | undefined,
): ResponseAck['outcome'] {
  const failed = failureIn(end);
  if (failed === undefined || sent === undefined || !saysAgain(end)) return end;
  const answer =
    !retriesAttempt(errorFromRecord(failed)) ||
    sent.host !== undefined ||
    sent.function.startsWith('#');
  if (!answer) return end;
  const standing: RecordedError = { ...failed, kind: 'terminal', said: failed.kind };
  return 'accepted' in end ? { accepted: false, error: standing } : { error: standing };
}

/** The outcome a value spells, when it spells one. */
function outcomeOf(value: unknown): Outcome | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  if ('result' in value) return { result: value.result };
  const error = (value as { error?: unknown }).error;
  if (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { kind?: unknown }).kind === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  )
    return { error: error as RecordedError };
  // An outcome with no error and no result spelled is a result of
  // nothing: JSON spells an undefined result as no field at all, on the
  // wire and in the log alike.
  if (!('error' in value)) return { result: undefined };
  return undefined;
}

// A process can call out before it starts serving. Install the reply
// desk at the first bind, then add the copy's intake when it is ready.
export async function openDesk(intake?: CallIntake): Promise<CallAddress> {
  const current = callServerAddress();
  if (!intake && current) return current;
  const address = await openCallServer(desk, intake);
  if (address === undefined)
    throw new CernantoError({
      kind: 'retryable',
      message: 'No call port is available. This process needs a call server to receive replies.',
    });
  return address;
}

/** Hands the words to this copy to whoever serves it. */
export function onWord(server: WordServer | undefined): void {
  desk.words(server);
}

/** Takes the end a post brought of a request this process sent, as the
 * desk takes one a response's own post brought: recorded by the one
 * writer, whichever post heard it. */
export async function takeEnd(
  request: string,
  end: ResponseAck['outcome'],
  post?: RequestPost,
): Promise<void> {
  await desk.take(request, end);
  if (post?.acked && post.confirmPublish) {
    // Only a durable acceptance releases the receiver's deduplication id.
    const recorded = endRecorded(request);
    if (recorded && 'accepted' in recorded && recorded.accepted) post.confirmPublish();
  }
}

/** Waits for the response of a request this process sent: resolves when
 * the desk takes it, or ends with the signal. */
export function awaitResponse(
  request: string,
  signal?: AbortSignal,
  to?: Destination,
): { arrived: Promise<ArrivedResponse>; leave: () => void } {
  const waiting = desk.wait(request, to);
  if (signal === undefined) return waiting;
  const arrived = untilAborted(waiting.arrived, signal);
  arrived.catch(() => undefined);
  return { arrived, leave: waiting.leave };
}

/** The inbox this process's requests name for their responses: a copy's
 * own, which its record resolves to its call server wherever the copy
 * runs; a process without a copy spells its call server's address into
 * its own, since no record names it. */
export function replyInbox(): string {
  const inbox = ownInbox();
  if (stableInbox(inbox)) return inbox;
  const address = callServerAddress();
  return address === undefined
    ? inbox
    : `${inbox}@${urlHost(address.host)}:${String(address.port)}`;
}

/** The inbox and the address a process without a copy spelled into its
 * own; nothing for a copy's inbox, which its record resolves. */
function spelledAddress(
  name: string,
): { inbox: string; address: { host: string; port: number } } | undefined {
  if (stableInbox(name)) return undefined;
  const at = name.indexOf('@');
  if (at === -1) return undefined;
  const where = name.slice(at + 1);
  const colon = where.lastIndexOf(':');
  if (colon === -1) return undefined;
  const port = Number(where.slice(colon + 1));
  let host = where.slice(0, colon);
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (!Number.isInteger(port) || host === '') return undefined;
  return { inbox: name.slice(0, at), address: { host, port } };
}

// --- The destination --------------------------------------------------

/** The longest pause between two looks for a copy. */
const ASK_PAUSE_MAX_MS = 2000;

/** How often a caller still waiting tells the controller its need
 * again, and how soon it tells it again when the telling reached no
 * controller. */
const NEED_RENEW_MS = 60_000;
const NEED_RETRY_MS = 5_000;

/** The moment a need's while is counted from: the moment the controller
 * took it, and, for a telling that reached no controller, a moment so
 * much earlier that the need is told again after the short while. */
function needCountedFrom(took: boolean): number {
  return took ? wallElapsedMs() : wallElapsedMs() - (NEED_RENEW_MS - NEED_RETRY_MS);
}

/** The road's patience for one post. */
const POST_TIMEOUT_MS = 5000;

/** A live, ready copy of an agent with a call server, as the records
 * hold it. */
interface LiveCopy {
  key: string;
  record: CopyRead;
  destination: Destination;
  address: { host: string; port: number };
}

/** The copies among an agent's that can take a post now: on the host
 * named, when one is, and of the life named, when one is (a copy whose
 * record names no life counts for it). */
function liveAmong(
  copies: readonly { key: string; record: CopyRead }[],
  agentId: string,
  host: string | undefined,
  life: string | undefined,
): LiveCopy[] {
  const live: LiveCopy[] = [];
  for (const { key, record } of copies) {
    if (host !== undefined && record.host !== host) continue;
    if (!saysServing(record)) continue;
    const ofLife = lifeOfCopy(record);
    if (life !== undefined && ofLife !== undefined && ofLife !== life) continue;
    // A copy on a host found gone is chosen by nobody, except by a call
    // named to that very host (the host job's words, `cernanto-agent`'s ring of
    // its serve): the host is gone until its host job takes a word
    // again, and one come back serves on that ring and beats, which
    // clears the mark.
    if (host === undefined && hostFoundGone(record)) continue;
    // A copy told to leave takes no new call: a call is posted to one
    // that stays, or waits for one, never pinned to a copy that will
    // only decline it. A closed copy is passed by the same way, though
    // it would take the call: it is on its way out, and a call sent to
    // it would only keep it. A call named to a host reaches the copy
    // there.
    if (host === undefined && (saysLeave(record) || saysClosed(record))) continue;
    const { address } = record;
    const named = copyOfKey(key);
    if (address === undefined || named === undefined) continue;
    // The request names the life it is of: the call's when it is of
    // one, else the copy's own.
    const names = life ?? record.life;
    live.push({
      key,
      record,
      address,
      destination: {
        service: agentId,
        version: String(named.version),
        copy: named.copy,
        ...(names === undefined ? {} : { life: names }),
      },
    });
  }
  return live;
}

/** The live copies of an agent that can take a post now, of a life when
 * one is named, as the records hold them now. */
async function liveCopies(agentId: string): Promise<LiveCopy[]> {
  const { records } = await planeStore();
  return liveAmong(await copiesOfAgent(records, agentId), agentId, undefined, undefined);
}

/** ONE LIVE COPY OF AN AGENT, CHOSEN FOR A POST: among the agent's
 * copies that can take a post now, as the records hold them, and that
 * may take what this post asks, narrowed and ordered as its asker says
 * (this host's first, one passed over), in the agent's turn. Nothing
 * when none can. */
async function chooseLive(
  records: Records,
  agentId: string,
  options: {
    host?: string | undefined;
    life?: string | undefined;
    among?: ((live: LiveCopy[]) => LiveCopy[]) | undefined;
    /** The agent's copies as its asker read them for this choice. */
    copies?: readonly CopyFound[] | undefined;
  } = {},
): Promise<LiveCopy | undefined> {
  const copies = options.copies ?? (await copiesOfAgent(records, agentId));
  const taking = liveAmong(copies, agentId, options.host, options.life);
  const live = options.among === undefined ? taking : options.among(taking);
  if (live.length === 0) return undefined;
  const turn = ((turns.get(agentId) ?? 0) + 1) % live.length;
  rememberAgent(turns, agentId, turn);
  return live[turn];
}

/** WHOSE TURN IT IS among each agent's copies: the place last taken,
 * by the agent's service name. One count for each agent, so the calls
 * to an agent go round its copies whatever is called between them. */
const turns = new Map<string, number>();

/** THE COPIES A CALLER TAKES IN TURN: all of them, on every server
 * alike, so the calls are spread evenly over an agent's open copies
 * and a copy's load says what the agent's is. One kind keeps the
 * nearest road first: an agent that runs on every server, whose copies
 * its host jobs mark. A caller takes the one on its own server, so the
 * plane's own look for a lost server never waits on that server. */
function nearestFirst(copies: LiveCopy[]): LiveCopy[] {
  if (!copies.every((copy) => copy.record.everyHost === true)) return copies;
  const facts = processFacts();
  const ownHost = facts.holder?.host ?? facts.host;
  if (ownHost === undefined) return copies;
  const near = copies.filter((copy) => copy.record.host === ownHost);
  return near.length > 0 ? near : copies;
}

/** The version and the copy a name ends with: a copy's record key,
 * `copies/<version>/<n>`, and a copy's own inbox,
 * `<service>/<version>/<n>`. */
function copyOfKey(key: string): { version: number; copy: number } | undefined {
  const parts = key.split('/');
  if (parts.length < 3) return undefined;
  const version = Number(parts[parts.length - 2]);
  const copy = Number(parts[parts.length - 1]);
  if (!Number.isSafeInteger(version) || !Number.isSafeInteger(copy)) return undefined;
  return { version, copy };
}

/** A host as a url spells it: an IPv6 address in brackets. */
function urlHost(host: string): string {
  return host.includes(':') ? `[${host}]` : host;
}

interface DestinationOptions {
  host?: string | undefined;
  signal?: AbortSignal | undefined;
  /** A bootstrapping service can ask a ready peer, never wait for itself. */
  readyOnly?: boolean | undefined;
  /** The old owner already has a final answer for this id. Only a
   * different destination can take the handed-off call. */
  except?: string | undefined;
  /** The life the request is of already: a service that hands a
   * request on at its drain chooses among the copies of its own. */
  life?: string | undefined;
  /** The request the choice is made for, when its id is known already:
   * the need the choice tells is that call's own, the one it tells
   * whatever it meets after its copy is chosen. */
  request?: string | undefined;
}

/** Chooses the copy a request goes to, before its first send. THE FIRST
 * LOOK fixes the call's life: the life the agent is deployed under
 * then, and an agent that is not deployed fails the attempt in the
 * missing target's words, which its caller tries again. Every choice is
 * among the live copies of that life (the copy on the named host when
 * one is named), in turn, the copies on this process's own host before
 * any other's: a copy there lives while this process does, so the
 * plane's own roads (the controller's reads of the store and the
 * configuration, whose pass is what finds a host gone) never wait on a
 * host gone. None live: the controller is told the need, and the
 * choice waits for a copy, asked again a little later each time, for as
 * long as the agent is deployed under that life and the signal stands.
 * The destination names the life. */
export async function chooseDestination(
  agentId: string,
  options: DestinationOptions = {},
): Promise<Destination> {
  return (await chooseEndpoint(agentId, options)).destination;
}

// Capture the address with the pin so an early reply can prove acceptance
// even if the application has not yet subscribed in this process.
export async function chooseEndpoint(
  agentId: string,
  options: DestinationOptions,
): Promise<AcceptedCopy> {
  const { records } = await planeStore();
  let life = options.life;
  let looked = wallElapsedMs();
  // The call the choice is made for, by its request: a choice handed
  // none is a call of its own.
  let asking = options.request;
  for (let round = 1; ; round += 1) {
    const routes = await routesFor(records, agentId);
    const { copies } = routes;
    if (life === undefined) {
      life = await deployedAmong(records, agentId, routes);
      if (life === undefined)
        throw markRoadAnswer(
          new CernantoError({
            kind: 'target-unavailable',
            message: `agent "${agentId}" is not deployed yet`,
          }),
        );
    } else if (options.life !== undefined) {
      // A request of a life the call is of already (one made again, one
      // handed on) goes to no copy of a life the agent is no longer
      // deployed under, however ready such a copy still stands: the
      // agent's name is read on every poll, the one that chooses the
      // copy among them.
      if ((await deployedAmong(records, agentId, routes)) !== life)
        throw markRoadAnswer(errorFromRecord(targetGone(agentId)));
    }
    const chosen = await chooseLive(records, agentId, {
      host: options.host,
      life,
      among: (live) =>
        nearestFirst(
          live.filter((copy) => options.except === undefined || copy.key !== options.except),
        ),
      copies,
    });
    if (chosen !== undefined) return { ...copyOf(chosen), destination: chosen.destination };
    if (options.readyOnly)
      throw markRoadAnswer(
        new CernantoError({
          kind: 'target-unavailable',
          message: `no copy of "${agentId}" is ready`,
        }),
      );
    if (options.host !== undefined && round >= 5)
      throw markRoadAnswer(
        new CernantoError({
          kind: 'target-unavailable',
          message: `no copy of agent "${agentId}" is placed on host ${options.host}. A call targeting a host can only run there.`,
        }),
      );
    if (agentId !== CONTROLLER_AGENT) {
      asking ??= `choice-${freshUUID()}`;
      await needOfCall(asking, agentId);
    }
    await sleepMs(Math.min(100 * 2 ** Math.min(round - 1, 5), ASK_PAUSE_MAX_MS), options.signal);
    if (wallElapsedMs() - looked >= LANE_SEEN_MS) {
      looked = wallElapsedMs();
      if (!(await stillDeployed(agentId, life)))
        throw markRoadAnswer(errorFromRecord(targetGone(agentId)));
    }
  }
}

// --- The posts ----------------------------------------------------------

/** What a post of a request came to: acked (with the response when one
 * stood), refused in words (the called agent serves no such function: the
 * request's outcome), or not taken (the copy starting, draining, stale,
 * silent), with the pause it asks for. */
type RequestPost =
  | { acked: true; response?: ArrivedResponse | undefined; confirmPublish?: () => void }
  | {
      acked: false;
      refused?: RecordedError | undefined;
      retryInMs?: number | undefined;
      live: boolean;
      /** A stopped or draining copy declined without accepting. */
      declined?: 'stopped' | 'draining' | undefined;
      /** An explicit leave certifies a drained copy. Deletion alone does not. */
      left?: boolean | undefined;
    };

/** Minimum delay when a copy is stopping. */
const DECLINED_PAUSE_MS = 100;

/** The pause a sender takes after a post that ended nothing: the
 * resend's period once a copy took the request, whose answer comes by
 * the desk, and else what the copy asked for. */
function pauseAfter(posted: RequestPost): number {
  if (posted.acked) return RESEND_EVERY_MS;
  const asked = posted.retryInMs ?? 500;
  return Math.min(
    Math.max(asked, posted.declined === undefined ? 0 : DECLINED_PAUSE_MS),
    RESEND_EVERY_MS,
  );
}

/**
 * Interpret the outcome of a post the same way on every send and retry, with or without a
 * journal. Return a completion only when the request is settled.
 *
 * An acknowledgment completes a publish. Ignore any accompanying response, since acting on it
 * could publish the same work twice. A caller waiting for a result still needs the response,
 * either with the acknowledgment or later. A missing function or an agent whose original life
 * has ended is a final refusal.
 *
 * Keep retrying the same copy while its record exists, even if it declines or never replies.
 * Only one journal may accept this request, so a late post cannot run it twice. A call pinned
 * to a specific host ends if the copy on that host is leaving.
 *
 * If the copy has left for good, it never accepted this outstanding request. A journaled
 * request marked `pinned` completes with a retry so its command can choose a new copy. A
 * sender without a journal chooses another copy and posts again itself.
 */
export function endOfPost(
  posted: RequestPost,
  sent: RequestSent,
  pinned: boolean,
): ResponseAck['outcome'] | undefined {
  const waits = sent.replyTo !== undefined;
  if (posted.acked) return waits ? posted.response?.outcome : { accepted: true };
  if (pinned && posted.left === true) {
    // The request's copy has left for good and never took it. The
    // request ends here with a word that only says again, which its
    // sender's log keeps: the command that holds it makes its request
    // anew, to a copy it chooses then, and writes that before it sends.
    const moved = leftForGood(sent);
    return waits ? { error: moved } : { accepted: false, error: moved };
  }
  const refused =
    posted.refused ??
    (pinned && sent.host !== undefined ? leavingDecline(posted, sent) : undefined);
  if (refused === undefined) return undefined;
  return waits ? { error: { ...refused, refused: true } } : { accepted: false, error: refused };
}

/** What closes a request whose copy has left for good: a word that only
 * says again. The copy held nothing when it left, so it never took the
 * request, and another copy may take it with no duplicate. */
function leftForGood(sent: RequestSent): RecordedError {
  return {
    kind: 'retryable',
    message: `the copy ${String(sent.to.copy)} of ${sent.to.service}/${sent.to.version}${sent.host === undefined ? '' : ` on host ${sent.host}`} has left for good and never took the request: the call goes to another copy`,
  };
}

/** What a request named to a host is refused with when the copy there
 * declined it because it is leaving: the copy recorded nothing of the
 * request and never will take it, and no other copy may. */
function leavingDecline(
  posted: Extract<RequestPost, { acked: false }>,
  sent: RequestSent,
): RecordedError | undefined {
  if (posted.declined !== 'draining' && posted.declined !== 'stopped') return undefined;
  return {
    kind: 'retryable',
    message: `the copy ${String(sent.to.copy)} of ${sent.to.service}/${sent.to.version}${sent.host === undefined ? '' : ` on host ${sent.host}`} is leaving and took no call; a call named to a host reaches the copy there alone`,
  };
}

/** Another live copy of the agent than the one a declined post named,
 * of the request's own life, when one stands: the next pin, moved
 * before the next send. The destination that declined recorded nothing
 * of the request, so another may take it with no duplicate. */
export async function anotherCopy(
  agentId: string,
  than: Destination,
): Promise<Destination | undefined> {
  const key = copyKey(Number(than.version), than.copy);
  const { records } = await planeStore();
  const other = await chooseLive(records, agentId, {
    life: than.life,
    among: (live) => live.filter((copy) => copy.key !== key),
  });
  return other?.destination;
}

/** The end the log holds of a request sent from here, when it holds
 * one: the one reading of how the request ended, whichever post
 * brought it. */
export function endRecorded(request: string): ResponseAck['outcome'] | undefined {
  return journalOfRequest(request)?.sentOf(request)?.ack?.outcome;
}

/** What a post came to, with what its sender alone can tell: that the
 * machine refused the connection, so no process listens at the address. */
type Posted = PostAnswer & { nobodyListens?: true };

// A snapshot can retain a journal obligation. It cannot retain a live
// HTTP write or authority from a pre-pause lookup.
let dispatch = new AbortController();
const inFlight = new Set<Promise<Posted>>();

export async function pausePosts(): Promise<void> {
  dispatch.abort();
  // Wait only for HTTP, never for a journal append behind the pause.
  await Promise.allSettled(inFlight);
}

export function resumePosts(): void {
  forgetUnposted();
  dispatch = new AbortController();
  resendNow();
}

/** Whether a failed fetch is a connection the machine refused. */
function connectionRefused(error: unknown): boolean {
  for (let cause: unknown = error; cause instanceof Error; cause = cause.cause)
    if ((cause as { code?: unknown }).code === 'ECONNREFUSED') return true;
  return false;
}

/** Posts one message to a call server; a copy is named by its record's
 * key and epoch, so that a stale address refuses it. */
async function postTo(
  address: { host: string; port: number },
  road: '/call' | '/reply',
  key: string | undefined,
  epoch: number | undefined,
  body: unknown,
  owed?: () => boolean,
): Promise<Posted> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key !== undefined) headers['x-cernanto-key'] = key;
  if (epoch !== undefined) headers['x-cernanto-epoch'] = String(epoch);
  const { signal } = dispatch;
  const point = road === '/call' ? 'post request' : 'post response';
  const act = faultAt(point);
  if (act === 'drop') return { acked: false };
  if (act === 'delay') await sleepMs(RESEND_EVERY_MS / 2);
  const interrupted = (): boolean => signal.aborted;
  const once = async (): Promise<Posted> => {
    // A test delay can yield even after the address was resolved.
    if (interrupted()) return { acked: false, retryInMs: 1000 };
    if (owed !== undefined && !owed()) return { acked: false, retryInMs: 0 };
    try {
      const response = await fetch(
        `http://${urlHost(address.host)}:${String(address.port)}${road}`,
        {
          method: 'POST',
          headers,
          body: encodeJson(body),
          signal: AbortSignal.any([signal, AbortSignal.timeout(POST_TIMEOUT_MS)]),
        },
      );
      const text = await response.text();
      let said: PostAnswer;
      try {
        said = JSON.parse(text) as PostAnswer;
      } catch {
        said = { acked: false };
      }
      if (response.ok && said.acked) {
        debug('%s to %s:%d acked', road, address.host, address.port);
        return said;
      }
      debug(
        '%s to %s:%d not acked %d: %s',
        road,
        address.host,
        address.port,
        response.status,
        text,
      );
      return { ...said, acked: false };
    } catch (error) {
      if (interrupted()) return { acked: false, retryInMs: 1000 };
      debug(
        '%s to %s:%d failed: %s',
        road,
        address.host,
        address.port,
        error instanceof Error ? error.message : String(error),
      );
      // A post that failed on the way (the connection refused or cut, a
      // timeout) proves nothing of the earlier posts: the sender keeps
      // its pin, and the copy's record moves when its host finds it gone.
      // A connection the machine itself refused says one thing more,
      // for whoever asks: no process listens at that address.
      return connectionRefused(error) ? { acked: false, nobodyListens: true } : { acked: false };
    }
  };
  const send = (): Promise<Posted> => {
    const pending = once();
    inFlight.add(pending);
    return pending.finally(() => {
      inFlight.delete(pending);
    });
  };
  if (act === 'duplicate') void send();
  return send();
}

/** The inbox a request nobody waits for names as its sender's: this
 * process's own, a copy's by its record or a process's without a copy
 * by the address its call server listens on. A process with no call
 * server can be told nothing, and names none. */
function senderOf(sent: RequestSent): { sender?: string } {
  if (sent.replyTo !== undefined) return {};
  const inbox = replyInbox();
  return stableInbox(inbox) || inbox.includes('@') ? { sender: inbox } : {};
}

/** The message of a request as the road carries it. */
function requestMessage(sent: RequestSent): CallMessage {
  const envelope: CallEnvelope = {
    v: 1,
    request: sent.request,
    function: sent.function,
    args: sent.args,
    to: sent.to,
    ...(sent.caller === undefined
      ? {}
      : {
          caller: {
            agentId: callsAs(sent.caller.agentId),
            callId: sent.caller.callId,
            ...(sent.caller.hostAgentId === undefined
              ? {}
              : { hostAgentId: callsAs(sent.caller.hostAgentId) }),
            ...(sent.caller.hostCallId === undefined ? {} : { hostCallId: sent.caller.hostCallId }),
            ...targetField(sent.caller.agentId),
            ...(sent.caller.story === undefined ? {} : { story: sent.caller.story }),
            ...(sent.caller.charge === undefined ? {} : { charge: sent.caller.charge }),
          },
        }),
    ...(sent.credentials === undefined || sent.credentials.length === 0
      ? {}
      : { credentials: sent.credentials }),
    ...(sent.bound === undefined ? {} : { bound: sent.bound }),
    ...(sent.prepared === undefined ? {} : { prepared: sent.prepared }),
    ...(sent.replyTo === undefined ? {} : { replyTo: sent.replyTo }),
    ...senderOf(sent),
  };
  // The body rides as the kernel's JSON spells it, bytes as base64
  // text: the called agent revives every field by the function's shape.
  const body: unknown = JSON.parse(encodeJson(envelope));
  return {
    id: sent.request,
    kind: 'call',
    from: sent.replyTo ?? '',
    body,
  };
}

// A first send and a resend settle the same way. Only a committed request
// can outlive the caller. Its recorded answer wins over any later post.
async function offer(
  sent: RequestSent,
  pinned: boolean,
  options: Parameters<typeof postRequest>[1],
) {
  const posted = await postRequest(sent, options);
  const end = endOfPost(posted, sent, pinned);
  if (pinned && end !== undefined && (options?.owed?.() ?? true))
    await takeEnd(sent.request, end, posted);
  return { posted, end };
}

/** Deliver up to acceptance. A waited call then listens at the desk.
 * A publish is complete when its acceptance is recorded. Recovery and
 * the periodic resend can finish either one while a lookup is pending. */
export async function deliverCommitted(
  sent: RequestSent,
  journal: Pick<Journal, 'requestUnacked'>,
  signal: AbortSignal,
): Promise<ResponseAck['outcome'] | undefined> {
  let pause = 0;
  const owed = () => !signal.aborted && journal.requestUnacked(sent.request, sent);
  while (owed()) {
    const { posted, end } = await untilAborted(offer(sent, true, { owed }), signal);
    if (end !== undefined || posted.acked || !owed()) return endRecorded(sent.request) ?? end;
    pause = Math.min(Math.max(pauseAfter(posted), pause * 2), RESEND_EVERY_MS);
    await sleepMs(pause, signal);
  }
  signal.throwIfAborted();
  return endRecorded(sent.request);
}

// A missing record can mean a controller removed a stopped copy with
// a durable take. Only the copy's own leave certifies a clean drain.
function lostDestination(sent: RequestSent): RecordedError {
  return {
    kind: 'terminal',
    message:
      'the copy ' +
      String(sent.to.copy) +
      ' of ' +
      sent.to.service +
      '/' +
      sent.to.version +
      ' is gone. The outcome of call ' +
      sent.request +
      ' is unknown. It was not sent again.',
  };
}

export async function postRequest(
  sent: RequestSent,
  options: {
    /** Recheck the exact obligation after the store lookup and at dispatch. */
    owed?: () => boolean;
    /** The request is this process's own copy's: with that copy
     * stopping it is declined in words, for its sender to end on. */
    only?: boolean | undefined;
  } = {},
): Promise<RequestPost> {
  const { signal } = dispatch;
  if (signal.aborted) return { acked: false, live: false, retryInMs: 1000 };
  const { records } = await planeStore();
  const owed = (): boolean =>
    !signal.aborted && !storeClosed() && !storeSuspended() && (options.owed?.() ?? true);
  const key = copyKey(Number(sent.to.version), sent.to.copy);
  const read = await records.read(key);
  if (!owed()) return { acked: false, live: false, retryInMs: 0 };
  const record = read.value === null ? undefined : readCopyRecord(read.value);
  // A CALL BELONGS TO THE COPY IT WAS SENT TO. Its post goes to that
  // copy and to no other: while the copy's record stands, the request
  // is asked of it again, whatever keeps it from serving this moment
  // (it starts, it is paused or parked, it was stopped and is started
  // again as itself, its host is gone and it comes back on another).
  // Only a copy that has left for good is told so, and the request then
  // goes to another copy by its sender's own hand.
  if (record === undefined || (record.state === 'left' && currentEntry(record))) {
    if (options.only === true) return { acked: false, live: false, declined: 'stopped' };
    // An agent no longer deployed under the request's life ends the
    // request for good, in words, before any other copy is thought of.
    if (!(await stillDeployed(sent.to.service, sent.to.life)))
      return {
        acked: false,
        refused: targetGone(sent.to.service),
        live: false,
      };
    if (!owed()) return { acked: false, live: false, retryInMs: 0 };
    if (record === undefined && !unposted.has(sent))
      return { acked: false, live: false, refused: lostDestination(sent) };
    return { acked: false, live: false, left: true };
  }
  // A word to a host job goes to the named host's record whatever the
  // mark on it: a gone host fails the posts.
  const toHostJob = sent.to.service === HOST_AGENT;
  const down = record.state === 'stopped' || (!toHostJob && hostFoundGone(record));
  const { address } = record;
  if (down || address === undefined || !saysServing(record)) {
    if (down && options.only === true) return { acked: false, live: false, declined: 'stopped' };
    // The copy stands and does not serve this moment: the controller is
    // told, and the request finds it serving at a later post. The need
    // is the call's own, told once in its while whoever posts it, never
    // at each post.
    await needOfCall(sent.request, sent.to.service, down);
    return { acked: false, live: false, retryInMs: 1000 };
  }
  const candidate: LiveCopy = { key, record, address, destination: sent.to };
  // The copy checks the actual method or interface before acceptance.
  // Never authorize a prepared call by a launch digest alone.
  if (sent.prepared !== undefined && record.contractHash === undefined)
    return {
      acked: false,
      live: true,
      refused: {
        kind: 'contract-violation',
        status: 409,
        message: 'the receiving copy has no contract stamp',
      },
    };
  const { epoch } = candidate.record;
  const copy = copyOf(candidate);
  const listener = acceptanceHearers.get(sent.request);
  if (listener !== undefined) listener.posting = copy;
  // From this turn on a missing slot cannot authorize changing targets.
  unposted.delete(sent);
  const answer = await postTo(
    candidate.address,
    '/call',
    candidate.key,
    epoch,
    {
      inbox: sent.to.service,
      message: requestMessage(sent),
    },
    owed,
  );
  if (!owed()) return { acked: false, live: false, retryInMs: 0 };
  if (answer.acked) {
    if (sent.notify)
      await journalOfRequest(sent.request)?.accept(sent.request, acceptanceOf(sent, copy));
    heardAccepted(sent.request, copy);
    const response = answer.response;
    const outcome = response === undefined ? undefined : outcomeOf(response.outcome);
    const result = response === undefined || outcome === undefined ? {} : { response: { outcome } };
    if (sent.replyTo !== undefined) return { acked: true, ...result };
    // Return to the copy that actually acknowledged this post. A lost
    // confirmation keeps its id safe and must never repeat the publish.
    const confirmPublish = (): void => {
      const confirmation: CallMessage = {
        id: sent.request,
        kind: 'publish confirmed',
        from: ownInbox(),
        body: null,
      };
      void postTo(candidate.address, '/reply', candidate.key, epoch, {
        inbox: logNameOf(candidate.destination),
        message: confirmation,
      }).catch(() => undefined);
    };
    return { acked: true, ...result, confirmPublish };
  }
  if (answer.refused !== undefined) return { acked: false, refused: answer.refused, live: true };
  const declined = answer.stopped ? 'stopped' : answer.draining ? 'draining' : undefined;
  // A post that failed on the way to a copy whose record stands live
  // (nothing answered: the connection refused or cut, the timeout):
  // the copy may be dead, or its host gone, and the plane finds either
  // by the call that fails on it, through the controller's look.
  if (declined === undefined && answer.retryInMs === undefined && answer.stale !== true)
    await needOfCall(sent.request, sent.to.service, true);
  return {
    acked: false,
    retryInMs: answer.retryInMs,
    live: true,
    ...(declined === undefined ? {} : { declined }),
  };
}

/** The copy that took a request: its record's key and epoch and where
 * its call server listens, what a follower of the call reaches it by. */
interface AcceptedCopy extends AcceptanceCopy {
  destination: Destination;
}

function copyOf(candidate: LiveCopy): AcceptanceCopy {
  const {
    key,
    address,
    record: { epoch },
  } = candidate;
  return { key, address, ...(epoch === undefined ? {} : { epoch }) };
}

/** A call as its acceptance tells it: its id and
 * the copy that took it. */
export interface AcceptedCall {
  callId: string;
  copy: AcceptanceCopy;
}

function acceptanceOf(sent: RequestSent, copy: AcceptanceCopy): AcceptedCall {
  return { callId: sent.request, copy };
}

/** Tells a caller that asked for it the moment its request is accepted,
 * by any post of it (the destination read at that moment, a plain pin
 * moved meanwhile included); answers the end of the telling. */
function tellAcceptance(
  sent: RequestSent,
  accepted: ((call: AcceptedCall) => void) | undefined,
): () => void {
  if (accepted === undefined) return () => undefined;
  return onAccepted(sent.request, (copy) => {
    accepted(acceptanceOf(sent, copy));
  });
}

/** Who hears a request's acceptance, by the request. */
const acceptanceHearers = new Map<
  string,
  { hear: (copy: AcceptanceCopy) => void; posting?: AcceptanceCopy }
>();

/** Hears the first ack of any post of a request, the first or a
 * resend's, with the copy that took it; answers the end of the hearing. */
export function onAccepted(request: string, hear: (copy: AcceptanceCopy) => void): () => void {
  acceptanceHearers.set(request, { hear });
  return () => {
    if (acceptanceHearers.get(request)?.hear === hear) acceptanceHearers.delete(request);
  };
}

function heardAccepted(request: string, copy: AcceptanceCopy): void {
  const hear = acceptanceHearers.get(request)?.hear;
  if (hear === undefined) return;
  acceptanceHearers.delete(request);
  hear(copy);
}

/** The message of a response as the road carries it. */
function responseMessage(response: SaidEnd, from: string): CallMessage {
  const body: unknown = JSON.parse(encodeJson({ outcome: response.outcome }));
  return {
    id: response.request,
    kind: 'answer',
    from,
    body,
  };
}

/** What is said to whoever sent a request: the answer of one somebody
 * waits for, or, for one nobody waits for, that it was taken. */
interface SaidEnd {
  request: string;
  outcome: ResponseAck['outcome'];
  replyTo?: string | undefined;
}

/**
 * Deliver the response to the address in the caller's copy record, or to the address encoded
 * in a process inbox. Return true once the caller has the response or we know there is no
 * caller left to receive it.
 *
 * For a copy, require a missing record or confirmation that the copy has left for good. A
 * caller without a copy holds its request only in memory. If nothing listens at its address
 * or the new listener rejects the old inbox, the original process has exited. A timeout or
 * interrupted post proves neither case, so retry.
 */
export async function postResponse(response: SaidEnd): Promise<boolean> {
  const replyTo = response.replyTo;
  if (replyTo === undefined) return true;
  const message = responseMessage(response, ownInbox());
  // The answer of a request this process made of its own copy, and
  // still waits for, is handed to its desk here: the copy's record
  // names nothing once the plane removed it, and a copy that is
  // leaving finishes what it took all the same.
  if (ownWaiting.has(response.request) && replyTo === ownInbox()) return handOwnDesk(message);
  const spelled = spelledAddress(replyTo);
  if (spelled !== undefined) {
    const answer = await postTo(spelled.address, '/reply', undefined, undefined, {
      inbox: spelled.inbox,
      message,
    });
    return answer.acked || answer.nobodyListens === true || answer.stale === true;
  }
  return postReply(replyTo, message, true);
}

/** The requests this process made of its own copy and waits for. */
const ownWaiting = new Set<string>();

/** Hands this process's own desk a message, as a post would: answers
 * whether the desk took it. */
function handOwnDesk(message: CallMessage): Promise<boolean> {
  return new Promise((resolve) => {
    desk.hand({
      ...message,
      taken: () => {
        resolve(true);
      },
      refuse: () => {
        resolve(true);
      },
      release: () => {
        resolve(false);
      },
    });
  });
}

/** Posts a message to a copy by its own inbox's name, at the address
 * its record names: the copy refuses it when its record moved on. */
async function postReply(
  copyInbox: string,
  message: CallMessage,
  finishIfGone = false,
): Promise<boolean> {
  const copy = copyOfKey(copyInbox);
  if (!copy) return false;
  const { records } = await planeStore();
  const key = copyKey(copy.version, copy.copy);
  const record = readCopyRecord((await records.read(key)).value);
  if (!record || record.state === 'left' || record.state === 'parked') return finishIfGone;
  if (!currentEntry(record) || !record.address) return false;
  return (await postTo(record.address, '/reply', key, record.epoch, { inbox: copyInbox, message }))
    .acked;
}

/** Posts a word's answer to the process that asked. */
function postWordAnswer(inboxName: string, id: string, reply: unknown): Promise<boolean> {
  const message: CallMessage = {
    id,
    kind: 'answer',
    from: ownInbox(),
    body: JSON.parse(encodeJson({ outcome: { result: reply } })),
  };
  const spelled = spelledAddress(inboxName);
  if (spelled !== undefined)
    return postTo(spelled.address, '/reply', undefined, undefined, {
      inbox: spelled.inbox,
      message,
    }).then((answer) => answer.acked);
  return postReply(inboxName, message);
}

/** The inboxes of the live, ready copies of an agent, every version
 * of it: where a word to the agent goes. */
export async function liveCopyInboxes(agentId: string): Promise<string[]> {
  const { records } = await planeStore();
  const inboxes: string[] = [];
  for (const { key, record } of await copiesOfAgent(records, agentId)) {
    if (!saysServing(record)) continue;
    const named = copyOfKey(key);
    if (named !== undefined)
      inboxes.push(`${agentId}/${String(named.version)}/${String(named.copy)}`);
  }
  return inboxes;
}

// --- The resend ------------------------------------------------------------

/** How many copies a round of the resend posts to side by side. */
const RESEND_SIDE_BY_SIDE = 16;

/** THE RESEND: every ten seconds while anything stands unacked in a
 * journal of this process, a round posts every unacked request to its
 * destination and every owed response to its caller; a plane at rest
 * ticks nothing. EACH COPY IS POSTED TO BY ITSELF: what is owed to one
 * copy, requests and responses, goes to it in turn, and the copies are
 * posted to side by side, sixteen at a time, so the silence of one is
 * the wait of no other. A copy that took nothing of one post is asked
 * nothing more that round, since what else is owed to it would meet
 * the same silence, each post for the road's whole patience; and the
 * copies that took nothing in the round before are posted to after the
 * others. A record is read again at the moment of its post: one acked
 * since the round began is posted no more. */
class ResendLoop {
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The round under way. */
  private round: Promise<void> | undefined;
  /** The copies that took nothing in the round before. */
  private silent = new Set<string>();

  /** Posts what is unacked now, not at the next tick: asked after a
   * resume took a tail in. */
  now(): void {
    void this.tickNow().catch(() => undefined);
  }

  /** One round now, awaited: a drain posts what it owes before the
   * process leaves. A round under way is waited for first, since it
   * began before whatever is owed now was written. */
  async tickNow(): Promise<void> {
    if (storeClosed()) return;
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    const under = this.round;
    if (under !== undefined) await under.catch(() => undefined);
    if (storeClosed()) return;
    await this.tick();
  }

  /** Looks at the journals: a tick is armed when anything is unacked. */
  consider(): void {
    if (this.timer !== undefined || storeClosed()) return;
    if (!this.anythingUnacked()) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.tick().catch(() => undefined);
    }, RESEND_EVERY_MS);
    this.timer.unref();
  }

  private anythingUnacked(): boolean {
    for (const journal of journals) {
      const { requests, responses } = journal.unacked();
      if (requests.length > 0 || responses.length > 0) return true;
      if (journal.takingsToConfirm().length > 0) return true;
    }
    return false;
  }

  /** The round under way, or a new one. */
  private tick(): Promise<void> {
    if (this.round !== undefined) return this.round;
    const round = this.post().finally(() => {
      this.round = undefined;
      this.consider();
    });
    this.round = round;
    return round;
  }

  /** One round: what is unacked now, by the copy it is owed to. */
  private async post(): Promise<void> {
    const owed = new Map<string, (() => Promise<boolean>)[]>();
    const to = (copy: string): (() => Promise<boolean>)[] => {
      let posts = owed.get(copy);
      if (posts === undefined) {
        posts = [];
        owed.set(copy, posts);
      }
      return posts;
    };
    for (const journal of [...journals]) {
      const { requests, responses } = journal.unacked();
      for (const sent of requests)
        to(logNameOf(sent.to)).push(() => this.resendRequest(journal, sent));
      for (const response of responses)
        to(response.replyTo ?? '').push(() => this.resendResponse(journal, response));
      for (const taking of journal.takingsToConfirm())
        to(taking.sender).push(() => this.sayTaking(journal, taking));
    }
    const before = this.silent;
    const copies = [...owed.keys()].sort((a, b) => Number(before.has(a)) - Number(before.has(b)));
    const silent = new Set<string>();
    let next = 0;
    const lane = async (): Promise<void> => {
      for (;;) {
        const copy = copies[next];
        next += 1;
        if (copy === undefined) return;
        for (const post of owed.get(copy) ?? []) {
          if (storeClosed()) return;
          if (await post()) continue;
          silent.add(copy);
          break;
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(RESEND_SIDE_BY_SIDE, copies.length) }, () => lane()),
    );
    this.silent = silent;
  }

  private readonly reported = new WeakSet<RequestSent>();

  /** Posts one unacked request again. Answers whether its copy took
   * the post: acked it, refused it or declined it in words. */
  private async resendRequest(journal: Journal, sent: RequestSent): Promise<boolean> {
    if (!journal.requestUnacked(sent.request, sent)) return true;
    if (wallNowMs() - sent.at >= DEAD_LOG_RETENTION_MS && !this.reported.has(sent)) {
      this.reported.add(sent);
      kernelSay(
        `${journal.log}: request ${sent.request} to ${logNameOf(sent.to)} still has no acknowledgement after a day. Delivery remains pending.\n`,
      );
    }
    try {
      const { posted, end } = await offer(sent, true, {
        owed: () => journal.requestUnacked(sent.request, sent),
      });
      return end !== undefined || posted.acked || posted.declined !== undefined;
    } catch (error) {
      debug(
        '%s: the resend failed: %s',
        sent.request,
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }

  /** Posts one owed response again. Answers whether its caller took
   * it. */
  private async resendResponse(journal: Journal, response: ResponseSent): Promise<boolean> {
    if (!journal.responseOwed(response.request)) return true;
    const acked = await postResponse(response).catch(() => false);
    if (acked) journal.noteResponseAcked(response.request);
    return acked;
  }

  /** Says to its sender that a request nobody waits for was taken, as
   * an answer is said to its caller: the taking is confirmed once the
   * sender has it, or is owed nothing. Answers whether it is. */
  private async sayTaking(
    journal: Journal,
    taking: { request: string; sender: string },
  ): Promise<boolean> {
    const confirmed = await postResponse({
      request: taking.request,
      outcome: { accepted: true },
      replyTo: taking.sender,
    }).catch(() => false);
    if (confirmed) journal.notePublishConfirmed(taking.request);
    return confirmed;
  }
}

const resendLoop = new ResendLoop();

/** Wakes the resend: something was written that may need resending. */
export function considerResend(): void {
  resendLoop.consider();
}

/** Posts every unacked request and owed response now. */
function resendNow(): void {
  resendLoop.now();
}

/** Posts every owed response and unacked request now, and answers once
 * the posts were made. */
export function postOwedNow(): Promise<void> {
  return resendLoop.tickNow();
}

// --- The plain roads ------------------------------------------------------

// A transient store failure does not answer a live call. Retry the
// lookup or the post itself, keeping any request already in flight.
async function withStoreRetry<T>(
  signal: AbortSignal | undefined,
  work: () => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await work();
    } catch (error) {
      if (!storeTrouble(error) || error instanceof CernantoError) throw error;
      await sleepMs(backoffMs(attempt), signal);
    }
  }
}

/** One request from a process without a journal (a tool, the cli
 * through the gateway, a proof, the host job's words): kept in memory,
 * posted and posted again every ten seconds until the response comes,
 * by the post's answer or by the desk. The signal ends the wait. */
interface LiveRequest {
  prepared?: PreparedCall | undefined;
  followReplacement?: boolean;
  readyOnly?: boolean | undefined;
  agentId: string;
  function: string;
  args: unknown;
  callId: string;
  identity?: CallIdentity | undefined;
  signal?: AbortSignal | undefined;
  /** The host the call was named to: the copy of the agent on that
   * host alone takes it. */
  host?: string | undefined;
  /** Told the moment the call is accepted. */
  accepted?: ((call: AcceptedCall) => void) | undefined;
  /** Told the request once, as the copy that took it was posted it: by
   * the first post it acked, else by its answer. */
  taken?: ((sent: RequestSent) => void) | undefined;
  /** The request is for this process's own copy and no other: a request
   * of the world the copy took is run by the copy that read it, under
   * the version whose document it was read by. A leaving copy declines. */
  own?: boolean | undefined;
}

/** This process's own copy as a request names it, when the process is
 * a copy of an agent. */
function ownDestination(): Destination | undefined {
  const { agentId, versionPort, copy, life } = processFacts();
  if (agentId === undefined || versionPort === undefined || copy === undefined) return undefined;
  return {
    service: agentId,
    version: String(versionPort),
    copy,
    ...(life === undefined ? {} : { life }),
  };
}

function liveMessage(
  options: LiveRequest,
  request: string,
  to: Destination,
  wait: boolean,
): RequestSent {
  const identity = options.identity;
  return {
    request,
    parent: 'plain',
    ordinal: 0,
    to,
    ...(options.host === undefined ? {} : { host: options.host }),
    function: options.function,
    args: options.args,
    ...(options.prepared === undefined ? {} : { prepared: options.prepared }),
    ...(wait ? { replyTo: replyInbox() } : {}),
    ...(identity === undefined
      ? {}
      : {
          caller: {
            agentId: identity.agentId,
            callId: identity.callId,
            ...(identity.hostAgentId === undefined ? {} : { hostAgentId: identity.hostAgentId }),
            ...(identity.hostCallId === undefined ? {} : { hostCallId: identity.hostCallId }),
            ...(identity.target === undefined ? {} : { target: identity.target }),
            ...(identity.story === undefined ? {} : { story: identity.story }),
            ...(identity.charge === undefined ? {} : { charge: identity.charge }),
          },
          ...(identity.credentials === undefined || identity.credentials.length === 0
            ? {}
            : { credentials: identity.credentials }),
          ...(identity.bound === undefined ? {} : { bound: identity.bound }),
        }),
    at: wallNowMs(),
  };
}

/** Capture user input before opening the desk or choosing a destination. */
function captured(options: LiveRequest): LiveRequest {
  return {
    ...options,
    args: wireValue(options.args),
    identity: structuredClone(options.identity),
    prepared: structuredClone(options.prepared),
  };
}

// A clean leave before acceptance permits a fresh choice in the same
// life. The destination can change without changing the call id.
async function liveSend(
  options: LiveRequest,
  token: string,
  wait: boolean,
  life?: string,
  except?: string,
): Promise<RequestSent> {
  const to =
    options.own === true
      ? ownDestination()
      : await withStoreRetry(options.signal, () =>
          chooseDestination(options.agentId, {
            host: options.host,
            signal: options.signal,
            readyOnly: options.readyOnly,
            except,
            life,
            request: token,
          }),
        );
  if (!to)
    throw new CernantoError({
      kind: 'terminal',
      message: 'this process is no copy of agent "' + options.agentId + '"',
    });
  const sent = liveMessage(options, callAt(to, token), to, wait);
  unposted.add(sent);
  return sent;
}

export async function wireRequest(input: LiveRequest): Promise<WireReply & { callId: string }> {
  const options = captured(input);
  await openDesk();
  let life: string | undefined;
  let except: string | undefined;
  for (let round = 1; ; round++) {
    const sent = await liveSend(options, options.callId, true, life, except);
    life = sent.to.life;
    const reply = await postAndWait(options, sent);
    if (reply === undefined) continue;
    if (
      options.own === true ||
      !options.followReplacement ||
      options.host !== undefined ||
      !('error' in reply) ||
      reply.error.replaced !== true
    )
      return reply;
    except = copyKey(Number(sent.to.version), sent.to.copy);
    await sleepMs(backoffMs(round), options.signal);
  }
}

async function postAndWait(
  options: LiveRequest,
  sent: RequestSent,
): Promise<(WireReply & { callId: string }) | undefined> {
  const { request } = sent;
  const done = new AbortController();
  const signal =
    options.signal === undefined ? done.signal : AbortSignal.any([options.signal, done.signal]);
  const waiting = awaitResponse(request, signal, sent.to);
  const hearing = tellAcceptance(sent, options.accepted);
  if (options.own === true) ownWaiting.add(request);
  let accepted = false;
  let refused = false;
  const told = (): void => {
    if (accepted || refused) return;
    accepted = true;
    options.taken?.(sent);
  };
  const post = async (): Promise<undefined> => {
    let looked = wallElapsedMs();
    // The posts a host-named call found nobody answering: a connection
    // refused or cut, a timeout. A decline in words (starting, draining,
    // stopped) is the host answering, and counts for none.
    let silent = 0;
    // Whether a copy took the request: told once, of the copy it was
    // posted to then; a refusal is no taking.
    for (let round = 1; ; round += 1) {
      const { posted, end } = await withStoreRetry(signal, () =>
        offer(sent, false, {
          owed: () => desk.waits(request) && !signal.aborted,
          ...(options.own === true ? { only: true } : {}),
        }),
      );
      if (posted.acked) told();
      else if (
        end === undefined &&
        posted.declined === undefined &&
        !(posted.live && posted.retryInMs !== undefined)
      )
        silent += 1;
      if (end !== undefined) {
        if (!posted.acked) refused = true;
        await takeEnd(request, end);
      } else if (!posted.acked && options.host !== undefined && silent >= 5) {
        throw new CernantoError({
          kind: 'target-unavailable',
          message: `the copy of agent "${options.agentId}" on host ${options.host} does not take the call ${options.function}: its host does not answer`,
        });
      } else if (options.own === true) {
        // A leaving copy can no longer take a fresh document call.
        if (
          !accepted &&
          !posted.acked &&
          (posted.declined === 'stopped' || posted.declined === 'draining')
        )
          throw new CernantoError({
            kind: 'retryable',
            message: `this copy of agent "${options.agentId}" is leaving and takes no new call of ${options.function}`,
          });
      } else if (!posted.acked && posted.left === true) {
        if (accepted) throw errorFromRecord(lostDestination(sent));

        return undefined;
      }
      await sleepMs(pauseAfter(posted), signal);
      if (wallElapsedMs() - looked >= LANE_SEEN_MS) {
        looked = wallElapsedMs();
        if (!(await withStoreRetry(signal, () => stillDeployed(options.agentId, sent.to.life))))
          throw errorFromRecord(targetGone(options.agentId));
      }
    }
  };
  try {
    const reply = await Promise.race([waiting.arrived, post()]);
    if (reply === undefined) return undefined;
    told();
    return {
      ...replyOf(reply.outcome),
      version: sent.to.version,
      callId: request,
    };
  } finally {
    done.abort();
    ownWaiting.delete(request);
    hearing();
    waiting.leave();
  }
}

function replyOf(outcome: Outcome): WireReply {
  return 'error' in outcome ? { error: outcome.error } : { result: outcome.result };
}

/** One request nobody waits for, from a process without a journal:
 * posted until a copy acks it. */
export async function wireStart(input: LiveRequest): Promise<string> {
  const options = captured(input);
  let sent = await liveSend(options, options.callId, false);
  for (let round = 1; ; round += 1) {
    const { posted, end } = await withStoreRetry(options.signal, () =>
      offer(sent, false, { owed: () => !options.signal?.aborted }),
    );
    if (end !== undefined) {
      const refused = failureIn(end);
      if (refused !== undefined) throw errorFromRecord(refused);
      // A live sender has no durable retry after it accepts the ack.
      if (posted.acked) posted.confirmPublish?.();
      options.taken?.(sent);
      return sent.request;
    }
    if (!posted.acked && posted.left) {
      sent = await liveSend(options, options.callId, false, sent.to.life);
      continue;
    }
    await sleepMs(pauseAfter(posted), options.signal);
    if (
      round % 10 === 0 &&
      !(await withStoreRetry(options.signal, () => stillDeployed(options.agentId, sent.to.life)))
    )
      throw errorFromRecord(targetGone(options.agentId));
  }
}

/** Tells the host job of a host that something happened to a copy
 * there: one call of its function, named to the host, sent as the
 * seam's entry types it. Answers whether the host job took it. */
export async function tellHostJob<Sends>(
  host: string,
  entry: SeamFunction<Sends, unknown>,
  sends: Sends,
): Promise<boolean> {
  const reply = await wireRequest({
    agentId: entry.agentId,
    function: entry.function,
    args: sends,
    callId: callToken(),
    host,
  });
  return !('error' in reply);
}

/** Tells the controller something it runs a pass for: the `need` of an
 * agent no copy of which takes a call, a copy ready, a copy gone, sent
 * as the seam's entry types it. One post nobody waits for, to a live
 * copy of the controller; answers whether one acked it (none is live at
 * a plane's bring-up). */
export async function tellController<Sends>(
  entry: SeamFunction<Sends, unknown>,
  sends: Sends,
): Promise<boolean> {
  const { function: functionName } = entry;
  const args: unknown = sends;
  // Every live copy of the controller is tried until one acks, this
  // host's first: a copy's record stands live on a host that is gone
  // (stopped, paused) until the plane finds the host so, and a word
  // posted to that copy alone would reach nobody while the live copies
  // wait for it.
  const facts = processFacts();
  const ownHost = facts.holder?.host ?? facts.host;
  const live = (await liveCopies(CONTROLLER_AGENT)).sort((a, b) => {
    const aOwn = a.record.host === ownHost ? 0 : 1;
    const bOwn = b.record.host === ownHost ? 0 : 1;
    return aOwn - bOwn;
  });
  for (const chosen of live) {
    const sent: RequestSent = {
      request: callAt(chosen.destination, callToken()),
      parent: 'plain',
      ordinal: 0,
      to: chosen.destination,
      function: functionName,
      args,
      at: wallNowMs(),
    };
    const answer = await postTo(chosen.address, '/call', chosen.key, chosen.record.epoch, {
      inbox: CONTROLLER_AGENT,
      message: requestMessage(sent),
    });
    if (answer.acked) return true;
  }
  return false;
}

/** When each agent's need was last told to the controller for a post
 * that failed on the way: told at once the first time, and again after
 * a while, so a dead copy or a gone host is found by the call that
 * fails on it and the resends do not storm the controller. */
const needsToldAt = new Map<string, number>();
/** The agents whose need is being told now: one telling at a time. */
const needsTelling = new Set<string>();

/** What a call keeps of its need: the moment its while is counted
 * from, and whether a telling is on its way. */
interface NeedTold {
  at: number;
  telling: boolean;
}

/** THE NEEDS THE CALLS TOLD, by the call's request, the one told
 * longest ago first. A need past its while says what no entry says, so
 * those are dropped as a new one is told, and nothing else keeps the
 * table. */
const needsOfCalls = new Map<string, NeedTold>();

/** THE NEED OF A CALL: the word a call tells the controller when no
 * copy takes it. It finds none live when it chooses its copy; its copy
 * stands and does not serve this moment; or a post
 * reached no copy that took it. The controller can wake a task with
 * no serving copy or check its placement. It looks at the agent's
 * copies, so a dead copy or a host that is gone is found by the call
 * that fails on it. ONE CALL TELLS ONE NEED IN ITS WHILE, WHATEVER IT
 * MET AND WHOEVER POSTS IT (the call that waits for its answer, the
 * resend beside it): told when the call first waits and again every
 * while it still does, never at each of its asks, and never once more
 * because what holds it changed. A POST THAT FAILED IS HELD TO THE
 * AGENT'S OWN WHILE AS WELL (`failedPost`): a host that is gone fails
 * every call to it, and of all those calls one tells the need. THE
 * WHILE COUNTS FROM THE MOMENT THE CONTROLLER TOOK THE NEED: a telling
 * that reached no controller is made again after the short while, at
 * the call's next ask then, one telling at a time. Answers once the
 * telling ended, at once when none is made. */
async function needOfCall(request: string, agentId: string, failedPost = false): Promise<void> {
  request = request.slice(request.lastIndexOf(':') + 1);
  const now = wallElapsedMs();
  const kept = needsOfCalls.get(request);
  if (kept !== undefined && (kept.telling || now - kept.at < NEED_RENEW_MS)) return;
  if (failedPost) {
    const told = needsToldAt.get(agentId);
    if (needsTelling.has(agentId) || (told !== undefined && now - told < NEED_RENEW_MS)) return;
    needsTelling.add(agentId);
  }
  for (const [told, old] of needsOfCalls) {
    if (old.telling || now - old.at < NEED_RENEW_MS) break;
    needsOfCalls.delete(told);
  }
  const need: NeedTold = { at: now, telling: true };
  needsOfCalls.delete(request);
  needsOfCalls.set(request, need);
  try {
    const took = await tellController(SEAM.controller.need, agentOfWholeId(agentId)).catch(
      (error: unknown) => {
        debug(
          '%s: the controller could not be told of the need: %s',
          agentId,
          error instanceof Error ? error.message : String(error),
        );
        return false;
      },
    );
    need.at = needCountedFrom(took);
    if (failedPost) rememberAgent(needsToldAt, agentId, need.at);
  } finally {
    need.telling = false;
    if (failedPost) needsTelling.delete(agentId);
  }
}

/** A wire reply as the caller's error or value. */
export function unwrapReply(reply: WireReply): unknown {
  if ('error' in reply) throw errorFromRecord(reply.error);
  return reply.result;
}

/** Asks a copy to act on a call it holds (a cancellation): a word
 * posted to that copy, answered at this process's call server. The
 * answer is done when the copy says so, and not when the copy does not
 * answer in time. */
export async function control(
  holder: { inbox: string } | undefined,
  request: { operation: 'cancel'; callId: string },
): Promise<{ done: boolean }> {
  if (holder === undefined) return { done: false };
  await openDesk();
  const id = `word:${request.operation}:${request.callId}:${freshUUID().slice(0, 8)}`;
  const waiting = desk.wait(id);
  const timeout = new AbortController();
  try {
    const message: CallMessage = {
      id,
      kind: 'word',
      from: replyInbox(),
      body: request,
    };
    const spelled = spelledAddress(holder.inbox);
    const posted =
      spelled !== undefined
        ? (
            await postTo(spelled.address, '/reply', undefined, undefined, {
              inbox: spelled.inbox,
              message,
            })
          ).acked
        : await postReply(holder.inbox, message);
    if (!posted) {
      waiting.leave();
      return { done: false };
    }
    const arrived = await Promise.race([
      waiting.arrived,
      sleepMs(CONTROL_WAIT_MS, timeout.signal).then(() => undefined),
    ]);
    if (arrived === undefined) {
      waiting.leave();
      return { done: false };
    }
    const said = arrived.outcome;
    return { done: 'result' in said && (said.result as { done?: unknown }).done === true };
  } finally {
    timeout.abort();
  }
}
