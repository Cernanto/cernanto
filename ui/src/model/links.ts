// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Link agent and call IDs in command output and assistant messages only when the agent is known
// to this page. Leave other text intact.

import { ALL_NAMESPACES, NAMESPACE } from '../state/namespace.js';
import { nameOnPage } from './namespaces.js';

/** A link to an agent or one of its calls. */
export interface NamedPart {
  agent: string;
  /** Present only for links to a specific call. */
  call?: string;
}

/**
 * Match call IDs before agent IDs because a call ID starts with its agent's full ID. The next
 * fields identify the version port and the call itself.
 */
const NAMED =
  /([a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*:\d{4,5}:[ck]-[A-Za-z0-9=._~-]+(?::[0-9a-f]{8,})?|[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)+)/g;

/**
 * Split text into plain fragments and links. Resolve the namespace prefix of a call ID relative
 * to this page before checking whether the agent exists.
 * @param text - The text.
 * @param agents - Agent IDs as displayed on this page.
 * @param page - Current namespace and whether the page spans all namespaces.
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
    // Keep trailing punctuation outside the link.
    const name = part.replace(/[._-]+$/, '');
    const rest = part.slice(name.length);
    if (name.includes(':')) {
      // Interpret the full ID before the colon in this page's namespace.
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
