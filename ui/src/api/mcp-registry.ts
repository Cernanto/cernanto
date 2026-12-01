// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { mcpOffers, mcpSearchAddress, searchesOf } from '@cernanto/package-format/browser';
import type { McpOffer } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

// The MCP Registry's read side, searched by the browser itself: what
// stands in a field while it searches servers goes to the registry, as
// any search of it does, and nothing of the plane goes with it. What a
// text is searched by and what an answer offers are the client kit's,
// so this screen and `cernanto search` answer a text alike.

/** How long the typing rests before a text is searched. */
const REST = 300;

/** No offer: one list, so a field that holds none is not drawn again for it. */
const NONE: McpOffer[] = [];

async function answerOf(search: string, signal: AbortSignal): Promise<unknown> {
  try {
    const response = await fetch(mcpSearchAddress(search), { signal, credentials: 'omit' });
    return response.ok ? ((await response.json()) as unknown) : undefined;
  } catch (error) {
    if (signal.aborted) throw error;
    // A search that did not answer finds nothing; the others still stand.
    return undefined;
  }
}

/** What the registry offers for a typed text, by every search the text is made by. */
export async function searchMcpRegistry(text: string, signal: AbortSignal): Promise<McpOffer[]> {
  return mcpOffers(await Promise.all(searchesOf(text).map((search) => answerOf(search, signal))));
}

/**
 * The registry's offers for the text in a field, searched once the
 * typing rests. The offers are the standing text's alone: while a text
 * waits to be searched, or is being searched, there are none.
 */
export function useMcpSearch(
  text: string,
  enabled: boolean,
): { offers: McpOffer[]; searching: boolean } {
  const typed = text.trim();
  const [rested, setRested] = useState(typed);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRested(typed);
    }, REST);
    return () => {
      window.clearTimeout(timer);
    };
  }, [typed]);
  const searched = enabled && searchesOf(typed).length > 0;
  // A text is searched only while it is the one in the field: one that
  // was there a moment before, and has not rested yet, is never sent.
  const standing = rested === typed;
  const query = useQuery({
    queryKey: ['mcp-search', rested],
    queryFn: ({ signal }) => searchMcpRegistry(rested, signal),
    enabled: searched && standing,
    staleTime: 300_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return {
    offers: searched && standing ? (query.data ?? NONE) : NONE,
    searching: searched && (!standing || query.isFetching),
  };
}
