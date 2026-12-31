// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { createHash } from 'node:crypto';
import { CernantoError } from '../../language/errors.js';

/** A local server's command as the rule reads it: the environment
 * words in front, then the program and its arguments. */
export interface McpCommand {
  environment: Record<string, string>;
  program: string;
  arguments: string[];
}

interface Word {
  text: string;
  /** How much of the word's text was written bare, before its first
   * quoted or escaped part. */
  bare: number;
}

function terminal(message: string): CernantoError {
  return new CernantoError({ kind: 'terminal', message });
}

/** A command's words, split as a POSIX shell splits a command line: on
 * whitespace; a part between single quotes verbatim; a part between
 * double quotes with `\"` and `\\` as its two escapes; a backslash
 * outside quotes keeping the character after it; a word made of every
 * part written without whitespace between them. */
function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  let current = '';
  let inWord = false;
  let bare = -1;
  let quote: "'" | '"' | undefined;
  const finish = (): void => {
    if (!inWord) return;
    words.push({ text: current, bare: bare < 0 ? current.length : bare });
    current = '';
    inWord = false;
    bare = -1;
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    const next = text.charAt(index + 1);
    if (quote === "'") {
      if (char === "'") quote = undefined;
      else current += char;
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = undefined;
      else if (char === '\\' && (next === '"' || next === '\\')) {
        current += next;
        index += 1;
      } else current += char;
      continue;
    }
    if (/\s/.test(char)) {
      finish();
      continue;
    }
    inWord = true;
    if (char === "'" || char === '"') {
      if (bare < 0) bare = current.length;
      quote = char;
      continue;
    }
    if (char === '\\' && next !== '') {
      if (bare < 0) bare = current.length;
      current += next;
      index += 1;
      continue;
    }
    current += char;
  }
  if (quote !== undefined) {
    throw terminal('Unclosed quote in the MCP command. Close it or escape it with a backslash.');
  }
  finish();
  return words;
}

const ENVIRONMENT_WORD = /^([A-Za-z_][A-Za-z0-9_]*)=/;

/**
 * Parse leading `NAME=value` assignments as environment variables. A name must start with a
 * letter or `_` and end at the first unquoted `=`. Later assignments override earlier ones. The
 * next word is the program and the remaining words are its arguments, in order.
 * @throws When the command leaves a quote open, or names no program
 *   after its environment words.
 * @example
 * parseMcpCommand('TG_APP_ID=1 npx -y @chaindead/telegram-mcp');
 * // => { environment: { TG_APP_ID: '1' }, program: 'npx', arguments: ['-y', '@chaindead/telegram-mcp'] }
 */
export function parseMcpCommand(text: string): McpCommand {
  const words = wordsOf(text);
  const environment: Record<string, string> = {};
  let index = 0;
  for (; index < words.length; index += 1) {
    const word = words[index];
    const match = word === undefined ? null : ENVIRONMENT_WORD.exec(word.text);
    if (word === undefined || match === null || match[0].length > word.bare) break;
    environment[match[1] ?? ''] = word.text.slice(match[0].length);
  }
  const program = words[index]?.text;
  if (program === undefined || program === '') {
    const names = Object.keys(environment);
    throw terminal(
      names.length === 0
        ? 'an mcp command names no program'
        : `an mcp command names no program after its environment words (${names.join(', ')})`,
    );
  }
  return {
    environment,
    program,
    arguments: words.slice(index + 1).map((word) => word.text),
  };
}

/** A command by its program and arguments alone: what the failures and
 * the trace name a server by, its environment's values kept to the
 * child's environment. */
export function commandLabelOf(command: McpCommand): string {
  return [command.program, ...command.arguments]
    .map((word) => (word === '' || /[\s'"\\]/.test(word) ? JSON.stringify(word) : word))
    .join(' ');
}

// Calls in one copy share the server for this grant. Use its exact text
// for identity without keeping a second copy of its environment.
export function prepareMcpCommand(text: string): McpCommand & { key: string } {
  return { ...parseMcpCommand(text), key: createHash('sha256').update(text).digest('hex') };
}
