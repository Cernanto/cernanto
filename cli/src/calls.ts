// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type { Command } from 'commander';
import { DEFAULT_NAMESPACE, printedAgent } from '@cernanto/package-format';

import { resolveAgentSelector } from './deploy/landing.js';
import type { CallSummary, TraceRecord } from './gateway/types.gen.js';
import { dateTime, elapsed, fail, outputOf, render, spokenFunction } from './output.js';
import type { OutputOptions } from './output.js';
import { commandNamespace, everyNamespace } from './namespace.js';
import { ServerClient } from './server-client.js';
import { offSinceWords, offWords, tracesOff } from './traces.js';
import type { TracesClient } from './traces.js';

// `cernanto calls [agent-id]`: the recent calls, newest first, a
// namespace's or one agent's, and with `-A` the whole plane's, each as
// an author reads it: the function as
// the card names it, the input in one line, the answer (or the error,
// or `running`) in one line, when, how long, and last the call's id for
// `trace <call-id>` and `cancel <call-id>`.

/** The widest a one-line input or answer reads in the table. */
const ONE_LINE = 60;

/** A value in one line: a string bare, a number or a boolean as it is,
 * an object as `key: value` pairs, anything else as compact JSON; cut
 * to the table's width. */
export function oneLine(value: unknown): string {
  const compact = (one: unknown): string =>
    typeof one === 'string' ? one : one === undefined ? '' : JSON.stringify(one);
  const text =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.entries(value as Record<string, unknown>)
          .map(([key, one]) => `${key}: ${compact(one)}`)
          .join(', ')
      : compact(value);
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > ONE_LINE ? `${flat.slice(0, ONE_LINE - 1)}\u2026` : flat;
}

/** What a call's records say of its input and its answer: the input of
 * its function's begin, the output of its last function record, and
 * whether a function record was there at all (a call whose records are
 * beyond the traces' retention has neither). */
export interface CallStory {
  input?: unknown;
  output?: unknown;
  answered: boolean;
  /** The calls this call made, by their begins. */
  callsOut: number;
}

export function storyOf(records: TraceRecord[]): CallStory {
  const story: CallStory = { answered: false, callsOut: 0 };
  for (const record of records) {
    if (record.kind === 'begin' && record.of === 'function' && 'input' in record) {
      story.input = record.input;
    }
    if (record.kind === 'begin' && record.of === 'call') story.callsOut += 1;
    if (record.kind === 'function') {
      story.answered = true;
      if ('output' in record) story.output = record.output;
    }
  }
  return story;
}

/** How long a call took, in the table's words: milliseconds under a
 * second, then the elapsed form; a call still running says how long
 * so far. */
function took(call: CallSummary, now: number): string {
  if (call.status === 'running') {
    const began = Date.parse(call.at);
    return Number.isFinite(began) ? `${elapsed(Math.max(0, now - began))} so far` : 'so far';
  }
  return call.durationMs < 1000 ? `${String(call.durationMs)}ms` : elapsed(call.durationMs);
}

function answerOf(call: CallSummary, story: { output?: unknown; answered: boolean }): string {
  if (call.status === 'running') return 'running';
  if (call.status === 'error') return oneLine(`error: ${call.error ?? ''}`);
  if (!story.answered) return '-';
  return story.output === undefined ? 'Done' : oneLine(story.output);
}

export async function getCalls(
  client: Pick<ServerClient, 'calls' | 'call'> & Partial<Pick<TracesClient, 'ls'>>,
  filter: { agent?: string; limit?: number },
  options: OutputOptions,
  now: () => number = Date.now,
  /** Where a line about the read goes, beside the table. */
  note: (line: string) => void = () => undefined,
  /** The namespace the calls are listed in, and whether every
   * namespace of the plane is listed at once. */
  of: { namespace?: string; all?: boolean } = {},
): Promise<string> {
  const all = of.all === true;
  const viewed = of.namespace ?? DEFAULT_NAMESPACE;
  // An agent whose traces are off stores no call: a reader who asked for
  // its calls is told so, with the way to turn them on, whether the read
  // brought none or the ones stored before.
  const { ls } = client;
  const agent = filter.agent;
  const [calls, off] = await Promise.all([
    client.calls(filter, { all }),
    agent === undefined || ls === undefined
      ? Promise.resolve(false)
      : tracesOff({ ls: (one) => ls.call(client, one) }, agent),
  ]);
  if (off && agent !== undefined) {
    note(`${calls.length === 0 ? offWords(agent) : offSinceWords(agent)}\n`);
  }
  // Each call's input and answer come off its own records, read side by
  // side; a call that cannot be read shows neither.
  const stories = await Promise.all(
    calls.map(async (call) => {
      try {
        return storyOf((await client.call(call.callId)).records);
      } catch {
        return { answered: false, callsOut: 0 };
      }
    }),
  );
  const told = calls.map((call, index) => ({
    ...call,
    ...(stories[index]?.input === undefined ? {} : { input: stories[index].input }),
    ...(stories[index]?.output === undefined ? {} : { answer: stories[index].output }),
    ...(stories[index] === undefined
      ? {}
      : {
          callsOut: stories[index].callsOut,
        }),
  }));
  const oneAgent = filter.agent !== undefined;
  return render(
    told,
    {
      headers: [
        ...(all ? ['NAMESPACE'] : []),
        'FUNCTION',
        ...(oneAgent ? [] : ['AGENT']),
        'INPUT',
        'ANSWER',
        'AT',
        'TOOK',
        'CALLS OUT',
        'CALL',
      ],
      rows: calls.map((call, index) => [
        ...(all ? [call.namespace] : []),
        spokenFunction(call.function),
        ...(oneAgent ? [] : [all ? call.agentId : printedAgent(call, viewed)]),
        stories[index]?.input === undefined ? '-' : oneLine(stories[index].input),
        answerOf(call, stories[index] ?? { answered: false }),
        dateTime(call.at),
        took(call, now()),
        String(stories[index]?.callsOut ?? 0),
        call.callId,
      ]),
    },
    options,
  );
}

export function registerCalls(program: Command): void {
  program
    .command('calls')
    .argument(
      '[agent-id]',
      'limit the list to this agent. Omit it to see calls across the namespace',
    )
    .option('--limit <n>', 'how many calls to list', '20')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description('list recent calls for a namespace or agent, newest first')
    .action(
      async (
        agentId: string | undefined,
        options: { limit: string; output?: string; headers?: boolean },
      ) => {
        try {
          process.stdout.write(
            await getCalls(
              new ServerClient(),
              {
                limit: Number(options.limit),
                ...(agentId === undefined ? {} : { agent: resolveAgentSelector(agentId) }),
              },
              outputOf(options),
              Date.now,
              // Beside the table, on the other stream: a script that
              // reads the table reads the table alone.
              (line) => process.stderr.write(line),
              { namespace: commandNamespace(), all: everyNamespace() },
            ),
          );
        } catch (error) {
          fail(error);
        }
      },
    );
}
