// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { parseSourceLabels } from './source-labels.js';

// What an agent does, in one sentence. A compile reads it off the
// source into the package's manifest, and whoever shows a source that
// was not compiled yet reads it the same way, so a list says of a
// draft what it will say of the agent. It reads a text and nothing
// else, so a browser loads it too.

/** The longest a description is. */
const DESCRIPTION_MOST = 240;

/** The marks that close a sentence behind its end. */
const CLOSING_MARKS = '"\')]`';

/** Where a paragraph's first sentence ends: behind the first `.`, `!`
 * or `?`, with the closing marks right behind it, that white space or
 * the paragraph's end follows and that leaves no quotation and no code
 * span open; the paragraph's own end when it has none. */
function firstSentenceEnd(paragraph: string): number {
  let quotes = 0;
  let ticks = 0;
  for (let at = 0; at < paragraph.length; at += 1) {
    const mark = paragraph.charAt(at);
    if (mark === '"') quotes += 1;
    else if (mark === '`') ticks += 1;
    if (mark !== '.' && mark !== '!' && mark !== '?') continue;
    let end = at + 1;
    let quotesThere = quotes;
    let ticksThere = ticks;
    while (end < paragraph.length && CLOSING_MARKS.includes(paragraph.charAt(end))) {
      if (paragraph.charAt(end) === '"') quotesThere += 1;
      else if (paragraph.charAt(end) === '`') ticksThere += 1;
      end += 1;
    }
    if (end < paragraph.length && !/\s/.test(paragraph.charAt(end))) continue;
    if (quotesThere % 2 === 0 && ticksThere % 2 === 0) return end;
  }
  return paragraph.length;
}

/**
 * What an agent does, in one sentence, read off its source the way a
 * compile reads it into the package's manifest: the first sentence of
 * the first paragraph under the title, the labels left out. A sentence
 * that quotes another ends after its quotation; one longer than 240
 * characters is cut at a whole word and ends `...`. The title is no
 * part of it: a list shows the description beside the agent's id.
 *
 * @param source - The source file's text.
 * @returns The description, or undefined for a source with no paragraph.
 * @example
 * describeSource('# Mailer\n\nUses: npm:nodemailer\n\nSends mail. Retries twice.\n');
 * // => 'Sends mail.'
 */
export function describeSource(source: string): string | undefined {
  const lines = parseSourceLabels(source).head.prose.split('\n');
  let start = 0;
  for (let index = 0; index < lines.length; index += 1) {
    if (/^#{1,6}\s+/.test(lines[index] ?? '')) {
      start = index + 1;
      break;
    }
  }
  const paragraph: string[] = [];
  for (let index = start; index < lines.length; index += 1) {
    const line = (lines[index] ?? '').trim();
    if (line === '' || line.startsWith('#')) {
      if (paragraph.length > 0) break;
      continue;
    }
    paragraph.push(line);
  }
  const text = paragraph.join(' ');
  const sentence = text.slice(0, firstSentenceEnd(text));
  if (sentence === '') return undefined;
  if (sentence.length <= DESCRIPTION_MOST) return sentence;
  const head = sentence.slice(0, DESCRIPTION_MOST - 2);
  const space = head.lastIndexOf(' ');
  const kept = space > 0 ? head.slice(0, space) : head.slice(0, DESCRIPTION_MOST - 3);
  return `${kept.replace(/[\s,;:]+$/, '')}...`;
}
