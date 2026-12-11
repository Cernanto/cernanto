// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { parseSourceLabels } from '@cernanto/package-format/browser';
import { markdownLanguage } from '@codemirror/lang-markdown';

// THE PAGE'S ONE READING OF MARKDOWN. A text is read by the editor's own
// parser, and what the page says of a Markdown text it says of that
// tree: what it draws, and whether the text says anything at all. The
// parser is a part of the editor, so this module is loaded where a text
// is drawn or edited, and never with the page itself.

type Node = ReturnType<typeof markdownLanguage.parser.parse>['topNode'];

/** The marks of the writing itself, which the drawn text does not show. */
export const MARKS: ReadonlySet<string> = new Set([
  'HeaderMark',
  'EmphasisMark',
  'CodeMark',
  'LinkMark',
  'QuoteMark',
  'ListMark',
  'TaskMarker',
  'StrikethroughMark',
  'SubscriptMark',
  'SuperscriptMark',
  'TableDelimiter',
]);

/** The named entities a text is likely to hold, each by the number of
 * its character. A name is whatever a source writes between the two
 * signs, so they are looked up among these alone, never among what
 * every object carries. */
const ENTITIES: ReadonlyMap<string, number> = new Map([
  ['amp', 0x26],
  ['lt', 0x3c],
  ['gt', 0x3e],
  ['quot', 0x22],
  ['apos', 0x27],
  ['nbsp', 0xa0],
  ['copy', 0xa9],
  ['hellip', 0x2026],
  ['mdash', 0x2014],
  ['ndash', 0x2013],
]);

/** An entity as the character it stands for, or as it is written when it is unknown. */
export function entity(written: string): string {
  const name = written.slice(1, -1);
  if (name.startsWith('#')) {
    const code = /^#x/i.test(name) ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    try {
      return Number.isInteger(code) && code > 0 ? String.fromCodePoint(code) : written;
    } catch {
      return written;
    }
  }
  const named = ENTITIES.get(name);
  return named === undefined ? written : String.fromCodePoint(named);
}

/** What stands in a text beside its marks and still says nothing of
 * its own: a fence's label, a rule, a link's address and its title, an
 * address the text defines by a name, a tag and a comment written in
 * it, and a sign written by its name. */
const SAYS_NOTHING: ReadonlySet<string> = new Set([
  'CodeInfo',
  'HorizontalRule',
  'URL',
  'LinkTitle',
  'LinkReference',
  'HTMLTag',
  'Comment',
  'CommentBlock',
  'ProcessingInstruction',
  'ProcessingInstructionBlock',
  'Emoji',
]);

/** A heading, written with its signs or with a line under it: what the
 * page draws as a heading names a part of a text. */
const HEADING = /^(?:ATX|Setext)Heading\d$/;

/** The mark of a checked item or of one to check, by itself. Markdown
 * reads it as that mark only where something follows it, and a writer
 * who has written nothing after it has written the mark alone. */
const TASK_MARK_ALONE = /^\[[ xX]\]$/;

/** What a block of tags says: its text outside the tags and the comments. */
function outsideTags(block: string): string {
  return block.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' ');
}

/**
 * What a Markdown text says under its headings: the text a reader of
 * it reads, with the marks of the writing left out, an entity read as
 * its character, and a heading left out whole, since a heading names a
 * part and says nothing of it.
 * @param text - A Markdown text.
 * @returns What it says, as plain text.
 * @example said('# Watch\n\n- [x] *Watch* the channel.\n'); // ' Watch the channel.\n' and the white space around it
 */
export function said(text: string): string {
  const out: string[] = [];
  const read = (node: Node): void => {
    let at = node.from;
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      if (child.from > at) out.push(text.slice(at, child.from));
      at = Math.max(at, child.to);
      if (MARKS.has(child.name) || SAYS_NOTHING.has(child.name) || HEADING.test(child.name))
        continue;
      const written = text.slice(child.from, child.to);
      if (node.name === 'ListItem' && TASK_MARK_ALONE.test(written.trim())) continue;
      if (child.name === 'Entity') out.push(entity(written));
      else if (child.name === 'HTMLBlock') out.push(outsideTags(written));
      else read(child);
    }
    if (node.to > at) out.push(text.slice(at, node.to));
  };
  read(markdownLanguage.parser.parse(text).topNode);
  return out.join('');
}

/**
 * Whether a source says what its agent does: what its own text says
 * under its title holds a word. A SOURCE THAT SAYS NOTHING IS NOT SENT
 * TO BE COMPILED: a title, a heading, a `Type:` line and the other
 * labels name an agent and say nothing of its work, so a new draft,
 * whose text is its title alone, has nothing to deploy yet. The
 * question is asked of the text as Markdown reads it, in whatever form
 * it says something (a sentence, a list, a fenced example, a line that
 * begins with a `#` and is no heading), and what says it is a word, a
 * letter or a digit. The marks of Markdown hold none, whichever they
 * are and however they are nested: a fence with nothing in it, a rule,
 * the mark of a list or of a checked item with nothing after it.
 * @param text - The source's text.
 * @returns Whether a deploy and a plan of it may be asked.
 * @example saysWhatItDoes('# Greeter\n'); // false
 * @example saysWhatItDoes('# Greeter\n\nGreets a visitor by name.\n'); // true
 * @example saysWhatItDoes('# Watch\n\n#alerts is the one channel watched.\n'); // true
 * @example saysWhatItDoes('# Greeter\n\n- [x]\n\n> ```ts\n> ```\n'); // false
 */
export function saysWhatItDoes(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(said(parseSourceLabels(text).head.prose));
}
