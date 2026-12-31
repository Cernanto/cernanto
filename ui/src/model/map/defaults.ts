// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { Standing } from './picture.js';

// THE DEFAULT OF AN INTERFACE IS ITS SETTING, AND NOTHING ELSE. With no
// setting no agent is the default, however many implement the
// interface. Who answered a call is another fact, read off the calls:
// a source may name an implementor itself, as a fallback, so an agent
// that is not the default may answer, and the default may answer none.

/** How an agent that answered stands to the interface's setting, in words. */
export function defaultWord(setting: string | undefined, answerer: string): string {
  if (setting === undefined) return 'no default is set';
  return setting === answerer ? 'the default' : 'not the default';
}

/** What is known of a line from an interface to an agent that implements it. */
export interface ImplementorFacts {
  /** How the line stands against the plane. */
  standing: Standing;
  /** Whether the interface's setting names this agent. */
  isDefault: boolean;
  /** Whether the plane itself binds the interface, by the store it runs on. */
  bound: boolean;
  /** The hash of the interface's contract the implementor was compiled against, as its entry says it. */
  stamped: string | undefined;
  /** The hash of the contract the interface carries now. */
  contract: string | undefined;
  /** The hashes of the earlier contracts the interface's present one stands for. */
  compatible: readonly string[];
}

/** Whether an implementor may be made the default now, and why not. */
export type DefaultOffer =
  { offered: true } | { offered: false; why: 'default' | 'bound' | 'draft' | 'earlier' | 'unread' };

/** A hash as it is compared: with no word of its kind before it. */
function bare(hash: string): string {
  return hash.replace(/^sha256:/, '');
}

/**
 * Whether an implementor may be made its interface's default now. The
 * write reaches the plane at once and needs no compile, so it is held
 * to what the plane has: it is offered only for an agent the plane has
 * deployed as an implementor of the interface's contract as it stands.
 * A line a draft added has no agent behind it on the plane yet, and an
 * implementor that was compiled against an earlier contract would not
 * be bound.
 *
 * @example makeDefaultOffer({ ...facts, standing: 'draft' }); // { offered: false, why: 'draft' }
 */
export function makeDefaultOffer(facts: ImplementorFacts): DefaultOffer {
  if (facts.bound) return { offered: false, why: 'bound' };
  if (facts.isDefault) return { offered: false, why: 'default' };
  if (facts.standing !== 'plane') return { offered: false, why: 'draft' };
  if (facts.stamped === undefined || facts.contract === undefined) {
    return { offered: false, why: 'unread' };
  }
  const stamped = bare(facts.stamped);
  const stands = stamped === bare(facts.contract) || facts.compatible.map(bare).includes(stamped);
  return stands ? { offered: true } : { offered: false, why: 'earlier' };
}

/** Why an implementor cannot be made the default now, in words; nothing where the reason needs none. */
export function defaultRefusal(
  why: Exclude<DefaultOffer, { offered: true }>['why'],
  agent: string,
  face: string,
): string | undefined {
  if (why === 'draft') {
    return `Deploy ${agent} first. It doesn't implement ${face} on the platform yet.`;
  }
  if (why === 'earlier') {
    return `${agent} implements an earlier contract of ${face}: deploy it again before it is made the default.`;
  }
  if (why === 'bound') return 'Bound by the platform, by the store it runs on.';
  return undefined;
}
