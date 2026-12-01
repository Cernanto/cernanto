// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { linksIn } from '../model/links.js';

const LINK =
  'underline decoration-line-strong decoration-1 underline-offset-2 hover:decoration-ink';

/** The way to an agent, around its id as a text names it. */
export function AgentLink({ id, children }: { id: string; children?: ReactNode }): ReactNode {
  return (
    <Link to="/agents/$" params={{ _splat: id }} className={LINK}>
      {children ?? id}
    </Link>
  );
}

/**
 * A text with the plane's agents in it as ways to them, and the calls
 * of those agents as ways to the calls. An id is a link where it is
 * exactly an agent the plane holds, and a call's id where it names one
 * of them, so nothing is guessed: a path that goes on past an id names
 * a file, and stays the text it is.
 */
export function withAgents(text: string, agents: ReadonlySet<string> | undefined): ReactNode[] {
  if (agents === undefined) return [text];
  return linksIn(text, agents).map((part, index) => {
    if (typeof part === 'string') return part;
    if (part.call === undefined) return <AgentLink key={index} id={part.agent} />;
    return (
      <Link
        key={index}
        to="/agents/$"
        params={{ _splat: part.agent }}
        search={{ tab: 'calls', call: part.call }}
        className={LINK}
      >
        {part.call}
      </Link>
    );
  });
}

/** A text with the plane's agents in it as ways to them. */
export function WithAgents({
  text,
  agents,
}: {
  text: string;
  agents: ReadonlySet<string> | undefined;
}): ReactNode {
  return withAgents(text, agents);
}
