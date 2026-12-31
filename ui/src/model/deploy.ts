// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The Source tab and the Map use the same checks for a single draft and a batch of drafts.
// Explain why deployment is blocked before sending anything to the plane.

/** State used to decide whether the user can deploy this draft. */
export interface DeployFacts {
  /** The ID used to save the draft in this browser. */
  id: string;
  /** A compile of the agent is under way, in this window or in another. */
  compiling: boolean;
  /** Whether this window follows that compile. */
  followed: boolean;
  /** The plane's agents could not be read. */
  unchecked: boolean;
  /** The ID field no longer matches the key of the saved draft. */
  idApart: boolean;
  /** An agent already uses the ID chosen for the new draft. */
  taken: boolean;
  /** The new draft's ID doesn't meet the naming rules. */
  invalid: boolean;
  /** The agent was deployed again since the draft was opened. */
  behind: boolean;
  /** The agent exists, but its deployed package is unavailable. */
  packageUnread: boolean;
  /** A file problem that prevents deployment, if any. */
  filesWait: string | undefined;
  /** Whether the source describes the agent. Unknown until parsing finishes. */
  says: boolean | undefined;
  /** The source couldn't be parsed. */
  unread: boolean;
}

/**
 * Explain what prevents deployment. Return undefined if the draft is ready.
 *
 * @param facts - The current draft and deployment state.
 * @returns The first issue the user needs to resolve.
 * @example deployWaits({ ...facts, says: false }); // 'Describe what the agent does before deploying.'
 */
export function deployWaits(facts: DeployFacts): string | undefined {
  if (facts.compiling) {
    return facts.followed
      ? 'This agent is compiling. Wait for it to finish before deploying.'
      : "This window isn't following the active compile. Wait for it to finish before deploying.";
  }
  if (facts.unchecked) return "Can't deploy until the agent list loads.";
  if (facts.idApart) {
    return `The draft is still saved under ${facts.id}. Resolve the ID change before deploying.`;
  }
  if (facts.taken) return 'An agent already uses this ID. Choose another ID before deploying.';
  if (facts.invalid) return 'Enter a valid agent ID before deploying.';
  if (facts.packageUnread) return "Can't deploy until the platform identifies the current package.";
  if (facts.filesWait !== undefined) return facts.filesWait;
  if (facts.unread) {
    return "The source didn't load. Try again before deploying.";
  }
  if (facts.says === false) return 'Describe what the agent does before deploying.';
  if (facts.says === undefined) return 'Reading the source before deployment…';
  if (facts.behind) {
    return 'This agent was redeployed after you opened the draft. Review the changes before deploying.';
  }
  return undefined;
}

/** Compare the draft with the version deployed under the same ID. */
export interface DraftStanding {
  /** Deploying will create a new agent. */
  fresh: boolean;
  /** An agent already uses the ID of this new draft. */
  taken: boolean;
  /** The agent was deployed again since the draft was opened. */
  behind: boolean;
  /** The agent exists, but its current package is unavailable. */
  packageUnread: boolean;
  /** The package a deploy of the draft is sent over; none for a new agent. */
  base: string | undefined;
}

/**
 * A draft created without a base package is a new agent. Block it as soon as another agent
 * takes its ID. An existing draft may replace only the package it was based on. A different
 * package means the draft is stale. If we can't read the deployed package, wait until we can
 * compare them. Two unknown values don't establish a match.
 * @param draft - The draft: the package it was opened on, none for a new agent's.
 * @param occupied - Whether an agent of the plane stands under its id, by any reading of the plane.
 * @param running - The package that agent runs, where it is at hand.
 * @example draftStanding({}, true, undefined); // { fresh: false, taken: true, behind: false, packageUnread: false, base: undefined }
 */
export function draftStanding(
  draft: { base?: string | undefined },
  occupied: boolean,
  running: string | undefined,
): DraftStanding {
  const none = { fresh: false, taken: false, behind: false, packageUnread: false };
  // A draft of an agent that is no more on the plane makes the agent anew.
  if (!occupied) return { ...none, fresh: true, base: undefined };
  if (draft.base === undefined) return { ...none, taken: true, base: undefined };
  if (running === undefined) return { ...none, packageUnread: true, base: undefined };
  if (running !== draft.base) return { ...none, behind: true, base: running };
  return { ...none, base: running };
}
