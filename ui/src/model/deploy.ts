// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// WHAT HOLDS A DRAFT'S DEPLOY. A deploy sends a draft to be compiled,
// and a draft is held back where the plane could not take it as its
// reader means it. The judgement is one, whoever asks: the line of a
// draft under its source, and the Map's button that deploys several
// drafts at once.

/** What is known of a draft where its deploy is asked. */
export interface DeployFacts {
  /** The id the browser keeps the draft under. */
  id: string;
  /** A compile of the agent is under way, in this window or in another. */
  compiling: boolean;
  /** Whether this window follows that compile. */
  followed: boolean;
  /** The plane's agents could not be read. */
  unchecked: boolean;
  /** The Id field shows another id than the draft is kept under. */
  idApart: boolean;
  /** The draft is a new agent's, and an agent of the plane stands under its id. */
  taken: boolean;
  /** The draft is a new agent's, and its id is none an agent may take. */
  invalid: boolean;
  /** The agent was deployed again since the draft was opened. */
  behind: boolean;
  /** An agent stands under the draft's id, and the package it runs is not at hand. */
  packageUnread: boolean;
  /** Why the files the source names hold the deploy, in words; nothing where they are at hand. */
  filesWait: string | undefined;
  /** Whether the source says what its agent does; unknown until the page's reading of it is here. */
  says: boolean | undefined;
  /** That reading did not come. */
  unread: boolean;
}

/**
 * Why a draft's deploy waits, in words; nothing where it may be sent.
 *
 * @param facts - What is known of the draft.
 * @returns The first thing that holds it, as the draft's own line says it.
 * @example deployWaits({ ...facts, says: false }); // 'The source does not say yet what the agent does: Deploy waits.'
 */
export function deployWaits(facts: DeployFacts): string | undefined {
  if (facts.compiling) {
    return facts.followed
      ? 'A compile of this agent is under way: Deploy waits for its end.'
      : 'A compile of this agent is under way and is not followed in this window: Deploy waits for its end.';
  }
  if (facts.unchecked) return "The plane's agents could not be read: Deploy waits.";
  if (facts.idApart) {
    return `The draft is kept under ${facts.id}, not under the id in its field: Deploy waits.`;
  }
  if (facts.taken) return 'An agent stands under this id on the plane: Deploy waits.';
  if (facts.invalid) return 'This id is none an agent may take: Deploy waits.';
  if (facts.packageUnread) return 'The package this agent runs is not known: Deploy waits.';
  if (facts.filesWait !== undefined) return facts.filesWait;
  if (facts.unread) {
    return 'A part of the page did not load, so the source could not be read: Deploy waits.';
  }
  if (facts.says === false) return 'The source does not say yet what the agent does: Deploy waits.';
  if (facts.says === undefined) return 'The source is being read: Deploy waits.';
  if (facts.behind) {
    return 'This agent was deployed again since the draft was opened: Deploy waits until its reader saw the change.';
  }
  return undefined;
}

/** How a draft stands against what the plane runs under its id. */
export interface DraftStanding {
  /** No agent of the plane stands under the id: a deploy of the draft makes one. */
  fresh: boolean;
  /** The draft was made as a new agent's, and an agent of the plane stands under its id. */
  taken: boolean;
  /** The agent was deployed again since the draft was opened. */
  behind: boolean;
  /** An agent stands under the id, and the package it runs is not at hand. */
  packageUnread: boolean;
  /** The package a deploy of the draft is sent over; none for a new agent. */
  base: string | undefined;
}

/**
 * HOW A DRAFT STANDS AGAINST THE PLANE, told of two things that say it:
 * the draft's own record of the package it was opened on, and whether
 * an agent stands under its id. A DRAFT THAT WAS OPENED ON NO PACKAGE
 * IS A NEW AGENT'S, and it never goes over an agent of the plane: it
 * waits as soon as one is listed under its id, whatever else is known
 * of that agent. A draft that was opened on a package goes over that
 * package alone: where the agent runs another it is behind, and WHERE
 * THE PACKAGE THE AGENT RUNS COULD NOT BE READ, NOTHING SAYS THE DRAFT IS
 * NOT BEHIND, so it waits. Two things that are both unknown are never
 * taken for two that are the same.
 *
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
