// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The agents and the calls a text names, found so that each can be the
// way to its screen. A text of a command's output, or of a coding
// assistant's words, names an agent by its id and a call by the call's
// id, and neither is guessed: an id is taken only where it is exactly
// an agent the plane holds, and a call only where its id names one of
// them.

import { ALL_NAMESPACES, NAMESPACE } from '../state/namespace.js';
import { nameOnPage } from './namespaces.js';

/** What a text names: an agent, or a call of one. */
export interface NamedPart {
  agent: string;
  /** The call's id, where the part names a call. */
  call?: string;
}

/** What may be a call's id, its agent's whole id, its version's port
 * and its own mark; or an agent's id, words joined by slashes. A call's
 * id begins with an agent's id, so it is looked for first. */
const NAMED =
  /([a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*:\d{4,5}:[ck]-[A-Za-z0-9=._~-]+(?::[0-9a-f]{8,})?|[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)+)/g;

/**
 * A text in its parts: the words as they are, and between them what
 * names an agent of the plane or a call of one. An agent is named by
 * its id as the page writes it; a call's id begins with its agent's
 * whole id, the namespace before the id, which the page reads back to
 * the id it writes for that agent.
 *
 * @param text - The text.
 * @param agents - The ids the page writes for the agents a text may name.
 * @param page - The namespace the page stands in, and whether it shows every one.
 */
export function linksIn(
  text: string,
  agents: ReadonlySet<string>,
  page: { namespace: string; all: boolean } = { namespace: NAMESPACE, all: ALL_NAMESPACES },
): (string | NamedPart)[] {
  if (agents.size === 0 || !(text.includes('/') || text.includes(':'))) return [text];
  const parts = text.split(NAMED);
  if (parts.length === 1) return [text];
  const out: (string | NamedPart)[] = [];
  const words = (said: string): void => {
    if (said === '') return;
    const last = out.at(-1);
    if (typeof last === 'string') out[out.length - 1] = last + said;
    else out.push(said);
  };
  parts.forEach((part, index) => {
    if (index % 2 === 0) {
      words(part);
      return;
    }
    // A sentence's own mark after a name is no part of it.
    const name = part.replace(/[._-]+$/, '');
    const rest = part.slice(name.length);
    if (name.includes(':')) {
      // A call's id begins with its agent's whole id, as it is.
      const agent = nameOnPage(name.slice(0, name.indexOf(':')), page);
      if (agent === undefined || !agents.has(agent)) words(part);
      else {
        out.push({ agent, call: name });
        words(rest);
      }
      return;
    }
    if (agents.has(part)) out.push({ agent: part });
    else if (agents.has(name)) {
      out.push({ agent: name });
      words(rest);
    } else words(part);
  });
  return out;
}
