// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// `cernanto-agent`'s words about the machine it runs on, for the host job,
// the coding assistants' agents and the cli: what a read says of recorded
// processes (`--measure`), the end of a
// recorded process with what its launch left (`--end`, and `--end
// --many` for the ends of several in one ask), and a coding assistant's
// toolbox (`--toolbox`). This file reads a word's arguments and prints
// its answer, and decides nothing: which processes an answer names and
// which a signal goes to is the runtime's process adapter's, the
// toolbox its maker's. It loads nothing else of the runtime: the host
// job says `--measure` in every sweep.
//
// A pid never crosses this boundary alone: whoever asks hands the pid,
// its start and the boot's identity, and all three are checked against
// a fresh read before anything under the pid is looked at or
// signalled. Every answer is one JSON document on the standard output;
// a failure is its words on the standard error, the last line the
// reason, and an exit of 1.

import {
  MACHINE_WORDS,
  endRecorded,
  endRecordedAll,
  makeToolbox,
  measured,
  sample,
} from '@cernanto/runtime-lib/machine';
import type {
  EndAsk,
  EndOfMany,
  EndOutcome,
  Recorded,
  ToolboxAnswer,
} from '@cernanto/runtime-lib/machine';

export const MACHINE_USAGE: string = `${MACHINE_WORDS.measure} (the recorded processes on its standard input) | ${MACHINE_WORDS.end} [${MACHINE_WORDS.atOnce} | ${MACHINE_WORDS.leftOnly}] <pid> <start> <boot> [<word>] | ${MACHINE_WORDS.end} ${MACHINE_WORDS.many} (the ends on its standard input) | ${MACHINE_WORDS.toolbox} <folder> <program> ...`;

/** A use of a word that is none of its forms. */
export class WrongUse extends Error {}

function say(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

async function standardInput(): Promise<string> {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk as string;
  return text;
}

const whole = (word: string | undefined): number | undefined =>
  word !== undefined && /^\d+$/.test(word) ? Number(word) : undefined;

/** The recorded processes an ask names: each a pid, with the start and
 * the boot beside it as far as the record has them. */
function recordedOf(value: unknown): Recorded[] {
  if (!Array.isArray(value)) throw new WrongUse();
  return value.map((one: unknown): Recorded => {
    if (typeof one !== 'object' || one === null) throw new WrongUse();
    const { pid, started, boot } = one as Record<string, unknown>;
    if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid < 1) throw new WrongUse();
    return {
      pid,
      ...(typeof started === 'string' && started !== '' ? { started } : {}),
      ...(typeof boot === 'string' && boot !== '' ? { boot } : {}),
    };
  });
}

/** `--measure`: what one read says of each recorded process on the
 * standard input, by the adapter's measure. */
async function measure(): Promise<void> {
  let asked: Recorded[];
  try {
    asked = recordedOf(JSON.parse(await standardInput()) as unknown);
  } catch {
    throw new WrongUse();
  }
  say(measured(asked, await sample()));
}

/** `--end`: the end of a recorded process and of what its launch left,
 * by the adapter's end. An end that left something says its answer and
 * then fails, naming what is left: what would not go, and what no read
 * vouches for while the system says it runs. So an end that exits 0
 * left nothing, and whoever runs this word may go by its exit: an end
 * of a process the read could not vouch for sent nothing, and fails. */
async function end(words: string[]): Promise<void> {
  if (words[0] === MACHINE_WORDS.many) {
    if (words.length > 1) throw new WrongUse();
    await endMany();
    return;
  }
  const atOnce = words[0] === MACHINE_WORDS.atOnce;
  const leftOnly = words[0] === MACHINE_WORDS.leftOnly;
  const [pidWord, started = '', boot = '', word = '', more] =
    atOnce || leftOnly ? words.slice(1) : words;
  const pid = whole(pidWord);
  if (pid === undefined || pid < 1 || more !== undefined) throw new WrongUse();
  if (word !== '' && !word.includes('=')) throw new WrongUse();
  const ended = await endRecorded(
    { pid, ...(started === '' ? {} : { started }), ...(boot === '' ? {} : { boot }) },
    word,
    { atOnce, leftOnly },
  );
  say(ended);
  if (ended.left.length === 0) return;
  throw new Error(
    ended.answer === 'unknown' && !leftOnly
      ? `the process ${String(pid)} is there and no read tells whether it is the record's: nothing was sent`
      : `processes that would not go: ${ended.left.join(', ')}`,
  );
}

/** The ends an ask of several hands, as the seam says them: each a
 * recorded process, with its launch's word and how its end is made
 * beside it. */
function endsOf(value: unknown): EndOfMany[] {
  if (!Array.isArray(value)) throw new WrongUse();
  return value.map((one: unknown): EndOfMany => {
    const [recorded] = recordedOf([one]);
    const { word, how } = one as Record<string, unknown>;
    if (recorded === undefined) throw new WrongUse();
    if (word !== undefined && (typeof word !== 'string' || (word !== '' && !word.includes('='))))
      throw new WrongUse();
    if (how !== undefined && how !== MACHINE_WORDS.atOnce && how !== MACHINE_WORDS.leftOnly)
      throw new WrongUse();
    return {
      pid: recorded.pid,
      ...(recorded.started === undefined ? {} : { started: recorded.started }),
      ...(recorded.boot === undefined ? {} : { boot: recorded.boot }),
      ...(word === undefined || word === '' ? {} : { word }),
      ...(how === undefined ? {} : { how }),
    };
  });
}

/** `--end --many`: the ends handed on the standard input, made by this
 * one command, each answered for itself in the order asked. The word
 * exits 0 once it answered them all: what an end left, and an end that
 * could not be made, is its own entry's to say, which whoever asked
 * reads. */
async function endMany(): Promise<void> {
  let asked: EndOfMany[];
  try {
    asked = endsOf(JSON.parse(await standardInput()) as unknown);
  } catch {
    throw new WrongUse();
  }
  const answers: EndOutcome[] = await endRecordedAll(
    asked.map((end): EndAsk => ({
      recorded: {
        pid: end.pid,
        ...(end.started === undefined ? {} : { started: end.started }),
        ...(end.boot === undefined ? {} : { boot: end.boot }),
      },
      word: end.word ?? '',
      how: {
        atOnce: end.how === MACHINE_WORDS.atOnce,
        leftOnly: end.how === MACHINE_WORDS.leftOnly,
      },
    })),
  );
  say(answers);
}

/** `--toolbox`: the toolbox of a coding assistant's shell for a list of programs
 * in a folder, made when absent and kept current. */
function toolbox(words: string[]): void {
  const [folder, ...programs] = words;
  if (folder === undefined || folder === '' || programs.length === 0) throw new WrongUse();
  const answer: ToolboxAnswer = makeToolbox(folder, programs);
  say(answer);
}

/** Answers one of the machine's words. */
export async function machineWord(words: string[]): Promise<void> {
  const [word, ...rest] = words;
  if (word === MACHINE_WORDS.measure) {
    if (rest.length > 0) throw new WrongUse();
    await measure();
  } else if (word === MACHINE_WORDS.end) {
    await end(rest);
  } else if (word === MACHINE_WORDS.toolbox) {
    toolbox(rest);
  } else {
    throw new WrongUse();
  }
}
