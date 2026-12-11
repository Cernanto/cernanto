// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The name an agent carries on the Map: the last part of its id, and
// where two agents of one Map end alike, as much of each one's folder
// as tells them apart, as an editor names two open files of one name.

/**
 * The name each agent carries on the Map.
 *
 * @param ids - The ids of the agents one Map draws.
 * @returns Each id with its name: the shortest end of the id that no other id of the Map ends with.
 * @example shortNames(['interfaces/chat', 'examples/sandbox/chat']).get('examples/sandbox/chat'); // 'sandbox/chat'
 */
export function shortNames(ids: readonly string[]): Map<string, string> {
  // How many ids end with each end of an id.
  const ends = new Map<string, number>();
  for (const id of new Set(ids)) {
    const parts = id.split('/');
    for (let take = 1; take <= parts.length; take += 1) {
      const end = parts.slice(-take).join('/');
      ends.set(end, (ends.get(end) ?? 0) + 1);
    }
  }
  const names = new Map<string, string>();
  for (const id of ids) {
    const parts = id.split('/');
    let name = id;
    for (let take = 1; take < parts.length; take += 1) {
      const end = parts.slice(-take).join('/');
      if (ends.get(end) === 1) {
        name = end;
        break;
      }
    }
    names.set(id, name);
  }
  return names;
}
