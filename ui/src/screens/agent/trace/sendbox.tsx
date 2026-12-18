// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { commandOfLine, fileNameOf, quotedWord } from '@cernanto/package-format/browser';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { wordsOf } from '../../../api/plane.js';
import { CallForm } from '../../../components/call-form/form.js';
import type { Inside } from '../../../components/call-form/form.js';
import { aKind, spoken } from '../../../model/agent.js';
import {
  editCall,
  prepareCall,
  readingOf,
  references,
  replayLine,
} from '../../../model/call-form.js';
import { heldBecause, RecordedInput } from '../../../model/contract.js';
import type { FunctionCard } from '../../../model/contract.js';
import { composing } from '../../../model/keys.js';
import { isPlayground } from '../../../model/plane.js';
import { NAMESPACE } from '../../../state/namespace.js';
import { readInputFile } from '../../../state/notebooks.js';
import { usePlane } from '../../../state/plane.js';
import { getPref, setPref } from '../../../state/prefs.js';
import { CopyButton } from './body.js';

/** A call loaded into the box: its function and what it was asked. */
export interface Loaded {
  function: string;
  args: unknown;
  /** Changes at every loading, so the same call can be loaded twice. */
  stamp: number;
}

/** Trace owns the conversation, transient files and replay. The call itself
 * is edited and read by the same components as a command on the sheet. */
export function SendBox({
  agentId,
  kind,
  contractHash,
  cards,
  onSend,
  inside,
  loaded,
  onLoaded,
  onTouched,
}: {
  agentId: string;
  /** The agent's kind, as the plane lists it now: what was typed while
   * the agent was another kind is sent nowhere before the reader chose. */
  kind: string;
  /** The contract the cards were read from, by the sha256 hex of its
   * text. What is typed is typed against it, stays with it until the
   * reader chose the function again, and is sent under it, so the plane
   * refuses what was typed against a contract the agent has no more. */
  contractHash: string | undefined;
  cards: FunctionCard[];
  /** Sends a call: its arguments as the wire carries them, the contract
   * they were typed against, and the arguments as its message shows
   * them, a held file by its name and size. */
  onSend: (
    card: FunctionCard,
    args: unknown,
    contractHash: string | undefined,
    shown: unknown,
  ) => void;
  inside?: Inside | undefined;
  loaded?: Loaded | undefined;
  /** Hears that a loading was taken, so that it is taken once. */
  onLoaded?: () => void;
  /** Hears that the reader touched the box, by a key or a press inside
   * it: what was asked of the box before that, and is not yet answered,
   * is theirs to overrule. */
  onTouched?: () => void;
}): ReactNode {
  const [plane] = usePlane();
  const playground = isPlayground(plane);

  const lastKey = `send.last.${agentId}`;
  const first = cards[0]?.name ?? '';
  const [picked, setPicked] = useState(() => {
    const kept = getPref<string | null>(lastKey, null);
    return cards.find((f) => f.name === kept)?.name ?? first;
  });
  // Only the form edits the draft. The Trace tab owns the agent and module target.
  const start = (name: string): string =>
    `cernanto call ${quotedWord(agentId)} ${quotedWord(name)}`;
  const [line, setLine] = useState(() => start(picked));
  const [error, setError] = useState<string>();
  const [notLoaded, setNotLoaded] = useState<Loaded>();
  const [recorded, setRecorded] = useState<RecordedInput>();
  const [stamp, setStamp] = useState(0);
  const [sending, setSending] = useState(false);
  const history = useRef(new Map<string, string[]>());
  const [recalled, setRecalled] = useState(-1);
  const local = useRef(new Map<string, Uint8Array>());
  const counter = useRef(0);
  const keepFile = (name: string, bytes: Uint8Array): string => {
    const path = 'local/' + String(++counter.current) + '/' + name;
    local.current.set(path, bytes);
    return path;
  };
  const command = commandOfLine(line);
  const named = command.kind === 'call' ? command : undefined;
  const found = cards.find((entry) => entry.name === picked);
  const laidOut = useRef({ card: found, kind, contractHash });
  const held = heldBecause(
    laidOut.current,
    { kind, contractHash, found: !!found },
    line !== start(picked),
  );
  if (!held) laidOut.current = { card: found, kind, contractHash };
  const { card, kind: wasKind, contractHash: hash } = laidOut.current;
  const problem =
    command.kind === 'refused'
      ? command.why
      : !named ||
          named.agent !== agentId ||
          (named.namespace !== undefined && named.namespace !== NAMESPACE)
        ? `Trace can only call ${agentId} in this namespace.`
        : named.fn !== picked
          ? `Choose a function of ${agentId}.`
          : undefined;
  const blocked = !!held || !!problem || (!!inside && !inside.chosen);
  // A resolution can finish after a navigation, a new draft or a contract change.
  const current = useRef({ line, blocked, hash, inside: inside?.chosen });
  current.current = { line, blocked, hash, inside: inside?.chosen };
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const replace = (next: string, evidence?: RecordedInput): void => {
    setLine(next);
    setError(undefined);
    setRecalled(-1);
    const read = commandOfLine(next);
    if (read.kind !== 'call' || read.agent !== agentId) return;
    if (read.fn !== picked || next === start(picked)) setRecorded(undefined);
    else if (evidence) setRecorded(evidence);
    if (read.fn !== picked && cards.some((c) => c.name === read.fn) && !held) {
      setPicked(read.fn);
      setPref(lastKey, read.fn);
    }
    const used = new Set(references(read).map((f) => f.path));
    for (const path of local.current.keys()) if (!used.has(path)) local.current.delete(path);
  };
  const reset = (name: string, next: string, input?: RecordedInput): void => {
    laidOut.current = { card: cards.find((f) => f.name === name), kind, contractHash };
    setPicked(name);
    setPref(lastKey, name);
    replace(next);
    setRecorded(input);
    setStamp((n) => n + 1);
  };
  useEffect(() => {
    if (held === 'gone' && line === start(picked) && first) reset(first, start(first));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, first, line, picked]);
  useEffect(() => {
    if (!loaded) return;
    const target = cards.find((f) => f.name === loaded.function);
    const input =
      loaded.args instanceof RecordedInput ? loaded.args : new RecordedInput(loaded.args);
    setNotLoaded(target ? undefined : { ...loaded, args: input.value });
    if (target)
      reset(target.name, replayLine(start(target.name), target, input.value, keepFile), input);
    onLoaded?.();
    // A single load is consumed once, including repeated loads of the same call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded?.stamp]);

  const send = async (): Promise<void> => {
    if (!named || !card || blocked || sending) return;
    setError(undefined);
    setSending(true);
    try {
      const args = await prepareCall(
        named,
        readingOf(card),
        async (path) => local.current.get(path) ?? readInputFile(path),
        recorded,
      );
      const now = current.current;
      if (
        !mounted.current ||
        now.line !== line ||
        now.blocked ||
        now.hash !== hash ||
        now.inside !== inside?.chosen
      )
        return;
      const files = references(named);
      if (!files.length) {
        const previous = history.current.get(card.name) ?? [];
        history.current.set(card.name, [...previous, line].slice(-20));
      }
      const shown = files.length
        ? files.map((f) => (f.place || 'Arguments') + ' = ' + fileNameOf(f.path)).join(', ')
        : args;
      onSend(card, args, hash, shown);
      replace(start(card.name));
    } catch (e) {
      if (current.current.line === line) setError(wordsOf(e));
    } finally {
      setSending(false);
    }
  };
  if (!card) return null;
  const onLineKey = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (composing(event)) return;
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      playground
    ) {
      event.preventDefault();
      void send();
    }
    const previous = history.current.get(picked) ?? [];
    if (
      event.key === 'ArrowUp' &&
      (!event.currentTarget.value || recalled >= 0) &&
      previous.length
    ) {
      event.preventDefault();
      const index = recalled < 0 ? previous.length - 1 : Math.max(0, recalled - 1);
      setRecalled(index);
      setRecorded(undefined);
      setLine(previous[index] ?? start(picked));
    } else if (event.key === 'ArrowDown' && recalled >= 0) {
      event.preventDefault();
      setRecalled(recalled + 1 >= previous.length ? -1 : recalled + 1);
      setLine(previous[recalled + 1] ?? start(picked));
    }
  };
  return (
    <div
      className="flex max-h-[min(60vh,75%)] [--call-page-height:calc(60dvh_-_10rem)] min-h-0 shrink-0 flex-col px-3 pt-1 pb-3 sm:px-6"
      onKeyDownCapture={onTouched}
      onPointerDownCapture={onTouched}
      onKeyDown={(event) => {
        if (composing(event)) return;
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          void send();
        }
      }}
    >
      <CallForm
        key={picked + ':' + String(stamp)}
        line={line}
        recorded={recorded}
        card={card}
        cards={cards}
        disabled={blocked || sending}
        edit={replace}
        run={() => {
          void send();
        }}
        onLineKey={onLineKey}
        local={(path) => local.current.get(path)}
        upload={async (file) => keepFile(file.name, new Uint8Array(await file.arrayBuffer()))}
        inside={inside}
        {...(held
          ? {
              choose: (name: string) => {
                reset(name, editCall(line, { fn: name }));
              },
            }
          : {})}
        notice={
          <>
            {held && (
              <p role="alert" className="pt-1 text-xs text-bad">
                {held === 'gone'
                  ? `${card.spoken} is no longer a function of this agent.`
                  : held === 'redeployed'
                    ? `${agentId} was deployed again under a different contract.`
                    : `${agentId} is ${aKind(kind)} now and was ${aKind(wasKind)} when you wrote this.`}{' '}
                Choose the function again to review your arguments.
              </p>
            )}
            {(problem || error) && (
              <p role="alert" className="pt-1 text-xs text-bad">
                {problem ?? error}
              </p>
            )}
            {notLoaded !== undefined && (
              <div role="alert" className="flex items-start gap-1 px-1.5 pt-1.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="text-bad">
                    {spoken(notLoaded.function)} is no longer a function of this agent. Nothing was
                    loaded: the box calls {card.spoken}, as before.
                  </p>
                  {notLoaded.args !== undefined && (
                    <p className="mt-0.5 text-ink-secondary">
                      What the call was asked:{' '}
                      <span className="mono line-clamp-3 break-all text-ink">
                        {JSON.stringify(notLoaded.args)}
                      </span>
                    </p>
                  )}
                </div>
                {notLoaded.args !== undefined && (
                  <CopyButton
                    text={() => JSON.stringify(notLoaded.args, null, 2)}
                    label="Copy what the call was asked"
                  />
                )}
                <button
                  type="button"
                  aria-label="Close this line"
                  onClick={() => {
                    setNotLoaded(undefined);
                  }}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </>
        }
      />
    </div>
  );
}
