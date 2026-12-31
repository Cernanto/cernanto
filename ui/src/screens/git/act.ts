// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { plane, wordsOf } from '../../api/plane.js';
import { keys, refreshWorkspace, useAskAgain } from '../../api/queries.js';
import { sendGitAct } from '../../api/streams.js';
import * as gateway from '../../gateway/sdk.gen.js';

// One act of the reader's on the namespace's repository: a clone, a
// pull, a commit. It is made by its own operation and followed as it
// runs, so the screen shows the lines the act tells as they come, and
// its refusal in the plane's own words where it is refused.

/** How an act stands on the screen that pressed it. */
export interface ActState {
  /** The word of the act that is being made, while one is. */
  running?: string | undefined;
  /** The id of the act's call, once a copy took it and while it runs:
   * the asks that the act raises are known by it. */
  callId?: string | undefined;
  /** The lines the act told, as they came. */
  lines: string[];
  /** The words of an act that was refused, or that failed. */
  trouble?: string | undefined;
}

/** What an act is made with. */
export interface ActOptions {
  /** A disconnect is a delete. */
  method?: 'DELETE';
  /** An act that may ask for a login asks the asks again as it runs. */
  asks?: boolean;
}

/** How a screen makes an act and shows it. */
export interface GitAct {
  state: ActState;
  /**
   * Makes one act and follows it. It answers the act's own answer, or
   * nothing where the act was refused or failed, with the words on
   * `state.trouble`.
   */
  run: <Result>(
    word: string,
    operation: string,
    body?: Record<string, unknown>,
    options?: ActOptions,
  ) => Promise<Result | undefined>;
  /** Takes the lines and the trouble of the last act off the screen. */
  clear: () => void;
  /** Stops the act that is being made, by cancelling its call. It is
   * for an act that changes nothing and waits for a person, a look at
   * a repository that asks for a login: an act that lands is never
   * stopped from the screen. */
  stop: () => void;
  /** Shows a refusal the screen itself met, as an act's is shown. */
  refuse: (words: string) => void;
}

/** Cancels a call. The request outlives the page where the page is
 * being left. */
function cancelCall(callId: string): void {
  void gateway.cancel({ client: plane, path: { callId }, keepalive: true }).catch(() => undefined);
}

/**
 * The acts of one screen: one at a time, each followed to its end. When
 * an act ends, however it ended, everything the screens show of the
 * repository and of the plane's agents is asked again: an act lands and
 * removes agents.
 * @returns The state, and the way to make an act.
 * @example const act = useGitAct(); void act.run('Pull', 'pull', { plan });
 */
export function useGitAct(): GitAct {
  const client = useQueryClient();
  const askAgain = useAskAgain();
  const [state, setState] = useState<ActState>({ lines: [] });
  const busy = useRef(false);
  // The call of the act that is being made, and whether the reader
  // stopped it.
  const called = useRef<string | undefined>(undefined);
  const stopped = useRef(false);
  const wasStopped = (): boolean => stopped.current;
  const run = useCallback(
    async <Result>(
      word: string,
      operation: string,
      body: Record<string, unknown> = {},
      options: ActOptions = {},
    ): Promise<Result | undefined> => {
      if (busy.current) return undefined;
      busy.current = true;
      called.current = undefined;
      stopped.current = false;
      setState({ running: word, lines: [] });
      const lines: string[] = [];
      try {
        const outcome = await sendGitAct<Result>(operation, body, {
          ...(options.method === undefined ? {} : { method: options.method }),
          onAccepted: (callId) => {
            called.current = callId;
            // A stop that was asked for before the plane named the call
            // is made now.
            if (wasStopped()) cancelCall(callId);
            setState({ running: word, lines: [...lines], callId });
          },
          onRecord: (record) => {
            // A login's ask is raised in the middle of the act: each record
            // is a moment to look for it.
            if (options.asks === true) void client.invalidateQueries({ queryKey: keys.gitAsks });
            if (record.kind !== 'log' || record.level === 'debug') return;
            lines.push(record.message);
            setState({ running: word, lines: [...lines], callId: called.current });
          },
        });
        if (outcome.state === 'completed') {
          setState({ lines });
          return outcome.result;
        }
        if (wasStopped()) {
          // The reader stopped it: there is nothing to tell.
          setState({ lines: [] });
          return undefined;
        }
        const trouble =
          outcome.state === 'failed'
            ? outcome.error.message
            : outcome.state === 'refused'
              ? outcome.error.message
              : `${wordsOf(outcome.error)} The operation may still be running on the platform.`;
        setState({ lines, trouble });
        return undefined;
      } finally {
        busy.current = false;
        called.current = undefined;
        void client.invalidateQueries({ queryKey: keys.git });
        refreshWorkspace(client);
        askAgain();
      }
    },
    [client, askAgain],
  );
  const clear = useCallback(() => {
    if (!busy.current) setState({ lines: [] });
  }, []);
  const stop = useCallback(() => {
    if (!busy.current) return;
    // The word is kept: where the plane has not named the call yet, the
    // call is stopped as soon as it has.
    stopped.current = true;
    if (called.current !== undefined) cancelCall(called.current);
  }, []);
  const refuse = useCallback((words: string) => {
    if (!busy.current) setState({ lines: [], trouble: words });
  }, []);
  return { state, run, clear, stop, refuse };
}
