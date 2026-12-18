// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { notebookPath } from '@cernanto/package-format/browser';

import { notebookOfPlace, notebookPlace } from '../model/notebook.js';
import type { Origin } from '../model/notebook.js';
import { AGENT_TABS, SETTINGS_PARTS } from './search.js';

// THE LINKS OF A NOTEBOOK'S TEXT. A text cell is markdown, and a link
// in it leads to a place the reader can open where they stand: a place
// of this UI, written as it stands after the `#`; a heading of the
// notebook; another notebook, by the path of its file from this one's;
// a workspace file. A place carries no namespace, so it opens in
// the namespace the page stands in. An address that leads nowhere is
// not followed, so its writer sees it: a screen the UI has not, a tab
// or a part by a word that is none, a heading or a notebook that is not
// there. Where an address leads is said here with no browser, so the
// release's own notebooks are held to links that lead somewhere.

/** The screens an address after `#/` opens. */
export const LINKED_SCREENS = [
  'agents',
  'map',
  'notebooks',
  'overview',
  'git',
  'settings',
] as const;

/** Where a link of a notebook's text leads. `place` is what stands after the `#`. */
export type NotebookLink =
  | { kind: 'place'; place: string }
  | { kind: 'heading'; heading: string; place: string }
  | { kind: 'notebook'; origin: Origin; name: string; place: string }
  | { kind: 'file'; path: string };

/** The notebook a text is of, with what stands around it. */
export interface LinkedFrom {
  origin: Origin;
  name: string;
  /** The notebook's whole text, whose headings a link may name. */
  text: string;
  /** The namespace’s workspace paths. */
  files: readonly string[];
  /** The notebooks the plane lists. */
  notebooks: readonly { origin: Origin; name: string }[];
}

/**
 * The anchor of a heading, as a site that shows the file as a page
 * makes it: lowercase, every mark that is no letter, digit, hyphen or
 * underscore left out, a hyphen for each space. A link written for
 * such a site then leads to the same heading here.
 *
 * @example headingAnchor('Clean up, at the end'); // 'clean-up-at-the-end'
 */
export function headingAnchor(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\-_ ]/gu, '')
    .replace(/ /g, '-');
}

/** A heading's words as they are read, without the marks that draw them. */
function wordsOfHeading(written: string): string {
  return written
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|[\s(])_{1,2}([^_]+)_{1,2}(?=$|[\s).,;:!?])/g, '$1$2');
}

/**
 * The anchors of a text's headings, in the text's order. A heading that
 * repeats an earlier one takes `-1`, `-2` after its anchor, as such a
 * site numbers them. A line inside a fenced block is no heading.
 *
 * @example headingsOf('# Run it\n\n## Run it'); // ['run-it', 'run-it-1']
 */
export function headingsOf(text: string): string[] {
  const anchors: string[] = [];
  const seen = new Map<string, number>();
  const take = (words: string): void => {
    const anchor = headingAnchor(wordsOfHeading(words));
    const times = seen.get(anchor) ?? 0;
    seen.set(anchor, times + 1);
    anchors.push(times === 0 ? anchor : `${anchor}-${String(times)}`);
  };
  let fence: string | undefined;
  let before = '';
  for (const line of text.split('\n')) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== undefined) {
      if (mark?.startsWith(fence) === true && line.trim() === mark) fence = undefined;
      before = '';
      continue;
    }
    if (mark !== undefined) {
      fence = mark;
      before = '';
      continue;
    }
    const atx = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
    if (atx?.[1] !== undefined) {
      take(atx[1]);
      before = '';
      continue;
    }
    // A line of words with a line of `=` or `-` under it is a heading too.
    if (
      /^ {0,3}(=+|-+)[ \t]*$/.test(line) &&
      before !== '' &&
      !/^ {0,3}([-*+>]|\d+[.)])[ \t]/.test(before)
    ) {
      take(before);
      before = '';
      continue;
    }
    before = line.trim();
  }
  return anchors;
}

/** A link's own anchor as it is compared with a heading's: unescaped, then made as a heading's is. */
function anchorOf(written: string): string {
  let said = written;
  try {
    said = decodeURIComponent(written);
  } catch {
    // An anchor that is no escaped text is read as it was written.
  }
  return headingAnchor(said.replace(/-/g, ' '));
}

/** A path from a folder, with its `.` and `..` parts taken; nothing where it leaves the workspace. */
function pathFrom(folder: string, path: string): string | undefined {
  const parts = folder === '' ? [] : folder.split('/');
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join('/');
}

/** A notebook's place with one of its headings named in it. */
function atHeading(place: string, heading: string): string {
  return `${place}?at=${encodeURIComponent(heading)}`;
}

/**
 * Whether a place is one the UI opens as it is written: a screen it
 * has, an agent's tab and a part of the settings by their own words,
 * a notebook the plane lists.
 */
function opens(place: string, from: LinkedFrom): boolean {
  const cut = place.indexOf('?');
  const path = cut === -1 ? place : place.slice(0, cut);
  const said = new URLSearchParams(cut === -1 ? '' : place.slice(cut + 1));
  const screen = /^\/([a-z]+)(?=$|\/)/.exec(path)?.[1];
  if (screen === undefined || !(LINKED_SCREENS as readonly string[]).includes(screen)) {
    return false;
  }
  if (screen === 'agents') {
    const tab = said.get('tab');
    return tab === null || (AGENT_TABS as readonly string[]).includes(tab);
  }
  if (screen === 'settings') {
    const part = path.slice('/settings'.length).replace(/^\//, '');
    return part === '' || (SETTINGS_PARTS as readonly string[]).includes(part);
  }
  if (screen === 'notebooks') {
    const rest = path.slice('/notebooks'.length).replace(/^\//, '');
    if (rest === '') return true;
    const named = notebookOfPlace(rest);
    // The address of an original opens its copy too, where the copy stands in its place.
    return (
      named !== undefined &&
      from.notebooks.some(
        (one) =>
          one.name === named.name && (one.origin === named.origin || one.origin === 'namespace'),
      )
    );
  }
  return true;
}

/**
 * Where an address written in a notebook's text leads, or nothing for
 * an address this page does not follow. An address of the web is not
 * this function's: the text's own view follows it.
 *
 * @param address - The address as the text writes it.
 * @param from - The notebook the text is of.
 * @returns Where it leads.
 * @example linkOf('#/agents/ops/mailer?tab=trace', from); // { kind: 'place', place: '/agents/ops/mailer?tab=trace' }
 */
export function linkOf(address: string, from: LinkedFrom): NotebookLink | undefined {
  const said = address.trim();
  if (said.startsWith('#/')) {
    const place = said.slice(1);
    return opens(place, from) ? { kind: 'place', place } : undefined;
  }
  if (said.startsWith('#')) {
    const heading = anchorOf(said.slice(1));
    return heading !== '' && headingsOf(from.text).includes(heading)
      ? {
          kind: 'heading',
          heading,
          place: atHeading(notebookPlace(from.origin, from.name), heading),
        }
      : undefined;
  }
  if (said === '' || /^[a-z][a-z0-9+.-]*:/i.test(said) || said.startsWith('/')) return undefined;
  const cut = said.indexOf('#');
  const written = (cut === -1 ? said : said.slice(0, cut)).replace(/\?.*$/, '');
  let path = written;
  try {
    path = decodeURIComponent(written);
  } catch {
    // A path that is no escaped text is read as it was written.
  }
  const own = notebookPath(from.name);
  const beside = pathFrom(own.slice(0, own.lastIndexOf('/')), path);
  const file = [beside, path, `notebooks/${path}`].find(
    (one) => one !== undefined && from.files.includes(one),
  );
  if (file !== undefined) return { kind: 'file', path: file };
  if (beside?.startsWith('notebooks/') === true && beside.endsWith('.md')) {
    const name = beside.slice('notebooks/'.length, -'.md'.length);
    const found =
      from.notebooks.find((one) => one.name === name && one.origin === from.origin) ??
      from.notebooks.find((one) => one.name === name);
    if (found === undefined) return undefined;
    const place = notebookPlace(found.origin, found.name);
    const heading = cut === -1 ? '' : anchorOf(said.slice(cut + 1));
    return {
      kind: 'notebook',
      origin: found.origin,
      name: found.name,
      place: heading === '' ? place : atHeading(place, heading),
    };
  }
  return undefined;
}

/**
 * The addresses of the links a text writes, outside its fenced blocks:
 * a link's, a picture's, and the ones a name is given to at a line's
 * start.
 *
 * @example addressesIn('See [the trace](#/agents/ops/mailer?tab=trace).'); // ['#/agents/ops/mailer?tab=trace']
 */
export function addressesIn(text: string): string[] {
  const found: string[] = [];
  let fence: string | undefined;
  for (const line of text.split('\n')) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== undefined) {
      if (mark?.startsWith(fence) === true && line.trim() === mark) fence = undefined;
      continue;
    }
    if (mark !== undefined) {
      fence = mark;
      continue;
    }
    const named = /^ {0,3}\[[^\]]+\]:[ \t]*<?([^\s>]+)>?/.exec(line);
    if (named?.[1] !== undefined) {
      found.push(named[1]);
      continue;
    }
    const plain = line.replace(/`[^`]*`/g, '');
    for (const link of plain.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
      if (link[1] !== undefined) found.push(link[1]);
    }
  }
  return found;
}

/** Only a relative Markdown link with no local destination may offer a second URL import. */
export function linkedNotebookURL(
  address: string,
  directory: string | undefined,
): string | undefined {
  const path = address.trim();
  if (
    !directory ||
    !path ||
    path.startsWith('/') ||
    path.includes('\\') ||
    /^[a-z][\w+.-]*:/i.test(path)
  )
    return undefined;
  const base = URL.parse(directory);
  if (!base || !['http:', 'https:'].includes(base.protocol) || base.username || base.password)
    return undefined;
  const to = URL.parse(path, base);
  if (
    !to ||
    to.origin !== base.origin ||
    !/\.(md|markdown)$/i.test(to.pathname) ||
    /\.cern\.md$/i.test(to.pathname)
  )
    return undefined;
  to.hash = '';
  return to.href;
}
