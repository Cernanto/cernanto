// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Each call is its own trace root. A linked function adds a path to its host call.

/** The story of a linked call: its host's story and the link's mark. */
export function linkedStoryOf(
  hostStory: string,
  attempt: string | undefined,
  ordinal: number,
): string {
  return `${hostStory}~${attempt === undefined ? '' : `${attempt}:`}${String(ordinal)}`;
}

/** Whether a story is a linked call's: its id carries a link's mark. */
export function isLinkedStory(story: string): boolean {
  return story.includes('~');
}

/** The enclosing call, including for nested links. */
export function requestOfStory(story: string): string {
  const mark = story.indexOf('~');
  return mark < 0 ? story : story.slice(0, mark);
}

/** The order of two runs: by the grant, then by the count under it. A
 * run that names no grant (a record made outside any call) stands
 * first. */
export function compareRuns(left: string, right: string): number {
  const [leftGrant = 0, leftCount = 0] = left.split('.').map(Number);
  const [rightGrant = 0, rightCount = 0] = right.split('.').map(Number);
  return leftGrant - rightGrant || leftCount - rightCount;
}

/** A run's id: the grant by which its process owns the log the request
 * lies in, and the run's count under it. */
export function runId(grant: number, count: number): string {
  return `${String(grant)}.${String(count)}`;
}
