// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import type { NotebookEmbed } from '../shared/notebook-embed.js';

// The bootstrap chooses the release before the client loads. Use the same
// rules when selecting the initial contents of that release's workspace.
export function invoiceLink(query: URLSearchParams) {
  return (
    query.get('desk') === 'invoice' &&
    !query.has('live') &&
    !query.has('exercise') &&
    !query.has('workspace')
  );
}

export function counterLink(hash: string) {
  return hash === '#/notebooks/release/people?at=3-call-the-counter-from-an-app';
}

export function supportLink(query: URLSearchParams, hash: string) {
  return (
    query.get('ns') === 'support-demo' &&
    /^#\/notebooks\/namespace\/support-follow-up\?at=(make-it-yours|3-answer-before-the-reminder)$/.test(
      hash,
    )
  );
}

export function readEmbed(hash: string): (NotebookEmbed & { ticket?: string }) | undefined {
  const match = /^#\/notebooks\/release\/([a-z0-9-]+)(?:\?([^#]+))?$/.exec(hash);
  const name = match?.[1];
  if (!name) return undefined;
  const query = new URLSearchParams(match[2]);
  for (const key of query.keys()) {
    if (
      !['from', 'to', 'setup', 'skip', 'at', 'commandsOnly', 'ticket'].includes(key) ||
      query.getAll(key).length !== 1
    )
      return undefined;
  }
  const number = (word: string) => (/^[1-9]\d*$/.test(word) ? Number(word) : NaN);
  const from = number(query.get('from') ?? '1') - 1;
  const until = query.get('to');
  const at = query.get('at');
  const ticket = query.get('ticket');
  if (
    ticket !== null &&
    (name !== 'investigate' || from !== 2 || until !== '3' || !/^IT-4[1-4]$/.test(ticket))
  )
    return undefined;
  const commandsOnly = query.get('commandsOnly');
  const skip = query
    .get('skip')
    ?.split(',')
    .map((word) => number(word) - 1);
  const setup =
    query
      .get('setup')
      ?.split(',')
      .map((word) => number(word) - 1) ?? [];
  if (
    !Number.isSafeInteger(from) ||
    (until !== null && (!Number.isSafeInteger(number(until)) || number(until) <= from)) ||
    setup.some((p, i) => !Number.isSafeInteger(p) || p >= from || p <= (setup[i - 1] ?? -1)) ||
    (skip &&
      (commandsOnly !== '1' ||
        until === null ||
        skip.some(
          (p, i) =>
            !Number.isSafeInteger(p) ||
            p <= from ||
            p >= number(until) - 1 ||
            p <= (skip[i - 1] ?? -1),
        ))) ||
    (commandsOnly !== null && commandsOnly !== '1') ||
    (at !== null && (commandsOnly !== null || !/^[a-z0-9_-]+$/.test(at)))
  )
    return undefined;
  return {
    name,
    from,
    setup,
    ...(skip ? { skip } : {}),
    commandsOnly: commandsOnly !== null,
    ...(until === null ? {} : { until: number(until) }),
    ...(at ? { at } : {}),
    ...(ticket ? { ticket } : {}),
  };
}
