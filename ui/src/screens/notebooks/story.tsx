// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import type { Conversation } from '../../model/conversation.js';
import { itemsOf } from '../../model/conversation.js';
import { dayKey } from '../../model/time.js';
import { useClock } from '../../state/prefs.js';
import { CallHead, MessageRow } from '../agent/trace/message.js';
import type { Depth } from '../agent/trace/message.js';

/** How many of a conversation's last items a cell draws before it asks. */
const ITEMS_SHOWN = 40;

/**
 * A call's conversation under its cell, drawn by the Trace tab's own
 * messages, from the side of the one who asked: the request on the
 * right, as one's own words stand in a chat, and the agent with
 * whoever it talks with on the left, each under its picture and name.
 * A long one shows its last messages, and the whole of it is on the
 * agent's own screen.
 */
export function CallStory({
  conversation,
  ownCall,
}: {
  conversation: Conversation;
  /** The call the reader's own cell made. */
  ownCall: string | undefined;
}): ReactNode {
  const [clock] = useClock();
  const [wholes, setWholes] = useState<ReadonlySet<string>>(new Set());
  const [depths, setDepths] = useState<ReadonlyMap<string, Depth>>(new Map());
  const [all, setAll] = useState(false);
  // The conversation is one object that grows; how much it took in says when.
  const arrived = conversation.arrived;
  // A cell's call is of one moment: the line that parts two days is left to the agent's own screen.
  const items = useMemo(
    () =>
      itemsOf(conversation, (at) => dayKey(at, clock), false).filter((item) => item.type !== 'day'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation, arrived, clock],
  );
  const shown = all ? items : items.slice(-ITEMS_SHOWN);
  if (items.length === 0) return null;
  return (
    // The first line stands level with the cell's number: the room the Trace tab leaves over a call, between
    // two calls of a history, is left out over the first.
    <div className="flex flex-col [&>:first-child]:pt-0">
      {items.length > shown.length && (
        <button
          type="button"
          className="self-start py-1 text-xs text-ink-muted underline hover:text-ink"
          onClick={() => {
            setAll(true);
          }}
        >
          {String(items.length - shown.length)} earlier lines
        </button>
      )}
      {shown.map((item) => {
        if (item.type === 'call') {
          return (
            <CallHead
              key={item.key}
              call={item.call}
              own={item.call.callId === ownCall}
              dimmed={false}
            />
          );
        }
        const message = item.message;
        const own = message.callId === ownCall;
        return (
          <MessageRow
            key={item.key}
            message={message}
            head={item.head}
            tag={item.tag}
            quoted={item.quoted}
            call={conversation.calls.get(message.callId)}
            // No party's messages go unnamed: the reader stands beside the conversation, on the asker's side.
            open=""
            stand="caller"
            own={own}
            ownAnswer={own && message.kind === 'answer'}
            depth={depths.get(message.key) ?? 'plain'}
            detail={undefined}
            whole={wholes.has(message.key)}
            dimmed={false}
            lit={false}
            actions={{
              onDepth: (next) => {
                setDepths((previous) => {
                  const out = new Map(previous);
                  if (next === 'plain') out.delete(message.key);
                  else out.set(message.key, next);
                  return out;
                });
              },
            }}
            onWhole={(whole) => {
              setWholes((previous) => {
                const out = new Set(previous);
                if (whole) out.add(message.key);
                else out.delete(message.key);
                return out;
              });
            }}
            onChoose={() => undefined}
            onJump={() => undefined}
          />
        );
      })}
    </div>
  );
}
