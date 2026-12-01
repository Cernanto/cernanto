// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { PACKAGE_FORMAT, PACKAGE_TARGET, sha256Hex } from './package.js';
import type { PackageManifest, PackageManifestDraft } from './package.js';
import type { AgentType } from './package.js';
import { parseSourceLabels } from './source-labels.js';

// Composing a format 6 manifest from a compile's facts: what the author
// wrote on the source, what the compile chose, what it measured and who ran
// it. The record and the content digest are the writer's.

export interface ComposeInput {
  name: string;
  version: string;
  type: AgentType;
  /** The source as compiled, verbatim. */
  source: string;
  /** The exported surface; absent for a worker. */
  contract?: string;
  functions?: string[];
  uses?: PackageManifest['uses'];
  implements?: PackageManifest['implements'];
  contractCompatibleWith?: string[];
  npm?: PackageManifest['npm'];
  openapi?: PackageManifest['openapi'];
  mcp?: PackageManifest['mcp'];
  /** The `file:` grants as written. */
  files?: string[];
  tests?: PackageManifest['tests'];
  license?: string;
  copyright?: string[];
  publisher?: string;
  provenance: PackageManifest['provenance'];
}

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

/** Composes the manifest a compile writes, before the writer adds the
 * record and the content digest. */
export function composePackageManifest(input: ComposeInput): PackageManifestDraft {
  const description = describeSource(input.source);
  const implementsSorted =
    input.implements === undefined || input.implements.length === 0
      ? undefined
      : [...input.implements].sort((a, b) => a.id.localeCompare(b.id));
  return {
    packageFormat: PACKAGE_FORMAT,
    name: input.name,
    version: input.version,
    type: input.type,
    target: { ...PACKAGE_TARGET },
    ...(description === undefined ? {} : { description }),
    ...(input.license === undefined ? {} : { license: input.license }),
    ...(input.copyright === undefined || input.copyright.length === 0
      ? {}
      : { copyright: [...input.copyright] }),
    ...(input.publisher === undefined ? {} : { publisher: input.publisher }),
    sourceHash: sha256Hex(input.source),
    ...(input.contract === undefined ? {} : { contractHash: sha256Hex(input.contract) }),
    ...(input.contractCompatibleWith === undefined || input.contractCompatibleWith.length === 0
      ? {}
      : { contractCompatibleWith: [...input.contractCompatibleWith] }),
    functions: [...(input.functions ?? [])],
    uses: Object.fromEntries(
      Object.entries(input.uses ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    ),
    ...(implementsSorted === undefined ? {} : { implements: implementsSorted }),
    npm: Object.fromEntries(Object.entries(input.npm ?? {}).sort(([a], [b]) => a.localeCompare(b))),
    openapi: { ...(input.openapi ?? {}) },
    mcp: { ...(input.mcp ?? {}) },
    files: [...(input.files ?? [])].sort(),
    ...(input.tests === undefined ? {} : { tests: input.tests }),
    provenance: input.provenance,
  };
}
