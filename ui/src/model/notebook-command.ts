// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { CLI_COMMANDS } from '@cernanto/package-format/browser';

// A COMMAND IN ITS COLOURS. A cell's command is written as code is: the
// program, its command, the agent, the function, an argument's name and
// its value, an option, a quoted text and a remark each in a colour of
// its own. The colours only show how the line reads; what the line
// means is said by the reader that runs it.

/** The kinds of a command's parts, each a colour. */
export type CommandInk =
  | 'program'
  | 'verb'
  | 'agent'
  | 'function'
  | 'name'
  | 'value'
  | 'number'
  | 'option'
  | 'string'
  | 'remark'
  | 'plain';

/** One part of a command as it is written. */
export interface CommandPiece {
  text: string;
  ink: CommandInk;
}

/** Whether a value reads as a number, a yes or a no, or nothing. */
const NUMBER_LIKE = /^(?:-?\d+(?:\.\d+)?|true|false|null)$/;

/** A word of a command in its pieces, a quoted stretch a text of its own. */
function quotedPieces(word: string, ink: CommandInk): CommandPiece[] {
  const pieces: CommandPiece[] = [];
  const quoted = /\$'(?:[^'\\]|\\.)*'?|'[^']*'?|"(?:[^"\\]|\\.)*"?/g;
  let at = 0;
  for (const match of word.matchAll(quoted)) {
    if (match.index > at) pieces.push({ text: word.slice(at, match.index), ink });
    pieces.push({ text: match[0], ink: 'string' });
    at = match.index + match[0].length;
  }
  if (at < word.length) pieces.push({ text: word.slice(at), ink });
  return pieces;
}

/**
 * A command in its pieces, each with the colour it is written in. The
 * pieces joined are the command, to the letter.
 *
 * @param command - The command as it is written.
 * @returns The pieces.
 * @example commandPieces('cernanto call a/b next').map((piece) => piece.ink); // ['program', 'plain', 'verb', 'plain', 'agent', 'plain', 'function']
 */
export function commandPieces(command: string): CommandPiece[] {
  const pieces: CommandPiece[] = [];
  // The words as they are written, their quotes kept, and the white space between them.
  const parts =
    command.match(
      /\s+|(?:\$'(?:[^'\\]|\\.)*'?|'[^']*'?|"(?:[^"\\]|\\.)*"?|\\.|[^\s'"\\$]+|[$\\])+/g,
    ) ?? [];
  let position = 0;
  let verb = '';
  let wantsValue = false;
  let remark = false;
  for (const part of parts) {
    if (remark) {
      pieces.push({ text: part, ink: 'remark' });
      continue;
    }
    if (/^\s+$/.test(part)) {
      pieces.push({ text: part, ink: 'plain' });
      continue;
    }
    if (part.startsWith('#')) {
      remark = true;
      pieces.push({ text: part, ink: 'remark' });
      continue;
    }
    if (position === 0) {
      position = 1;
      pieces.push({ text: part, ink: part === 'cernanto' ? 'program' : 'plain' });
      continue;
    }
    if (wantsValue) {
      wantsValue = false;
      // An option's value: a pair where it gives a file at a place, else a value.
      const equals = part.indexOf('=');
      if (equals > 0 && !/^['"{[$]/.test(part)) {
        pieces.push({ text: part.slice(0, equals), ink: 'name' });
        pieces.push({ text: '=', ink: 'plain' });
        pieces.push(...quotedPieces(part.slice(equals + 1), 'value'));
      } else pieces.push(...quotedPieces(part, 'value'));
      continue;
    }
    if (part.startsWith('-') && part !== '-') {
      const flag =
        part.includes('=') && part.startsWith('--') ? part.slice(0, part.indexOf('=')) : part;
      pieces.push({ text: flag, ink: 'option' });
      if (flag !== part) pieces.push(...quotedPieces(part.slice(flag.length), 'value'));
      else wantsValue = CLI_COMMANDS[verb]?.options[flag] === true;
      continue;
    }
    if (position === 1) {
      position = 2;
      verb = part;
      pieces.push({ text: part, ink: 'verb' });
      continue;
    }
    if (position === 2 || verb === 'map' || verb === 'ls') {
      position = 3;
      pieces.push({ text: part, ink: 'agent' });
      continue;
    }
    if (position === 3 && verb === 'call') {
      position = 4;
      pieces.push({ text: part, ink: 'function' });
      continue;
    }
    position += 1;
    const pair = /^([^=:'"]+)(:?=)(.*)$/s.exec(part);
    if (pair === null) {
      pieces.push(...quotedPieces(part, verb === 'deploy' ? 'agent' : 'value'));
      continue;
    }
    const value = pair[3] ?? '';
    pieces.push({ text: pair[1] ?? '', ink: 'name' });
    pieces.push({ text: pair[2] ?? '=', ink: 'plain' });
    pieces.push(
      ...(pair[2] === ':=' && NUMBER_LIKE.test(value)
        ? [{ text: value, ink: 'number' as const }]
        : quotedPieces(value, 'value')),
    );
  }
  return pieces;
}
