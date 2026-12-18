// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { Command } from 'commander';
import {
  argsOf,
  argumentsWithFiles,
  callArguments,
  callBodyBytes,
  callOverBound,
  withRemoteFiles,
  fileURL,
  givenFile,
} from '@cernanto/package-format';
import type { ContractRead, FileSource, GivenFile } from '@cernanto/package-format';

import { answerOnScreen, watchAsks } from './asks.js';
import { currentPlane } from './gateway-client.js';
import { resolveAgentSelector } from './deploy/landing.js';
import { functionParameters } from './card-view.js';
import type { TraceRecord } from './gateway/types.gen.js';
import { asRefusedCall, fail, interactive, outputOf } from './output.js';
import type { OutputOptions } from './output.js';
import { ServerClient, callOfRequest, recordKeyOf } from './server-client.js';
import type { CallBeside } from './server-client.js';
import { terminalIo } from './terminal.js';
import type { ConnectIo } from './terminal.js';
import type { Plane } from './gateway-client.js';
import { pasted } from './namespace.js';

// `cernanto call <agent> <function> [key=value ...]`: one call of an
// exported function, narrated as it runs on a terminal (what `trace
// -f` shows), then its result. The arguments are `key=value` pairs
// the httpie way (`name=Ada` a string, `count:=3` raw JSON), one whole
// document under `--args`, or one read from a file by `--from`. A file
// is given to a place by an option of its own (`--file place=path`
// and the readings it names), never by a mark inside a value, so a
// value is always the text it says. A module's function is called
// where the module runs: inside the agent `--in` names, one of those
// that link it, or with no `--in` in the module started by itself. The
// plane judges both, and its refusal is printed as it is.

// The reading of a call's arguments is the client kit's, where the web
// UI reads a notebook's cell by it too; it is handed on from here to
// whoever imports it of the verb.
export { argsOf, argumentsWithFiles, callArguments, callBodyBytes, givenFile };
export type { ContractRead, FileSource, GivenFile };

/** The machine's own files: a path is read from the folder the command
 * runs in. */
export const machineFiles: FileSource = {
  sizeOf: (path) => {
    try {
      const stat = statSync(path);
      return stat.isDirectory() ? 'folder' : stat.size;
    } catch {
      return undefined;
    }
  },
  read: (path) => readFileSync(path),
  stdin: () => readFileSync(0),
  home: homedir(),
  join,
};

/** Download an explicit CLI input, independently of any plane credentials. */
export async function downloadFile(input: URL, request: typeof fetch = fetch): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(30_000);
  let url = input;
  const limit = 64 * 1024 * 1024;
  for (let hop = 0; hop <= 5; hop++) {
    const response = await request(url, { signal, redirect: 'manual', credentials: 'omit' });
    const location = response.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      await response.body?.cancel();
      const next = fileURL(new URL(location, url).href);
      if (!next || (url.protocol === 'https:' && next.protocol !== 'https:'))
        throw new Error('Unsafe file redirect.');
      url = next;
      continue;
    }
    if (!response.ok || Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel();
      throw new Error(
        response.ok
          ? 'A remote file exceeds 64 MiB.'
          : `Cannot download file from ${url.host} (HTTP ${String(response.status)}).`,
      );
    }
    const parts: Uint8Array[] = [];
    let size = 0;
    if (response.body)
      for await (const part of response.body as AsyncIterable<Uint8Array>) {
        size += part.byteLength;
        if (size > limit) throw new Error('A remote file exceeds 64 MiB.');
        parts.push(part);
      }
    return Buffer.concat(parts, size);
  }
  throw new Error('Too many redirects downloading the file.');
}

/** The parameters of the function, read from the agent's recorded
 * contract through the gateway, the function being one of those the
 * plane lists for the agent, and the contract's sha256 hex, which the
 * call then names: the plane refuses a call whose arguments were read
 * against a contract the agent no longer fits. Nothing of either when
 * the plane cannot say (the agent is not deployed, or carries no
 * contract), so the arguments are read the plain way and the call
 * itself answers. */
export async function contractOfCall(
  client: Pick<ServerClient, 'describe'>,
  agentId: string,
  fn: string,
): Promise<ContractRead> {
  try {
    const described = await client.describe(agentId);
    if (described.contract === undefined) return {};
    const parameters = functionParameters(described.contract, fn, described.agent.functions);
    return {
      ...(parameters === undefined ? {} : { parameters }),
      contractHash: createHash('sha256').update(described.contract).digest('hex'),
    };
  } catch {
    return {};
  }
}

/** What a call names beside its arguments: for a module's function,
 * the agent to run it inside; and the contract the arguments were read
 * against. */
function besideOf(input: CallBeside): CallBeside {
  return {
    ...(input.in === undefined ? {} : { in: input.in }),
    ...(input.contractHash === undefined ? {} : { contractHash: input.contractHash }),
  };
}

/** One call as the verb makes it. */
type CallInput = { agentId: string; function: string; args: unknown } & CallBeside;

/** The line a call prints when it started the module by itself, as the
 * plane said it did: the agent that now runs it, and how that ends.
 * @param standaloneId - The module's standalone agent, as the plane named it.
 * @returns The line, ended.
 * @example startedAloneWords('billing/price-book-standalone');
 */
export function startedAloneWords(standaloneId: string): string {
  return `started by itself as ${standaloneId}; it parks when idle, and this ends it: ${pasted('delete', standaloneId, standaloneId)}\n`;
}

export async function callAgent(
  client: Pick<ServerClient, 'callAgent'>,
  input: CallInput,
  options: OutputOptions,
  /** Where a word beside the answer goes: the answer alone is the output. */
  said: (text: string) => void = (text) => {
    process.stderr.write(text);
  },
): Promise<string> {
  const result = await client
    .callAgent(input.agentId, input.function, input.args, {
      ...besideOf(input),
      onStarted: (standaloneId) => {
        said(startedAloneWords(standaloneId));
      },
    })
    .catch((error: unknown) => {
      throw asRefusedCall(
        error,
        input.agentId,
        input.function,
        pasted('contract', input.agentId, input.agentId),
        pasted('ls', '', input.agentId),
      );
    });
  return resultText(result, options.output === 'json');
}

/** The result line of a call: its answer as json, or nothing at all
 * for a call that answers nothing (a function declared to return
 * void answers `undefined`, which is no text). */
function resultText(result: unknown, pretty: boolean): string {
  if (result === undefined) return '';
  return `${JSON.stringify(result, null, pretty ? 2 : 0)}\n`;
}

/** The answer for a terminal whose call was told without its reply
 * record: a reply line without a time, then the value as json under it,
 * whole; `Done` for a call that answers nothing. The reply record
 * itself, when it comes, reads in the conversation's own words,
 * rendered on the plane. */
export function answerText(result: unknown): string {
  const text =
    result === undefined
      ? 'Done'
      : typeof result === 'string'
        ? result
        : JSON.stringify(result, null, 2);
  const body = text.split('\n').map((line) => `            ${line}`);
  return `          → reply\n${body.join('\n')}\n`;
}

/**
 * Calls a function and narrates the run while it goes. The one that
 * makes a call is the one that follows it: the plane makes the call,
 * names it once a copy took it, and tells each of its records as the
 * copy makes them, joined with what the store holds, then the answer.
 * Each record is written once, by its key, in the lines the plane
 * rendered it as (the trace view's live reading); a request that ran
 * again and ended again shows each end.
 */
export async function callAgentWatched(
  client: Pick<ServerClient, 'callAgentStream'>,
  input: CallInput,
  options: {
    details?: boolean;
    debug?: boolean;
    write: (text: string) => void;
    /** Answers the asks the run parks on, in this terminal: the log
     * holds while the operator types. Absent, the run's asks stay for
     * `cernanto auth login`. */
    asks?: { plane: Plane; io: ConnectIo };
  },
): Promise<{ result: unknown; callId?: string; replied: boolean }> {
  const shown = new Set<string>();
  // The calls this request runs, each by its call's id before a link's
  // mark: the records name their requests, and a sign-in asked in the
  // middle of a call names the call by the language's id, which the
  // request's id is turned into before the two are matched.
  const followed = new Set<string>();
  const rootOf = (id: string): string => {
    const call = callOfRequest(id);
    return call.split('~')[0] ?? call;
  };
  let request: string | undefined;
  let replied = false;
  // The asks watched: the called agent's own, and any raised under a
  // call of this request (a dependency's, a linked module's).
  let held: string[] | undefined;
  const write = (text: string): void => {
    if (held !== undefined) held.push(text);
    else options.write(text);
  };
  const attached = options.asks;
  const asks =
    attached === undefined
      ? undefined
      : watchAsks({
          plane: attached.plane,
          accepts: (ask) => ask.agent === input.agentId || followed.has(rootOf(ask.callId)),
          answer: async (ask) => {
            held = [];
            try {
              await answerOnScreen(attached.plane, attached.io, ask);
            } catch (error) {
              held.push(
                `login failed: ${error instanceof Error ? error.message : String(error)}; run: ${pasted('auth login', `${ask.agent} ${ask.name}`, ask.agent)}\n`,
              );
            }
            const flush = held;
            held = undefined;
            for (const text of flush) options.write(text);
          },
        });
  // A record is written once, by its telling key; the call's own
  // successful end is its reply, after which the answer needs no line
  // of its own.
  const show = (record: TraceRecord, lines: string[] | undefined): void => {
    followed.add(rootOf(record.callId));
    const key = recordKeyOf(record);
    if (shown.has(key)) return;
    shown.add(key);
    if (lines !== undefined && lines.length > 0) write(`${lines.join('\n')}\n`);
    if (record.kind === 'function' && record.error === undefined && record.callId === request)
      replied = true;
  };
  try {
    const answer = await client
      .callAgentStream(input.agentId, input.function, input.args, {
        view: 'live',
        details: options.details === true,
        debug: options.debug === true,
        ...besideOf(input),
        onStarted: (standaloneId) => {
          write(startedAloneWords(standaloneId));
        },
        onAccepted: (callId) => {
          request = callId;
          followed.add(rootOf(callId));
        },
        onRecord: show,
      })
      .catch((error: unknown) => {
        throw asRefusedCall(
          error,
          input.agentId,
          input.function,
          pasted('contract', input.agentId, input.agentId),
          pasted('ls', '', input.agentId),
        );
      });
    return { ...answer, replied };
  } finally {
    asks?.stop();
    await asks?.settled();
  }
}

export function registerCall(program: Command): void {
  // The file options in the order they were written: a later one sets
  // its place inside what an earlier one gave.
  const files: string[] = [];
  const command = program
    .command('call')
    .argument('<agent-id>')
    .argument('<function>')
    .argument(
      '[args...]',
      'key=value pairs naming the arguments, each read by its declared type (key:=<json> for a list or a record), or the values in order',
    )
    .option(
      '--args <json>',
      'the arguments as one json document: a record naming them, or a list of them in order',
    )
    .option(
      '--from <path-or-url>',
      'the arguments as one json document read from a file or an HTTP(S) URL, - for standard input: a record naming them, or a list of them in order',
    );
  command.option(
    '--file <place=path-or-url>',
    'read a file or an HTTP(S) URL as the declared argument type, including attachments. Use dotted paths for fields and list items. Repeat for more files.',
    (text: string) => {
      files.push(text);
      return text;
    },
  );
  command
    .option(
      '--in <agent-id>',
      "for a module's function: the agent to run it inside, one of those that link the module (none: the module by itself, which the call starts when it is not started)",
    )
    .option('-o, --output <format>', 'compact or json')
    .option('-q, --quiet', 'print the result only, without the call as it goes')
    .option('-d, --details', 'expand the details of the call as it goes')
    .option('--debug', "include the agent's own debug lines")
    .description("call one of an agent's functions and watch the call; then its answer")
    .action(
      async (
        agentId: string,
        functionName: string,
        pairs: string[],
        options: {
          args?: string;
          from?: string;
          in?: string;
          output?: string;
          quiet?: boolean;
          details?: boolean;
          debug?: boolean;
        },
      ) => {
        try {
          agentId = resolveAgentSelector(agentId);
          const output = outputOf(options);
          // Each file option's words are read before the plane is asked
          // anything, so a mistyped one is refused at once.
          const given = files.map(givenFile);
          const client = new ServerClient();
          // A module's function is read against the module's own
          // contract, wherever it runs; and the call names the contract
          // it was read against, so the plane refuses it where the
          // agent was deployed again meanwhile under another.
          const read = await contractOfCall(client, agentId, functionName);
          const args = callArguments({
            pairs,
            ...(options.args === undefined ? {} : { args: options.args }),
            ...(options.from === undefined ? {} : { from: options.from }),
            files: given,
            read,
            fn: functionName,
            agentId,
            source: await withRemoteFiles(
              machineFiles,
              { files: given, from: options.from },
              downloadFile,
            ),
          });
          // A call the gateway would refuse whole is refused here, before
          // it is sent.
          const over = callOverBound(callBodyBytes(args));
          if (over !== undefined) throw new Error(over);
          const call = {
            agentId,
            function: functionName,
            args,
            ...(options.in === undefined ? {} : { in: resolveAgentSelector(options.in) }),
            ...(read.contractHash === undefined ? {} : { contractHash: read.contractHash }),
          };
          // The narrated form is for a person at a terminal; a pipe, -q,
          // or -o json gets the result alone.
          const narrate = options.quiet !== true && output.output !== 'json' && interactive();
          if (!narrate) {
            process.stdout.write(await callAgent(client, call, output));
            return;
          }
          const answer = await callAgentWatched(client, call, {
            ...(options.details === undefined ? {} : { details: options.details }),
            ...(options.debug === undefined ? {} : { debug: options.debug }),
            write: (text) => process.stdout.write(text),
            asks: { plane: currentPlane(), io: terminalIo() },
          });
          // The reply message is the answer, in the conversation's own
          // words; when the stream told no reply record, the answer is
          // printed in the same form. The call was
          // just watched whole, so nothing names it again: `cernanto
          // trace <agent>` reads an agent's latest call.
          if (!answer.replied) process.stdout.write(`\n${answerText(answer.result)}\n`);
        } catch (error) {
          fail(error);
        }
      },
    );
}
