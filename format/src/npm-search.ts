// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// npm's registry as a source's grants are searched in it: npm's own
// search, read as the packages a source can grant, each by the entry a
// `Uses:` line holds for it.

/** npm's own registry. */
export const NPM_REGISTRY = 'https://registry.npmjs.org';

/** The address a search of npm is read at.
 *
 * @param most - How many packages npm answers at most. */
export function npmSearchAddress(text: string, most: number): string {
  return `${NPM_REGISTRY}/-/v1/search?text=${encodeURIComponent(text)}&size=${String(most)}`;
}

/** One package of npm, as a search found it. */
export interface NpmPackage {
  name: string;
  /** Its newest version. */
  version: string;
  /** What the package says of itself, in one line; empty when it says nothing. */
  description: string;
  /** The entry a source grants it by. */
  entry: string;
}

/** The entry a source grants a package by: its name and the major of
 * the version named, since the code is written against one major's API. */
export function npmEntry(name: string, version: string): string {
  return `npm:${name}@^${version.split('.')[0] ?? '0'}`;
}

/**
 * The packages an answer of npm's search holds, a package named exactly
 * as the text first and the rest as npm orders them. What the answer
 * holds that is no package is left out.
 *
 * @param body - The answer as npm serves it.
 * @param text - What was searched.
 */
export function npmPackages(body: unknown, text: string): NpmPackage[] {
  const objects =
    typeof body === 'object' && body !== null ? (body as { objects?: unknown }).objects : undefined;
  if (!Array.isArray(objects)) return [];
  const found: NpmPackage[] = [];
  for (const each of objects as unknown[]) {
    const pack =
      typeof each === 'object' && each !== null
        ? (each as { package?: unknown }).package
        : undefined;
    if (typeof pack !== 'object' || pack === null) continue;
    const { name, version, description } = pack as {
      name?: unknown;
      version?: unknown;
      description?: unknown;
    };
    if (typeof name !== 'string' || name === '' || typeof version !== 'string' || version === '') {
      continue;
    }
    found.push({
      name,
      version,
      description: typeof description === 'string' ? (description.split(/\r?\n/)[0] ?? '') : '',
      entry: npmEntry(name, version),
    });
  }
  const exact = text.trim();
  return found.sort((a, b) => Number(b.name === exact) - Number(a.name === exact));
}
