// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';

import { CopyButton } from '../../screens/agent/trace/body.js';
import { AgentLink } from '../agent-links.js';
import { Avatar, cx, Tip } from '../ui.js';
import { composing } from '../../model/keys.js';
import { commandPieces } from '../../model/notebook-command.js';
import type { CommandInk } from '../../model/notebook-command.js';
import { offersAt, withOffer } from '../../model/notebook-help.js';
import type { HelpAgent, HelpFunction } from '../../model/notebook-help.js';

import '../../styles/notebook.css';

// A CELL'S COMMAND, AS IT READS AND AS IT IS TYPED. The text is the
// command, one line of a terminal, written in the colours code is
// written in. While it is typed the field offers what can come next, in
// a list under it; it offers and decides nothing, and typing runs
// nothing.

/** A shared handoff for text and command editors. The parent pins the
 * source at the first input and checks it before any commit or cleanup. */
export interface PendingEditor {
  current: (() => boolean) | undefined;
  input: () => void;
  canCommit: () => boolean;
  finish: () => void;
}

/** What a command field reads its offers from. */
export interface Helps {
  agents: readonly HelpAgent[];
  functionsOf: (agent: string) => readonly HelpFunction[] | undefined;
  /** Asks for an agent's contract, so that its functions can be offered. */
  askFor: (agent: string) => void;
}

/** The colour each part of a command is written in. */
const INK: Record<CommandInk, CSSProperties | undefined> = {
  program: { color: 'var(--ink-muted)' },
  verb: { color: 'var(--nb-keyword)', fontWeight: 600 },
  agent: { color: 'var(--nb-variable)' },
  function: { color: 'var(--nb-function)' },
  name: { color: 'var(--nb-variable)' },
  value: undefined,
  number: undefined,
  option: { color: 'var(--ink-secondary)' },
  string: undefined,
  remark: { color: 'var(--ink-muted)', fontStyle: 'italic' },
  plain: undefined,
};

/** How a command is set: one type for the command as it reads and as it is typed, so that the two lie on each other. */
const SET =
  'mono m-0 block w-full px-2 py-[5px] text-[13px] leading-[17px] break-words whitespace-pre-wrap';

/**
 * A command in its colours. Where the plane's agents are given, an
 * agent it names has its picture before its id, and the id is the way
 * to the agent.
 */
export function CommandText({
  command,
  agents,
}: {
  command: string;
  agents?: ReadonlySet<string> | undefined;
}): ReactNode {
  const pieces = useMemo(() => commandPieces(command), [command]);
  return (
    <>
      {pieces.map((piece, index) => {
        if (piece.ink === 'agent' && agents?.has(piece.text) === true) {
          return (
            <span key={index} className="whitespace-nowrap" style={INK.agent}>
              {/* The picture is larger than the line is tall, so that its two letters read: it stands in the
                  middle of the line and takes no room above or under it. */}
              <span className="-my-[2px] mr-1 inline-flex -translate-y-px align-middle">
                <Avatar agentId={piece.text} size={20} />
              </span>
              <AgentLink id={piece.text} />
            </span>
          );
        }
        return (
          <span key={index} style={INK[piece.ink]}>
            {piece.text}
          </span>
        );
      })}
    </>
  );
}

/** A command as it reads, in the block of a cell that is not being typed in. */
export function CommandShown({
  command,
  agents,
  hasForm,
}: {
  command: string;
  agents: ReadonlySet<string>;
  hasForm: boolean;
}): ReactNode {
  const id = useId();
  const line = useRef<HTMLPreElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    const node = line.current;
    if (!node || !hasForm) return;
    const measure = (): void => {
      // Test the single line with room for Copy alone. The disclosure
      // must not make an otherwise short command overflow.
      node.classList.add('nb-measure-command');
      const overflows = node.scrollWidth > node.clientWidth;
      node.classList.remove('nb-measure-command');
      setOverflow(overflows);
      if (!overflows) setExpanded(false);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node, { box: 'border-box' });
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [hasForm, command, agents]);
  const toggle = expanded ? 'Collapse command' : 'Show full command';
  return (
    <>
      <pre
        ref={line}
        id={id}
        className={cx(
          SET,
          'text-ink',
          !hasForm && 'max-h-[min(18dvh,9rem)] overflow-y-auto',
          hasForm && !expanded && 'nb-command-preview',
          hasForm && overflow ? 'pr-[52px]' : 'pr-[28px]',
        )}
      >
        <CommandText command={command} agents={agents} />
        {/* An empty command keeps the height of a line. */}
        {command === '' && '​'}
      </pre>
      <span
        className="absolute top-px right-0.5 flex"
        onMouseDown={(event) => {
          event.stopPropagation();
        }}
      >
        {hasForm && overflow && (
          <Tip label={toggle}>
            <button
              type="button"
              aria-label={toggle}
              aria-controls={id}
              aria-expanded={expanded}
              className="inline-flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-hover hover:text-ink"
              onClick={(event) => {
                event.stopPropagation();
                setExpanded(!expanded);
              }}
            >
              <ChevronDown
                size={16}
                className={cx('motion-safe:transition-transform', expanded && 'rotate-180')}
              />
            </button>
          </Tip>
        )}
        <CopyButton text={command} label="Copy command" />
      </span>
    </>
  );
}

/** A cell's command, in a field that writes it in its colours and offers what can come next. */
export function CommandField({
  value,
  helps,
  files,
  label,
  hasForm,
  onCommit,
  pendingEditor,
  onEscape,
}: {
  value: string;
  helps: Helps;
  /** The paths of the notebook's files. */
  files: readonly string[];
  label: string;
  hasForm: boolean;
  /** Takes the command as it was typed: when the field is left, and before the cell's own keys run it. */
  onCommit: (text: string) => boolean;
  pendingEditor: PendingEditor;
  /** The reader left the typing with Escape. */
  onEscape: () => void;
}): ReactNode {
  const field = useRef<HTMLTextAreaElement>(null);
  const ink = useRef<HTMLPreElement>(null);
  const [above, setAbove] = useState(false);
  const committed = useRef(value);
  const [text, setText] = useState(value);
  // An edit made through the fields also updates a command left in edit mode.
  if (value !== committed.current) {
    committed.current = value;
    setText(value);
  }
  const [caret, setCaret] = useState(value.length);
  // Restore the completion's caret as React writes that value. Waiting
  // for another frame can move the caret in the middle of later typing.
  const selection = useRef<ReturnType<typeof withOffer> | undefined>(undefined);
  useLayoutEffect(() => {
    const next = selection.current;
    if (!next) return;
    selection.current = undefined;
    if (text !== next.text) return;
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(next.caret, next.caret);
  });
  const [chosen, setChosen] = useState(0);
  const [shut, setShut] = useState(true);
  useEffect(() => {
    const node = field.current;
    if (node === null) return;
    node.focus({ preventScroll: true });
    node.setSelectionRange(node.value.length, node.value.length);
  }, []);
  // Keep the highlighted text aligned with the caret in long commands.
  useLayoutEffect(() => {
    const node = field.current;
    if (!node || !ink.current) return;
    ink.current.scrollTop = node.scrollTop;
    const box = node.getBoundingClientRect();
    setAbove(box.bottom + 280 > window.innerHeight && box.top > 280);
  }, [text]);

  const offered = useMemo(
    () =>
      shut
        ? undefined
        : offersAt(text, caret, { agents: helps.agents, functionsOf: helps.functionsOf, files }),
    [shut, text, caret, helps.agents, helps.functionsOf, files],
  );
  const awaited = offered?.awaits;
  const askFor = helps.askFor;
  useEffect(() => {
    if (awaited !== undefined) askFor(awaited);
  }, [awaited, askFor]);
  const offers = offered?.offers ?? [];
  const at = Math.min(chosen, Math.max(0, offers.length - 1));

  const commit = (): boolean => {
    if (!pendingEditor.canCommit()) return false;
    const now = text.trim();
    if (now !== committed.current.trim()) {
      if (!onCommit(now)) return false;
      committed.current = now;
    }
    pendingEditor.finish();
    return true;
  };
  useLayoutEffect(() => {
    pendingEditor.current = commit;
    return () => {
      if (pendingEditor.current === commit) pendingEditor.current = undefined;
    };
  });
  // A field that goes away with a text nobody took hands it over: a press on another cell takes the
  // field off the page before the browser tells it that it lost the keys.
  const last = useRef(commit);
  useEffect(() => {
    last.current = commit;
  });
  useEffect(
    () => () => {
      last.current();
    },
    [],
  );
  const set = (next: string, where: number): void => {
    // A command is one line: a pasted line end is a space.
    const line = next.replace(/\\\r?\n\s*/g, ' ').replace(/\s*\n\s*/g, ' ');
    pendingEditor.input();
    setText(line);
    setCaret(Math.min(where, line.length));
    setChosen(0);
    setShut(false);
  };
  const take = (index: number): void => {
    const offer = offers[index];
    if (offer === undefined || offered === undefined) return;
    const next = withOffer(text, offered, offer);
    selection.current = next;
    set(next.text, next.caret);
  };
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (composing(event)) {
      event.stopPropagation();
      return;
    }
    if (
      event.key === 'Enter' &&
      (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
    ) {
      // The cell's own keys run it: the command is taken first, and the keys go on to the sheet.
      if (!commit()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (offers.length > 0 && !shut) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        setChosen((at + 1) % offers.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setChosen((at - 1 + offers.length) % offers.length);
        return;
      }
      if (event.key === 'Tab' || event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        take(at);
        return;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!shut && offers.length > 0) {
        setShut(true);
        return;
      }
      commit();
      onEscape();
      return;
    }
    if (event.key === 'Enter') event.preventDefault();
    // The save key is the notebook's: the command is taken first, and the key goes on to the sheet.
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      if (!commit()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    // A key typed in the field is the field's own: the sheet's keys act on a cell, never on its text.
    event.stopPropagation();
  };
  return (
    <div className="relative">
      <pre
        aria-hidden="true"
        ref={ink}
        className={cx(
          SET,
          'pointer-events-none overflow-hidden text-ink',
          !hasForm && 'max-h-[min(18dvh,9rem)]',
        )}
      >
        <CommandText command={text} />
        {'​'}
      </pre>
      <textarea
        ref={field}
        aria-label={label}
        rows={1}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        value={text}
        onChange={(event) => {
          set(event.target.value, event.target.selectionStart);
        }}
        onSelect={(event) => {
          setCaret(event.currentTarget.selectionStart);
        }}
        onBlur={() => {
          setShut(true);
          commit();
        }}
        onKeyDown={keys}
        onScroll={(event) => {
          if (ink.current) ink.current.scrollTop = event.currentTarget.scrollTop;
        }}
        // The letters are drawn by the layer under the field, in their colours: the field draws the caret alone.
        className={cx(
          SET,
          'absolute inset-0 h-full resize-none overflow-y-auto bg-transparent text-transparent caret-[var(--ink)] outline-none',
        )}
      />
      {!shut && (offers.length > 0 || awaited !== undefined) && (
        <ul
          role="listbox"
          aria-label="What can come next"
          className={cx(
            'sheet absolute left-0 z-30 max-h-[min(18rem,35dvh)] w-[min(560px,100%)] overflow-y-auto p-1 text-[13px]',
            above ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          {offers.length === 0 && awaited !== undefined && (
            <li className="px-2 py-1.5 text-ink-muted">Reading the contract of {awaited}…</li>
          )}
          {offers.map((offer, index) => (
            <li key={offer.label} role="option" aria-selected={index === at}>
              <button
                type="button"
                // The field keeps the keys: a press on an offer is no leaving of it.
                onMouseDown={(event) => {
                  event.preventDefault();
                  take(index);
                }}
                onMouseEnter={() => {
                  setChosen(index);
                }}
                className={cx(
                  'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left',
                  index === at ? 'bg-chosen' : 'hover:bg-hover',
                )}
              >
                {offer.agent !== undefined && <Avatar agentId={offer.agent} size={20} />}
                <span className="min-w-0 flex-1">
                  <span className="mono block truncate text-xs text-ink">{offer.label}</span>
                  {offer.detail !== undefined && offer.detail !== '' && (
                    <span className="block text-xs text-ink-muted">{offer.detail}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The same command surface sits above the fields and on command-only cells. */
export function CommandBar({
  line,
  hasForm,
  agents,
  helps,
  files,
  editing,
  edit,
  leave,
  commit,
  pendingEditor,
  toolbar,
}: {
  line: string;
  hasForm: boolean;
  agents: ReadonlySet<string>;
  helps: Helps;
  files: readonly string[];
  editing: boolean;
  edit: () => void;
  leave: () => void;
  commit: (line: string) => boolean;
  pendingEditor: PendingEditor;
  toolbar?: ReactNode;
}): ReactNode {
  return (
    <div
      className={cx(
        'relative flex min-w-0 flex-1 flex-wrap items-start rounded-[3px] border',
        editing
          ? 'border-[var(--nb-select)] bg-surface shadow-[inset_0_0_2px_var(--nb-glow)]'
          : 'border-line bg-sunken',
      )}
      onClick={(event) => {
        if (!event.shiftKey && !editing && (window.getSelection()?.toString() ?? '') === '') edit();
      }}
    >
      <div className="relative min-w-0 flex-[1_1_12rem]">
        {editing ? (
          <CommandField
            value={line}
            helps={helps}
            files={files}
            label="The command of this cell"
            hasForm={hasForm}
            pendingEditor={pendingEditor}
            onCommit={commit}
            onEscape={leave}
          />
        ) : (
          <CommandShown command={line} agents={agents} hasForm={hasForm} />
        )}
      </div>
      {toolbar && <div className="mt-[2px] mr-1 ml-auto">{toolbar}</div>}
    </div>
  );
}
