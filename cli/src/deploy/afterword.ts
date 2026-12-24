// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { cardOnPlane } from '../card.js';
import type { CardPlane, PlaneAddress } from '../card.js';
import { cardText } from '../card-view.js';
import type { PlaneCompileResponse, ShipEntryWire } from '../gateway/types.gen.js';
import { carriersByComposition } from '../listing.js';
import { commandShell, shownPath } from '../output.js';
import { pasted } from '../namespace.js';

// What comes after the compile or the landing: the failures in full, the
// ship of the entries, the wait for the plane to serve them, and what to
// do next for every type of agent, so nobody opens another verb to
// learn the next command. An agent's card is the one `contract`
// prints, gathered by the card module off the plane.

/**
 * The afterword under a compile, for what the table has no room for: a
 * failed agent prints its whole reason (the table shows FAILED and the
 * first line of it). The source issues are diagnostics and print in the
 * summary the verb ends on. An all-green compile has no afterword.
 */
export function formatReport(report: {
  status: string;
  issues: {
    code: string;
    severity?: string | undefined;
    agentId: string;
    message: string;
    line?: number | undefined;
    hint?: string | undefined;
  }[];
  agents: {
    agentId: string;
    status: string;
    detail?: string | undefined;
  }[];
}): string {
  const lines: string[] = [];
  for (const agent of report.agents) {
    if (agent.status !== 'failed') continue;
    lines.push(`${agent.agentId}: FAILED`);
    for (const line of (agent.detail ?? '').split('\n')) {
      if (line.trim() === '') continue;
      lines.push(`  ${line}`);
    }
  }
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`;
}

/**
 * The packages a compile wrote back beside their sources, as the terminal
 * says them: the log names each with its digest and ends with the
 * reminder; the quiet form names each without, and for one package
 * puts the reminder on its line (`wrote ops/.cern/greeter.cern; commit
 * it with its source`).
 *
 * @param written - The packages written, each by path and digest.
 * @param log - The log form (the default); false, the quiet form.
 * @param reminder - The words for one package (`commit it with its source`); none when empty.
 * @returns The lines, with their newlines; empty when nothing was written.
 * @example
 * writtenLines(written, false, 'commit it with its source');
 */
export function writtenLines(
  written: { path: string; digest: string }[],
  log: boolean,
  reminder: string,
): string {
  if (written.length === 0) return '';
  const plural = reminder.replace('it with its source', 'the packages with their sources');
  if (log) {
    return `${written.map((entry) => `wrote ${shownPath(entry.path)} (${entry.digest.slice(0, 19)}...)\n`).join('')}${plural === '' ? '' : `${plural}\n`}`;
  }
  if (written.length === 1) {
    return `wrote ${shownPath(written[0]?.path ?? '')}${reminder === '' ? '' : `; ${reminder}`}\n`;
  }
  return `${written.map((entry) => `wrote ${shownPath(entry.path)}\n`).join('')}${reminder === '' ? '' : `${plural}\n`}`;
}

/** What a freshly deployed worker is about to do, and the commands to
 * paste: the plane starts its program once its version serves (a
 * run can last weeks, so the deploy returns at once); `trace -f`
 * follows it live, `trace <agent>` reads its latest run, `stop` and
 * `start` are the operator's hands on it. */
export function workerNextStep(agent: { agentId: string }): string {
  return `follow ${agent.agentId} live: ${pasted('trace', `${agent.agentId} -f`, agent.agentId)}`;
}

/** The plane surface shipping needs; the gateway client satisfies it,
 * tests fake it. The cards read it as every card reads a plane. */
export interface ShipPlane extends CardPlane {
  /** The plane's entries as shipped, each with how many of its runs are
   * in flight. */
  entries(): Promise<(ShipEntryWire & { running?: number })[]>;
  /** The plane's versions with their compositions. */
  versions?(): Promise<VersionView[]>;
  /** One agent as the plane describes it: the contract its card renders. */
  describe?(agentId: string): Promise<{ contract?: string }>;
}

/** One version's line as the plane reports it: the agent it serves,
 * the package it runs, its phase, what it composes and its pinned
 * work. */
export interface VersionView {
  agentId?: string;
  version: number;
  status: string;
  digest?: string;
  composition?: Record<string, string>;
  inFlight?: number;
}

/** What a deploy's ending is written with. */
export interface EndingOptions {
  write: (line: string) => void;
  /** False keeps the cards off: the json output path. */
  card?: boolean;
  /** The terminal's default form: a module's deployed line without its
   * digest, and no deployed line for an agent that ends on its card or
   * its next steps, which say it. Off, every deployed line with its
   * digest (the log). */
  quiet?: boolean;
  /** The tests each compiled agent passed, by id, for its card's head
   * (`verified live in 42s, 3 tests`). */
  tests?: Record<string, number>;
  /** The deploy follows its workers' runs live, in place of their
   * next-step blocks. */
  follow?: boolean;
  /** Where the plane is reached and the namespace deployed into, for
   * the two addresses each card says. */
  address?: PlaneAddress;
}

/**
 * How one deployed agent ends, compiled or landed. A worker ends on its
 * next steps, since the plane starts its program and the run is
 * watched through its trace. A module ends on the line above it. Every
 * other agent ends on its card: the rendering `cernanto contract`
 * gives, read off the entry as shipped and the plane's agents beside it (the
 * contract the entry carries, else the one the plane describes; the
 * relations), its head the deploy's own: `deployed`, and the compile's
 * time and tests. An agent whose contract nobody can say has no card.
 */
async function writeEnding(
  plane: ShipPlane,
  entry: ShipEntryWire,
  options: EndingOptions,
  entries: ShipEntryWire[],
  took?: number,
): Promise<boolean> {
  if (entry.type === 'module') return false;
  if (entry.type === 'worker') {
    if (options.follow !== true) options.write(`${workerNextStep(entry)}\n`);
    return options.follow !== true;
  }
  if (options.card === false) return false;
  const card = await cardOnPlane(plane, entry.agentId, {
    known: { entry },
    entries,
    afterDeploy: true,
    shell: commandShell(),
    ...(options.address === undefined ? {} : { address: options.address }),
  });
  if (card === undefined) return false;
  options.write(
    `\n${cardText({
      ...card,
      ...(took === undefined ? {} : { took }),
      ...(took === undefined || options.tests?.[entry.agentId] === undefined
        ? {}
        : { tests: options.tests[entry.agentId] }),
    })}\n`,
  );
  return true;
}

/**
 * The afterword of a deploy, one for everything it shipped. A compile
 * answers the agents it shipped inside the plane and waited for
 * (`shipped`); an agent that landed as it was is shipped as well, and
 * is read as the plane holds it. What is left is to say where each
 * agent went, what a module recomposed, how each agent ends and the
 * warnings a deploy earns, the dependency and breaking-contract ones
 * rendered from the plane's view. Answers how many agents the deploy
 * shipped and how many more the compile reported without shipping them.
 */
export async function afterShip(
  plane: ShipPlane,
  response: Pick<PlaneCompileResponse, 'agents' | 'entries' | 'shipped'> & {
    /** The agents that landed as they were, by id. */
    landed?: string[];
  },
  options: EndingOptions,
): Promise<{ shipped: number; linkedOnly: number }> {
  const { write } = options;
  const compiled = response.entries;
  const shippedIds = new Set(compiled.map((entry) => entry.agentId));
  let linkedOnly = 0;
  for (const agent of response.agents) {
    if (agent.status !== 'compiled' && agent.status !== 'current') continue;
    if (shippedIds.has(agent.agentId)) continue;
    linkedOnly += 1;
    // A current dependency was deployed as is, and the log said so; an
    // agent whose tests wait for a person ships nothing until they ran;
    // any other compiled agent without an entry of its own is a module
    // composed into its consumers.
    if (agent.status !== 'compiled') continue;
    if (agent.verification === 'waiting') {
      write(
        `${agent.agentId} is not deployed: its tests wait for you; give what they wait for and deploy again\n`,
      );
      continue;
    }
    write(`prepared module ${agent.agentId}: rides inside its consumers\n`);
  }
  const landed = [...new Set(response.landed ?? [])].filter((agentId) => !shippedIds.has(agentId));
  const shipped = compiled.length + landed.length;
  if (shipped === 0) return { shipped, linkedOnly };
  // The plane waited for the shipped agents' newer versions; when
  // its patience ran out first, say so and where to look.
  if (response.shipped !== undefined && !response.shipped.converged) {
    for (const note of response.shipped.notes) write(`${note}\n`);
    write(`warning: the plane has not converged yet; watch it with: ${pasted('ls')}\n`);
  }
  const deployedEntries: ShipEntryWire[] = await plane.entries().catch((): ShipEntryWire[] => []);
  // The agents this deploy shipped, the landed ones first, as they
  // happened: a landed agent is read as the plane holds it.
  const shippedEntries: ShipEntryWire[] = [
    ...landed.flatMap((agentId) => deployedEntries.filter((entry) => entry.agentId === agentId)),
    ...compiled,
  ];
  const digests: Record<string, string> = Object.fromEntries(
    shippedEntries.map((entry) => [entry.agentId, entry.digest]),
  );
  // A module's carriers are read from the plane: every version whose
  // composition carries it (a carrier two hops up, through a module in
  // between, composes it all the same), plus the entries that name it or
  // an interface it implements and have no version yet.
  const composing =
    plane.versions === undefined
      ? new Map<string, string[]>()
      : carriersByComposition(await plane.versions().catch(() => []));
  const known = new Map<string, ShipEntryWire>();
  for (const entry of deployedEntries) known.set(entry.agentId, entry);
  for (const entry of shippedEntries) known.set(entry.agentId, entry);
  const knownEntries = [...known.values()];
  // The deploy's modules share one wait for their carriers.
  const recomposedBy = Date.now() + RECOMPOSITION_PATIENCE_MS;
  for (const entry of shippedEntries) {
    if (entry.type !== 'module') continue;
    const digest = digests[entry.agentId] ?? entry.digest;
    const carriers = carriersOf(
      knownEntries.filter((candidate) => candidate.agentId !== entry.agentId),
      entry,
      composing,
    );
    // The plane already holds the entry: a first deploy shows the entry
    // with no version composing it yet, a redeploy one on the old
    // bytes.
    const fresh = !composing.has(entry.agentId);
    const composedWord = fresh ? 'composed' : 'recomposed';
    const recomposed = await awaitRecomposition(
      plane,
      entry.agentId,
      digest,
      carriers,
      recomposedBy,
    );
    const composition =
      carriers.length === 0
        ? 'composed into nothing yet'
        : recomposed
          ? `${composedWord} into ${carriers.join(', ')}`
          : `${fresh ? 'composing' : 'recomposing'} ${carriers.join(', ')}; watch it with: ${pasted('contract', entry.agentId, entry.agentId)}`;
    // The quiet form says it as top does: a module is linked into the
    // agents that use it.
    const linked =
      carriers.length === 0
        ? 'linked into nothing yet'
        : recomposed
          ? `linked into ${carriers.join(', ')}`
          : `linking into ${carriers.join(', ')}; watch it with: ${pasted('contract', entry.agentId, entry.agentId)}`;
    write(
      options.quiet === true
        ? `deployed ${entry.agentId}, ${linked}\n`
        : `deployed ${entry.agentId}: ${digest}   ${composition}\n`,
    );
  }
  for (const entry of shippedEntries) {
    if (entry.type === 'module') continue;
    const digest = digests[entry.agentId];
    // A compiled agent's card says how long its compile took; a landed one
    // says when it was verified.
    const took = response.agents.find((agent) => agent.agentId === entry.agentId)?.durationMs;
    if (options.quiet !== true || options.card === false) {
      write(`deployed ${entry.agentId}${digest === undefined ? '' : `: ${digest}`}\n`);
      await writeEnding(plane, entry, options, deployedEntries, took);
      continue;
    }
    // The quiet form: the card or the next steps say the agent is
    // deployed, and an agent with neither ends on its deployed line,
    // without the digest; the line with the digest is the log's.
    const ended = await writeEnding(plane, entry, options, deployedEntries, took);
    if (!ended) write(`deployed ${entry.agentId}\n`);
  }

  const entries: { agentId: string; uses?: string[] }[] = await plane.entries().catch(() => []);
  for (const entry of shippedEntries) {
    for (const use of entry.uses) {
      // The platform's own agents come with the plane, so a use of one
      // counts as deployed.
      if (use.startsWith('platform/') || use.startsWith('cernanto/')) continue;
      if (!entries.some((deployed) => deployed.agentId === use)) {
        write(`warning: ${entry.agentId} uses ${use}, which is not deployed\n`);
      }
    }
  }
  // The differ proved this deploy broke the wire contract; the plane's agents
  // view names the consumers whose calls in flight may fail on their
  // next call into it. The deploy prints it as a warning.
  const breaking = response.agents
    .filter((agent) => agent.contractChange === 'breaking' && shippedIds.has(agent.agentId))
    .map((agent) => agent.agentId);
  for (const agentId of breaking) {
    const consumers = entries
      .filter((entry) => entry.uses?.includes(agentId) ?? false)
      .map((entry) => entry.agentId);
    if (consumers.length === 0) continue;
    const inFlight = await liveConsumers(plane, consumers);
    if (inFlight.total > 0) {
      write(
        `warning: ${String(inFlight.total)} calls in flight across ${inFlight.names.join(', ')} may fail on their next call to ${agentId}; let them drain first or expect clean contract-violation failures\n`,
      );
    }
  }
  return { shipped, linkedOnly };
}

/** The entries a module's entry will be composed into: every agent whose
 * newest version composes it today (a carrier any number of hops
 * up), and every entry with a version whose uses reach it through
 * the modules' entries between them (walked over the entries' own uses) or
 * grant an interface it implements (the plane composes an implementor
 * into every consumer of its interface). */
function carriersOf(
  deployedEntries: ShipEntryWire[],
  module: ShipEntryWire,
  composing: ReadonlyMap<string, string[]> = new Map(),
): string[] {
  const implemented = new Set((module.implements ?? []).map((entry) => entry.id));
  const byId = new Map(deployedEntries.map((entry) => [entry.agentId, entry]));
  // The module ids an entry's uses reach, hop by hop through modules' entries.
  const reaches = (entry: ShipEntryWire): Set<string> => {
    const seen = new Set<string>();
    const queue = [...entry.uses];
    while (queue.length > 0) {
      const id = queue.shift();
      if (id === undefined || seen.has(id)) continue;
      seen.add(id);
      const next = byId.get(id);
      if (next?.type === 'module') queue.push(...next.uses);
    }
    return seen;
  };
  const named = deployedEntries
    .filter((entry) => {
      if (
        entry.agentId === module.agentId ||
        entry.type === 'module' ||
        entry.type === 'interface'
      ) {
        return false;
      }
      const reached = reaches(entry);
      return reached.has(module.agentId) || [...reached].some((used) => implemented.has(used));
    })
    .map((entry) => entry.agentId);
  return [
    ...new Set([
      ...named,
      ...(composing.get(module.agentId) ?? []).filter((id) => id !== module.agentId),
    ]),
  ].sort();
}

/** How long a deploy waits for its modules' carriers to compose them. */
const RECOMPOSITION_PATIENCE_MS = 120_000;

/** Waits until every named carrier's newest version is active and
 * composes the module at the shipped digest. Bounded by the deadline:
 * a plane pacing many recompositions surfaces as a message. */
async function awaitRecomposition(
  plane: ShipPlane,
  moduleId: string,
  digest: string,
  carriers: string[],
  deadline: number,
): Promise<boolean> {
  if (carriers.length === 0 || plane.versions === undefined) return carriers.length === 0;
  for (;;) {
    const versions = await plane.versions().catch(() => []);
    const done = carriers.every((carrier) => {
      const newest = versions
        .filter((version) => version.agentId === carrier)
        .sort((a, b) => b.version - a.version)[0];
      return (
        newest !== undefined &&
        newest.status === 'active' &&
        newest.composition?.[moduleId] === digest
      );
    });
    if (done) return true;
    if (Date.now() > deadline) return false;
    await new Promise((resolvePoll) => setTimeout(resolvePoll, 1000));
  }
}

async function liveConsumers(
  plane: ShipPlane,
  affected: string[],
): Promise<{ total: number; names: string[] }> {
  try {
    const entries = await plane.entries();
    const inFlight = (entry: { running?: number }): number => entry.running ?? 0;
    const exposed = entries.filter(
      (entry) => affected.includes(entry.agentId) && inFlight(entry) > 0,
    );
    return {
      total: exposed.reduce((sum, entry) => sum + inFlight(entry), 0),
      names: exposed.map((entry) => entry.agentId),
    };
  } catch {
    // A plane that cannot answer live counts still deployed fine.
    return { total: 0, names: [] };
  }
}
