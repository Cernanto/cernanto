// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';
import {
  agentSelection,
  DEFAULT_NAMESPACE,
  printedAgent,
  usesLoopModule,
  wholeIdOf,
} from '@cernanto/package-format';

import { currentContextName } from './context.js';
import { commandNamespace, everyNamespace, keptNamespace } from './namespace.js';
import { fail, outputOf, render, timeOfDay } from './output.js';
import type { OutputOptions } from './output.js';
import { resolveAgentSelector } from './deploy/landing.js';
import { ServerClient } from './server-client.js';

// `cernanto ls`: every agent of a namespace, testers, modules and
// interfaces included, one line each, by agent id: its status, its
// resources, the snapshot the plane holds of it and the journal since,
// its call totals with the calls its copies hold now, and its ai
// usage. A focus lists one agent's functions. `-A` lists every
// namespace of the plane at once, each line under its own.

/** A journal's size as the operator reads it: whole bytes and
 * kibibytes, one decimal from mebibytes on until the number has two
 * digits (`884B`, `67Ki`, `2.1Mi`, `12Mi`, `1.3Gi`); `-o json` keeps
 * the exact count. */
export function bytesWord(bytes: number): string {
  const units = ['B', 'Ki', 'Mi', 'Gi', 'Ti'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits =
    unit < 2 || value >= 10 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
  return `${digits}${units[unit] ?? ''}`;
}

/** A count as the operator reads it: whole through 9999, and from ten
 * thousand on its first three digits, the rest rounded into them, with
 * the letter of its thousands, `K`, `M`, `B` or `T` (`9999`, `12.7K`,
 * `148K`, `2.54M`, `1.00B`); `-o json` keeps the exact count. */
export function countWord(count: number): string {
  if (!Number.isFinite(count) || count < 10000) return String(count);
  const whole = Math.round(count);
  // The third digit's power of ten, and the three digits with what
  // follows them rounded in, a half upward; three digits that round to
  // a thousand are the first three of a number one digit longer.
  let power = 2;
  while (whole >= 10 ** (power + 3)) power += 1;
  const unit = 10 ** power;
  const rest = whole % unit;
  let digits = (whole - rest) / unit + (rest * 2 >= unit ? 1 : 0);
  if (digits === 1000) {
    digits = 100;
    power += 1;
  }
  // The letter is the thousands the first digit falls in, the last
  // letter for whatever is larger; `lead` of the digits stand before
  // the point.
  const letters = ['K', 'M', 'B', 'T'];
  const group = Math.min(Math.floor((power + 2) / 3), letters.length);
  const lead = power + 3 - group * 3;
  const text = String(digits);
  const value =
    lead >= 3 ? `${text}${'0'.repeat(lead - 3)}` : `${text.slice(0, lead)}.${text.slice(lead)}`;
  return `${value}${letters[group - 1] ?? ''}`;
}

/** A cost as the operator reads it: four decimals below a dollar, where
 * a call costs a fraction of a cent, and two from a dollar on
 * (`<$0.0001`, `$0.0042`, `$48.89`); `-o json` keeps the exact sum. */
export function costWord(usd: number): string {
  if (usd > 0 && usd < 0.0001) return '<$0.0001';
  const fine = usd.toFixed(4);
  return Number(fine) < 1 ? `$${fine}` : `$${usd.toFixed(2)}`;
}

/** The plane surface ls reads; the gateway client satisfies it. */
export interface LsPlane {
  ls: ServerClient['ls'];
  /** The agents parked on an ask, by their whole ids, for the status
   * column; absent in the proofs. */
  waitingAgents?: ServerClient['waitingAgents'];
  /** The agents' entries, for the type a line shows: a loop agent is a
   * task on the plane, told by the module its entry uses; absent in the
   * proofs. */
  entries?: ServerClient['entries'];
}

/** Renders one workload snapshot, or the selected agent's line with its
 * functions. A module's STATUS is `linked` (it
 * runs inside the agents that use it) and an interface's `contract`,
 * with the plane's note when an implementor is stale; where a line came
 * from is `contract`'s. A focus lists the agents a module runs inside
 * or an interface's implementors after the focused line. */
export async function getLs(
  client: LsPlane,
  options: OutputOptions,
  focus?: {
    agentId?: string;
    prefixes?: string[];
    context?: string;
    /** The namespace the listing is of; `default` when absent. */
    namespace?: string;
    /** Every namespace of the plane at once. */
    all?: boolean;
    /** Whether the listing says its namespace above it: for a namespace
     * other than `default`, and for `default` when the person's context
     * keeps another. */
    says?: boolean;
  },
): Promise<string> {
  const all = focus?.all === true;
  const viewed = focus?.namespace ?? DEFAULT_NAMESPACE;
  const answer = await client.ls(focus?.agentId, {
    all,
    ...(focus?.prefixes?.length ? { prefixes: focus.prefixes } : {}),
  });
  // The lines read by agent id, the table and the json alike, under
  // every namespace at once by namespace first; on a focus
  // the focused line stays first. The wire carries the plane's order.
  const byAgentId = (
    a: { namespace: string; agentId: string },
    b: { namespace: string; agentId: string },
  ): number => {
    if (all && a.namespace !== b.namespace) return a.namespace < b.namespace ? -1 : 1;
    return a.agentId < b.agentId ? -1 : a.agentId > b.agentId ? 1 : 0;
  };
  const body = {
    ...answer,
    agents:
      focus?.agentId === undefined
        ? [...answer.agents].sort(byAgentId)
        : [...answer.agents.slice(0, 1), ...answer.agents.slice(1).sort(byAgentId)],
  };
  if (options.output === 'json') return `${JSON.stringify(body, null, 2)}\n`;
  // The calls: the total observed since the totals began.
  const calls = (total: number | undefined): string =>
    total === undefined ? '-' : countWord(total);
  // The calls active now, as the copies answered for themselves (an
  // agent's own copies, the copies a module is linked into, an
  // interface's implementors'): their sum; the sum with a `+` when a
  // copy did not answer; `?` when none of the copies asked did; `-` on
  // a line the plane sent no such figure for.
  const active = (
    line: { copiesAsked?: number; copiesAnswered?: number },
    sum: number | undefined,
  ): string => {
    if (sum === undefined) return '-';
    const asked = line.copiesAsked ?? 0;
    const answered = line.copiesAnswered ?? asked;
    if (asked > 0 && answered === 0) return '?';
    return answered < asked ? `${countWord(sum)}+` : countWord(sum);
  };
  const ram = (mi: number | undefined): string =>
    mi === undefined ? '-' : `${String(Math.round(mi))}Mi`;
  // SNAPSHOT and JOURNAL in the size word: what a restart loads and
  // what it replays.
  const size = (mi: number | undefined): string =>
    mi === undefined ? '-' : bytesWord(mi * 1048576);
  // An agent parked on an ask says so in its status: the asks come off
  // the plane's listing, best effort.
  const waiting = new Set<string>(
    await Promise.resolve()
      .then(() => client.waitingAgents?.({ all }) ?? [])
      .catch((): string[] => []),
  );
  // A loop agent's line says `loop`: its type on the plane is a task's,
  // and its entry tells it by the module that runs a loop. Best effort:
  // a plane that does not answer its entries shows the plane's own word.
  const loops = new Set<string>(
    await Promise.resolve()
      .then(() => client.entries?.({ all }) ?? [])
      .then((entries) =>
        entries
          .filter((entry) => usesLoopModule(entry.uses))
          .map((entry) => wholeIdOf({ namespace: entry.namespace, agentId: entry.agentId })),
      )
      .catch((): string[] => []),
  );
  const shownType = (line: (typeof body.agents)[number]): string =>
    loops.has(wholeIdOf(line)) ? 'loop' : line.type;
  // The statuses read in one case, lower, whatever the plane's words.
  const status = (line: (typeof body.agents)[number]): string => {
    if (waiting.has(wholeIdOf(line))) return 'waiting for login';
    if (line.type === 'module') return 'linked';
    if (line.type === 'interface') {
      const stale = /(\d+) stale/.exec(line.status);
      return stale === null ? 'contract' : `contract, ${stale[1] ?? ''} stale`;
    }
    return line.status.charAt(0).toLowerCase() + line.status.slice(1);
  };
  const table = render(
    body.agents,
    {
      headers: [
        ...(all ? ['NAMESPACE'] : []),
        'AGENT',
        'TYPE',
        'STATUS',
        'CPU',
        'RAM',
        'SNAPSHOT',
        'JOURNAL',
        'CALLS IN',
        'ACTIVE IN',
        'CALLS OUT',
        'ACTIVE OUT',
        'AI TOKENS',
        'AI COST',
      ],
      rows: body.agents.map((line) => [
        // Every namespace at once: each line under its own, with its id
        // as that namespace writes it. One namespace: an agent of
        // another, which a focus on a platform agent may list, by its
        // whole id.
        ...(all ? [line.namespace, line.agentId] : [printedAgent(line, viewed)]),
        shownType(line),
        status(line),
        line.cpuMillicores === undefined ? '-' : `${String(Math.round(line.cpuMillicores))}m`,
        ram(line.memoryMi),
        size(line.snapshotMi),
        size(line.journalMi),
        calls(line.incomingTotal),
        active(line, line.incomingActive),
        calls(line.outgoingTotal),
        active(line, line.outgoingActive),
        line.inputTokens === undefined || line.outputTokens === undefined
          ? '-'
          : countWord(line.inputTokens + line.outputTokens),
        line.costUsd === undefined ? '-' : costWord(line.costUsd),
      ]),
    },
    options,
  );
  if (options.noHeaders === true) return table;
  // One line above the table: which plane, how many agents, when, and
  // the namespace where the listing says it.
  const where = all ? '   every namespace' : focus?.says === true ? `   namespace ${viewed}` : '';
  const lines = [
    `${focus?.context ?? 'default'} plane${where}   ${String(body.agents.length)} agent${body.agents.length === 1 ? '' : 's'}   ${timeOfDay(body.sampledAt)}`,
    '',
    table.trimEnd(),
  ];
  for (const notice of body.notices) lines.push(notice);
  if (focus?.agentId !== undefined) {
    const line = body.agents[0];
    const others = body.agents.slice(1).map((one) => printedAgent(one, viewed));
    if (line?.type === 'module' && others.length > 0)
      lines.push(`Runs inside: ${others.join(', ')}`);
    if (line?.type === 'interface' && others.length > 0)
      lines.push(`Implemented by: ${others.join(', ')}`);
    if (line?.totalsSince !== undefined)
      lines.push(`Call totals for ${line.agentId} since ${line.totalsSince}.`);
    if (line?.functions !== undefined && line.functions.length > 0)
      lines.push(
        '',
        render(
          line.functions,
          {
            headers: ['FUNCTION'],
            rows: line.functions.map((fn) => [fn.name]),
          },
          {},
        ).trimEnd(),
      );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * `-w`: renders again every interval and prints the rendering when it
 * changed, appending (plain lines, the same on a
 * pipe). Ends when `until` answers true or the process is stopped.
 */
export async function watchRendering(
  renderOnce: () => Promise<string>,
  io: { write: (text: string) => void; intervalMs?: number; until?: () => boolean },
): Promise<void> {
  let last = '';
  for (;;) {
    const text = await renderOnce().catch(
      (error: unknown) => `error: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    if (text !== last) {
      io.write(text);
      last = text;
    }
    if (io.until?.() === true) return;
    await new Promise((resolve) => setTimeout(resolve, io.intervalMs ?? 2000));
  }
}

export function registerLs(program: Command): void {
  program
    .command('ls')
    .argument(
      '[targets...]',
      'give one agent ID to see its functions. End each group with a slash, as in shop/ billing/. Omit targets to list the namespace',
    )
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .option('-w, --watch', 'refresh the list when it changes')
    .description('list agents with their status, CPU, memory, storage, calls, AI tokens and cost')
    .action(
      async (
        targets: string[],
        options: { output?: string; headers?: boolean; watch?: boolean },
      ) => {
        try {
          const { agent, prefixes } = agentSelection(targets);
          const focus =
            agent === undefined ? { prefixes } : { agentId: resolveAgentSelector(agent) };
          const client = new ServerClient();
          const renderOnce = (): Promise<string> =>
            getLs(
              client,
              options.output === 'wide'
                ? { ...outputOf(options), output: 'table' }
                : outputOf(options),
              {
                ...focus,
                context: currentContextName() ?? 'default',
                namespace: commandNamespace(),
                all: everyNamespace(),
                says:
                  commandNamespace() !== DEFAULT_NAMESPACE ||
                  (keptNamespace() ?? DEFAULT_NAMESPACE) !== DEFAULT_NAMESPACE,
              },
            );
          if (options.watch === true) {
            await watchRendering(renderOnce, {
              write: (text) => {
                process.stdout.write(text);
              },
            });
          } else {
            process.stdout.write(await renderOnce());
          }
        } catch (error) {
          fail(error);
        }
      },
    );
}
