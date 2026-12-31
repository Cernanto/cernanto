// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { parsePackageRef } from '@cernanto/package-format/browser';

/** The id an entry names: an entry may ask for a version after an `@`. */
export function idOfEntry(entry: string): string {
  return parsePackageRef(entry)?.name ?? entry;
}

/** The kind an entry says it is: an entry with no kind before it names an agent. */
export function kindOfEntry(entry: string): 'mcp' | 'openapi' | 'npm' | 'file' | 'agent' {
  if (entry.startsWith('mcp:')) return 'mcp';
  if (entry.startsWith('openapi:')) return 'openapi';
  if (entry.startsWith('npm:')) return 'npm';
  if (entry.startsWith('file:')) return 'file';
  return 'agent';
}

/**
 * Whether an id stands under one of some prefixes: it is the prefix
 * itself, or begins with it and a `/`. A PREFIX IS WHOLE PARTS OF AN
 * ID, never letters: `git` holds `git` and `git/plane`, and not
 * `github`.
 *
 * @example covers(['git'], 'git/provider/ssh'); // true
 * @example covers(['git'], 'github'); // false
 */
export function covers(prefixes: readonly string[], id: string): boolean {
  return prefixes.some((prefix) => id === prefix || id.startsWith(`${prefix}/`));
}
