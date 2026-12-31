// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  CLI_COMMANDS,
  inlineFlag,
  INLINE_FLAGS,
  commandOfLine,
  quotedWord,
  wordsOfLine,
} from '@cernanto/package-format/browser';
import type { InlineOptions } from '@cernanto/package-format/browser';

import { scanSource, sectionText } from './source.js';

/** Keep a program with line breaks in one cell and one shell argument. */
function argument(text: string): string {
  if (!/[\n\r]/.test(text)) return quotedWord(text);
  const escaped = text
    .replaceAll('\\', '\\\\')
    .replaceAll("'", "\\'")
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r');
  return `$'${escaped}'`;
}

/** Keep using readable fields for every source they can express exactly.
 * A raw edit can contain arbitrary Markdown, even unfinished labels and fences. */
function sourceArguments(text: string): string {
  const labels = scanSource(text);
  const { head, tests } = labels;
  const prose = sectionText(text, 'source');
  const title = /^# ([^\n]+)(?:\n\n|$)/.exec(prose);
  const fields: InlineOptions = {
    ...(title ? { title: title[1] ?? '' } : {}),
    ...(labels.type ? { type: labels.type } : {}),
    uses: head.uses,
    implements: head.implements,
    instructions: prose.slice(title?.[0].length ?? 0),
    testUses: tests?.uses ?? [],
    mocks: tests?.mocks ?? [],
    tests: sectionText(text, 'tests'),
    copyright: [...head.copyright, ...(tests?.copyright ?? [])].join(', '),
    license: [...head.license, ...(tests?.license ?? [])].join(', '),
  };
  const args: string[] = [];
  for (const [flag, key] of Object.entries(INLINE_FLAGS)) {
    const value = fields[key];
    if (value === undefined || value === '') continue;
    for (const entry of Array.isArray(value) ? value : [value]) {
      args.push(flag, argument(entry));
    }
  }
  return args.join(' ');
}

/** Replace only the source arguments. Keep the ID, namespace, switches and comment. */
export function withNotebookSource(line: string, text: string): string {
  const parsed = wordsOfLine(line);
  if (!('words' in parsed)) return line;
  const { words, spans } = parsed;
  const known = CLI_COMMANDS[words[1] ?? '']?.options;
  if (!known) return line;
  let prefix: string | undefined;
  let suffix = '';
  let from = 0;
  for (let i = 2; i < words.length; i++) {
    const word = words[i] ?? '';
    if (word === '--') break;
    const flag = word.split('=', 1)[0] ?? '';
    const first = spans[i];
    if (known[flag] && !word.includes('=')) i++;
    const last = spans[i];
    if (!inlineFlag(flag) || !first || !last) continue;
    const before = line.slice(from, first.start);
    if (prefix === undefined) prefix = before;
    else suffix += before.trimEnd();
    from = last.end;
  }
  if (prefix === undefined) return line;
  suffix += line.slice(from);
  const candidate = prefix + sourceArguments(text) + suffix;
  const read = commandOfLine(candidate);
  if ((read.kind === 'deploy' || read.kind === 'compile') && read.inline?.text === text)
    return candidate;
  return prefix + '--source ' + argument(text) + suffix;
}
