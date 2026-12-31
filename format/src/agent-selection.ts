// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
/** One agent, one or more groups, or the whole namespace for ls and map. */
export interface AgentSelection {
  agent?: string;
  prefixes: string[];
}

/** Only a command without targets can select the entire namespace. */
export function agentSelection(targets: readonly string[]): AgentSelection {
  const first = targets[0];
  if (first === undefined) return { prefixes: [] };
  if (targets.length === 1 && !first.endsWith('/')) {
    if (!first.trim()) throw new Error('Give an agent ID or a prefix ending in /.');
    return { agent: first, prefixes: [] };
  }
  if (targets.some((value) => !value.endsWith('/'))) {
    throw new Error(
      'Choose one agent ID or give each prefix a trailing slash, as in shop/ billing/.',
    );
  }
  const prefixes = targets.map((value) => {
    const prefix = value.slice(0, -1);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(prefix)) {
      throw new Error('Give a prefix such as examples/workflows/.');
    }
    return prefix;
  });
  return { prefixes: [...new Set(prefixes)] };
}

export function selectionParameters({ agent, prefixes }: AgentSelection): {
  agent?: string;
  prefix?: string[];
} {
  return agent !== undefined ? { agent } : prefixes.length ? { prefix: prefixes } : {};
}
