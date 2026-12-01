// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The agents and the calls a text names, found so that each can be the
// way to its screen. A text of a command's output, or of a coding
// assistant's words, names an agent by its id and a call by the call's
// id, and neither is guessed: an id is taken only where it is exactly
// an agent the plane holds, and a call only where its id names one of
// them.

/** What a text names: an agent, or a call of one. */
export interface NamedPart {
  agent: string;
  /** The call's id, where the part names a call. */
  call?: string;
}

/** What may be an agent's id, words joined by slashes; or a call's id,
 * its agent's service, its version's port and its own mark. */
const NAMED =
  /([A-Za-z0-9_]+:\d{4,5}:[ck]-[A-Za-z0-9=._~-]+(?::[0-9a-f]{8,})?|[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)+)/g;

/** The name a call's id carries for its agent: the agent's id with
 * every sign that is no letter and no digit written as an underscore. */
function serviceOf(agentId: string): string {
  return agentId.replaceAll(/[^A-Za-z0-9]/g, '_');
}

const services = new WeakMap<ReadonlySet<string>, Map<string, string | null>>();

/** The plane's agents by the name a call's id carries for them. Two
 * agents that share a name are no way to either. */
function byService(agents: ReadonlySet<string>): Map<string, string | null> {
  const known = services.get(agents);
  if (known !== undefined) return known;
  const made = new Map<string, string | null>();
  for (const id of agents) {
    const service = serviceOf(id);
    made.set(service, made.has(service) ? null : id);
  }
  services.set(agents, made);
  return made;
}

/**
 * A text in its parts: the words as they are, and between them what
 * names an agent of the plane or a call of one.
 */
export function linksIn(text: string, agents: ReadonlySet<string>): (string | NamedPart)[] {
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
      const agent = byService(agents).get(name.slice(0, name.indexOf(':')));
      if (agent === undefined || agent === null) words(part);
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
