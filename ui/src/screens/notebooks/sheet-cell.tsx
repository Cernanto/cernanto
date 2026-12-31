// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { NotebookCell } from '@cernanto/package-format/browser';
import { agentsOfCommand } from '@cernanto/package-format/browser';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { PlaceLink } from '../../app/place.js';
import { Markdown } from '../../components/markdown.js';
import type { Follow } from '../../components/markdown.js';
import { Button, cx, Moment } from '../../components/ui.js';
import { humanMs } from '../../model/figures.js';
import { haltWords, isOpen, standsAsDone } from '../../model/notebook.js';
import type { Attempt, CellReading, Halt } from '../../model/notebook.js';
import { NAMESPACE } from '../../state/namespace.js';
import type { CellView } from '../../state/notebook-run.js';
import { Running } from '../agent/trace/message.js';
import type { PendingEditor } from '../../components/call-form/command-field.js';
import { CommandBar } from '../../components/call-form/command-field.js';
import type { NotebookHelps } from './form.js';
import { InputPreview } from '../../components/call-form/input-file.js';
import { NotebookSourceEditor } from './source.js';
import { NotebookCall } from './form.js';
import { CopyButton } from '../agent/trace/body.js';
import { CellRest } from './results.js';
import { CellToolbar } from './toolbar.js';
import type { CellMarks } from './toolbar.js';

// ONE CELL OF THE SHEET, laid out as a notebook's reader knows a cell:
// a number at its left, its input in a block, and what it answered in a
// block of its own right under it, beside the same number. The cell
// that is selected has a bar at its left, one beside its input and one
// beside its output, and its marks at its top right, where its text
// makes room for them: the marks are always there, and never over a
// word.

/** The bar at the left of a selected cell's block. */
function Bar({ selected }: { selected: boolean }): ReactNode {
  return (
    <span
      aria-hidden="true"
      className={cx('w-2 shrink-0 rounded-[3px]', selected && 'bg-[var(--nb-select)]')}
    />
  );
}

/**
 * The number at a cell's left: of its input, or of what it answered.
 * The active cell keeps its colors when a range is selected.
 */
function Prompt({
  words,
  ink,
  dim,
  running = false,
}: {
  words: string;
  ink: 'in' | 'out' | 'idle';
  dim: boolean;
  running?: boolean;
}): ReactNode {
  return (
    <span
      className={cx(
        'mono w-16 shrink-0 pt-[6px] pr-2 text-right text-[13px] leading-[17px] select-none max-sm:w-8 max-sm:pr-1 max-sm:text-[11px]',
        dim || ink === 'idle'
          ? 'text-[color:var(--nb-dim)] opacity-50'
          : ink === 'in'
            ? 'text-[color:var(--nb-in)]'
            : 'text-[color:var(--nb-out)]',
        dim && running && 'nb-running-prompt',
      )}
    >
      {words}
    </span>
  );
}

/** The mark that folds a long output into a box that scrolls: two arrows that meet, between two lines. */
function FoldMark(): ReactNode {
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
      <rect x="0" y="0" width="16" height="2" />
      <rect x="0" y="18" width="16" height="2" />
      <rect x="7" y="2.6" width="2" height="3" />
      <path d="M8 9.8 4 5.4h8z" />
      <rect x="7" y="14.4" width="2" height="3" />
      <path d="M8 10.2l4 4.4H4z" />
    </svg>
  );
}

/** The mark that opens a folded output again: two arrows that part, between two lines. */
function UnfoldMark(): ReactNode {
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
      <rect x="0" y="0" width="16" height="2" />
      <rect x="0" y="18" width="16" height="2" />
      <rect x="7" y="7" width="2" height="6" />
      <path d="M8 2.8l4 4.4H4z" />
      <path d="M8 17.2 4 12.8h8z" />
    </svg>
  );
}

/**
 * What a cell answered, at its full height however long, with the side
 * a notebook's output has: a press on it folds the output into a box
 * that scrolls, and a second press opens it again. Its mark shows under
 * the pointer, on an output taller than the mark.
 */
function Output({ children }: { children: ReactNode }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState(false);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const node = box.current;
    if (node === null) return undefined;
    const measure = (): void => {
      setTall(node.clientHeight > 24);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => {
      watch.disconnect();
    };
  }, []);
  return (
    <div className="relative min-w-0 flex-1">
      <div
        ref={box}
        className={cx(folded && 'nb-output-scrolled')}
        // A press on a control of an output is the control's alone. Selecting the cell under it brings
        // the cell into view, the page moves, and the press would end on another place than it began on:
        // a button that leads out of the page, the one that opens a namespace, would do nothing.
        onMouseDown={(event) => {
          if (
            (event.target as HTMLElement).closest('button, a, input, select, textarea, summary') !==
            null
          ) {
            event.stopPropagation();
          }
        }}
      >
        {children}
      </div>
      {folded && (
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_6px_2px_rgb(0_0_0/0.3)]" />
      )}
      <button
        type="button"
        title={folded ? 'Expand this output' : 'Collapse this output'}
        aria-label={folded ? 'Expand this output' : 'Collapse this output'}
        aria-pressed={folded}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={(event) => {
          event.stopPropagation();
          setFolded(!folded);
        }}
        className="nb-output-side absolute top-0 left-0 flex h-full w-16 items-center justify-center text-ink-muted opacity-50"
      >
        {tall && (folded ? <UnfoldMark /> : <FoldMark />)}
      </button>
    </div>
  );
}

/** The cell's status and elapsed time below its output. */
function StateWords({ attempt, reads }: { attempt: Attempt; reads: boolean }): ReactNode {
  const took =
    attempt.endedAt === undefined
      ? undefined
      : humanMs(Math.max(0, Date.parse(attempt.endedAt) - Date.parse(attempt.at)));
  const when = (
    <>
      {' · '}
      <Moment at={attempt.at} />
      {took !== undefined && ` · ${took}`}
    </>
  );
  switch (attempt.state) {
    case 'sending':
      return (
        <>
          Sending <Running since={attempt.at} />
        </>
      );
    case 'running':
      return (
        <>
          {reads ? 'Reading' : 'Running'} <Running since={attempt.at} />
        </>
      );
    case 'stopped':
      return <>Stopped before sending{when}</>;
    case 'stopping':
      return (
        <>
          Stop asked <Running since={attempt.at} />
        </>
      );
    case 'done':
      return (
        <>
          <span className="text-good">Done</span>
          {when}
        </>
      );
    case 'failed':
      return (
        <>
          <span className="font-semibold text-bad">Failed</span>
          {when}
        </>
      );
    case 'refused':
      return (
        <>
          <span className="font-semibold text-bad">Refused</span> · nothing was started
        </>
      );
    case 'unknown':
      return (
        <>
          <span className="font-semibold text-ink">
            {attempt.counted === true ? 'Counted as made' : 'Unknown: it may have been made'}
          </span>
          {when}
        </>
      );
  }
}

/** A slow or untraced background call may need human judgment. The delay
 * only reveals the fallback control. It can never start another command. */
function BackgroundNotice({ proceed }: { proceed: () => void }): ReactNode {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShow(true);
    }, 5000);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  return show ? (
    <span>
      Waiting for a signal from the call. If it’s ready,{' '}
      <Button small look="quiet" onClick={proceed}>
        Continue now
      </Button>
    </span>
  ) : null;
}

/** What a command cell asks of the page. */
export interface CommandCellActs {
  /** Insert an editable call below this map without sending it. */
  addCall?: ((agent: string, fn: string) => void) | undefined;
  select: (extend?: boolean) => void;
  edit: () => void;
  /** Takes the command as it was typed. */
  commit: (command: string) => boolean;
  /** The reader left the typing with Escape. */
  leave: () => void;
  run: () => void;
  retry?: () => void;
  readyToContinue?: () => void;
  countAsMade: () => void;
  lookAgain: () => void;
  upload: (file: File) => Promise<string>;
  beginAttachment: () => () => void;
  attaching: boolean;
  ready: boolean;
}

/**
 * A command cell. With no cell of the notebook behind it, it is the new
 * cell a reader writes in: empty, and never run.
 */
export function CommandCell({
  index,
  cell,
  pendingEditor,
  command,
  reading,
  attempt,
  view,
  agents,
  files,
  helps,
  selected,
  active = selected,
  editing,
  halt,
  queued = false,
  compact = false,
  marks,
  acts,
}: {
  /** The cell's place on the sheet. */
  index: number;
  cell: NotebookCell | undefined;
  pendingEditor: PendingEditor;
  /** The command as the cell shows it: the notebook's, or the copy its reader typed. */
  command: string;
  reading: CellReading | undefined;
  attempt: Attempt | undefined;
  view: CellView | undefined;
  /** The ids a text of the page may name an agent by. */
  agents: ReadonlySet<string>;
  /** Paths available under notebooks/ in this namespace. */
  files: readonly string[];
  helps: NotebookHelps;
  selected: boolean;
  active?: boolean;
  editing: boolean;
  /** Why Run all stands still at this cell, where it does. */
  halt: Halt | undefined;
  queued?: boolean;
  compact?: boolean;
  marks: CellMarks | undefined;
  acts: CommandCellActs;
}): ReactNode {
  const open = isOpen(attempt);
  const about = reading === undefined ? undefined : agentsOfCommand(reading.command)[0];
  const callId = attempt?.callId;
  // Private and newly inserted commands have no form below their input.
  const formCommand = cell && cell.own === undefined ? reading?.command : undefined;
  const call = formCommand?.kind === 'call' ? formCommand : undefined;
  const program =
    formCommand?.kind === 'deploy' || formCommand?.kind === 'compile' ? formCommand : undefined;
  const error = view?.error ?? attempt?.error ?? (halt ? haltWords(halt) : undefined);
  const marked = selected && marks !== undefined;
  const header = (
    <CommandBar
      line={command}
      hasForm={call !== undefined || program?.inline !== undefined}
      agents={agents}
      helps={helps}
      files={files}
      editing={editing}
      edit={acts.edit}
      leave={acts.leave}
      commit={acts.commit}
      pendingEditor={pendingEditor}
      toolbar={marked ? <CellToolbar marks={marks} /> : undefined}
    />
  );
  const source = program?.inline && (
    <NotebookSourceEditor
      key={program.inline.agentId}
      line={command}
      source={program.inline}
      kind={program.kind}
      planeAgents={helps.planeAgents}
      acts={acts}
    />
  );
  const output = (
    <CellRest
      cell={cell}
      planeAgents={helps.planeAgents}
      attempt={attempt}
      view={view}
      addCall={acts.addCall}
    />
  );
  const number = queued
    ? '…'
    : attempt === undefined
      ? ' '
      : open
        ? '*'
        : attempt.n === undefined
          ? ' '
          : String(attempt.n);
  const answered = view?.call?.answered === true;
  const notes: ReactNode[] = [];
  // What is good to know before a command runs stands until it has run: a cell that failed keeps it, since it is run again.
  const ahead = !standsAsDone(attempt);
  if (ahead && cell?.own !== undefined) {
    notes.push(
      <span key="own">
        {/[.!?]$/.test(cell.own.trim()) ? cell.own.trim() : `${cell.own.trim()}.`} This input is
        used only for this run. It won't be saved.
      </span>,
    );
  }
  if (
    ahead &&
    reading !== undefined &&
    reading.platform &&
    !reading.reads &&
    reading.refusal === undefined
  ) {
    notes.push(<span key="platform">This command affects the whole platform.</span>);
  }
  if (
    ahead &&
    reading !== undefined &&
    reading.clones &&
    reading.command.kind === 'clone' &&
    reading.refusal === undefined
  ) {
    notes.push(
      <span key="clone">
        This cell imports a repository into {reading.command.namespace ?? NAMESPACE}, including its
        agents and notebooks.
      </span>,
    );
  }
  if (ahead && reading?.command.kind === 'crash' && reading.refusal === undefined) {
    notes.push(
      <span key="crash">Ends one process in {NAMESPACE} and interrupts its active calls.</span>,
    );
  }
  if (ahead && cell?.waits === true) {
    notes.push(<span key="waits">This call waits while the cells after it run.</span>);
  }
  if (reading?.refusal !== undefined && attempt === undefined && command.trim() !== 'cernanto') {
    notes.push(<span key="refusal">{reading.refusal}</span>);
  }
  if (queued)
    notes.push(
      <span key="queued" className="text-ink-muted">
        Queued
      </span>,
    );
  if (halt === 'unknown' && error !== haltWords(halt))
    notes.push(<span key="unknown">{haltWords(halt)}</span>);
  if (
    cell?.waits &&
    attempt?.state === 'running' &&
    attempt.callId &&
    !view?.ready &&
    acts.readyToContinue
  )
    notes.push(<BackgroundNotice key={attempt.id} proceed={acts.readyToContinue} />);
  const hasOutput = attempt !== undefined || error !== undefined || notes.length > 0;
  return (
    <div
      data-sheet-cell={index}
      data-selected={selected || undefined}
      data-execution={queued ? 'queued' : attempt?.state}
      data-command={cell?.place}
      onMouseDown={(event) => {
        acts.select(event.shiftKey);
      }}
      className={cx(
        'relative rounded-[3px] border p-[5px]',
        // The frame is of the selected cell while no text is typed: a cell that is typed in shows it at its input.
        active && !editing ? 'border-[var(--nb-select)]' : 'border-transparent',
      )}
    >
      <div className="flex items-stretch">
        <Bar selected={active} />
        <Prompt
          words={`[${number}]:`}
          ink={attempt === undefined ? 'idle' : 'in'}
          dim={!active}
          running={open && !queued}
        />
        <div className="min-w-0 flex-1">
          {call !== undefined ? (
            <NotebookCall
              line={command}
              call={call}
              compact={compact}
              header={header}
              helps={helps}
              acts={acts}
              files={files}
            />
          ) : (
            header
          )}
          {compact && source ? (
            <details className="mt-1">
              <summary className="cursor-pointer text-[13px] text-ink-secondary hover:underline">
                Edit program
              </summary>
              {source}
            </details>
          ) : (
            source
          )}
        </div>
      </div>
      {hasOutput && (
        <div className="mt-[5px] flex items-stretch">
          <Bar selected={active} />
          <Output>
            <div className="flex">
              {/* The number stands beside what the call answered: its conversation, as the Trace tab draws it. */}
              {answered ? (
                <Prompt words={`[${number}]:`} ink="out" dim={!active} />
              ) : (
                <span className="w-16 shrink-0 max-sm:w-8" />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-2 pt-[5px] pb-1">
                {compact &&
                view &&
                (view.call ||
                  view.trace ||
                  view.deploy ||
                  view.compile ||
                  view.config ||
                  view.ls ||
                  view.read ||
                  view.contract) ? (
                  <details key={attempt?.id} data-cell-details="">
                    <summary className="cursor-pointer text-[13px] font-medium text-ink-secondary hover:underline">
                      {view.call || view.trace ? 'Call trace' : 'Details'}
                    </summary>
                    {output}
                  </details>
                ) : (
                  output
                )}
                {error !== undefined && (
                  <pre className="mono rounded-[2px] bg-bad/10 px-2 py-1.5 text-[13px] break-words whitespace-pre-wrap text-bad">
                    {error}
                  </pre>
                )}
                {view?.note !== undefined && (
                  <p className="text-[13px] text-ink-secondary">{view.note}</p>
                )}
                {attempt?.state === 'unknown' && attempt.counted !== true && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                    <span>
                      Look where it can be seen
                      {about !== undefined && (
                        <>
                          {' ('}
                          <PlaceLink agent={about} className="underline hover:text-ink">
                            the agent&apos;s screen
                          </PlaceLink>
                          {')'}
                        </>
                      )}
                      , then settle it:
                    </span>
                    <Button small onClick={acts.retry ?? acts.run}>
                      Run again
                    </Button>
                    <Button small onClick={acts.countAsMade}>
                      Count it as made
                    </Button>
                  </div>
                )}
                {callId !== undefined && view?.note !== undefined && (
                  <div>
                    <Button small onClick={acts.lookAgain}>
                      Look again
                    </Button>
                  </div>
                )}
                {notes.length > 0 && (
                  <p className="flex flex-col gap-0.5 text-xs text-ink-secondary">{notes}</p>
                )}
                {attempt !== undefined && (
                  <div
                    className={cx(
                      'flex items-center',
                      open
                        ? 'nb-running-status gap-1.5 text-sm/4 font-semibold text-accent-text'
                        : 'flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-muted',
                    )}
                  >
                    {open && (
                      <LoaderCircle
                        aria-hidden="true"
                        size={16}
                        strokeWidth={3}
                        className="shrink-0 text-accent motion-safe:animate-spin"
                      />
                    )}
                    <StateWords attempt={attempt} reads={reading?.reads ?? false} />
                  </div>
                )}
              </div>
            </div>
          </Output>
        </div>
      )}
    </div>
  );
}

/** What a text cell asks of the page. */
export interface TextCellActs {
  select: (extend?: boolean) => void;
  edit: () => void;
  /** Takes the text as it was typed. */
  commit: (words: string) => boolean;
  /** The reader left the typing with Escape. */
  leave: () => void;
  /** Where a link of the text leads: a place of the UI, a heading, another notebook or a workspace file. */
  follow: (open: (path: string) => void) => Follow;
}

/** A text cell: read as it reads, and written as markdown when it is opened. */
export function TextCell({
  index,
  shown,
  words,
  pendingEditor,
  agents,
  selected,
  active = selected,
  editing,
  marks,
  acts,
}: {
  index: number;
  /** The text as the sheet shows it. */
  shown: string;
  /** The text as its file writes it, to be edited. */
  words: string;
  pendingEditor: PendingEditor;
  agents: ReadonlySet<string>;
  selected: boolean;
  active?: boolean;
  editing: boolean;
  marks: CellMarks | undefined;
  acts: TextCellActs;
}): ReactNode {
  const field = useRef<HTMLTextAreaElement>(null);
  const [typed, setTyped] = useState(words);
  const [preview, setPreview] = useState<string>();
  const [stood, setStood] = useState(words);
  if (words !== stood && !editing) {
    setStood(words);
    setTyped(words);
  }
  useEffect(() => {
    if (!editing) return;
    const node = field.current;
    if (node === null) return;
    node.focus({ preventScroll: true });
    node.setSelectionRange(node.value.length, node.value.length);
  }, [editing]);
  const handed = useRef(words);
  const commit = (): boolean => {
    if (!pendingEditor.canCommit()) return false;
    if (typed !== words && typed !== handed.current) {
      if (!acts.commit(typed)) return false;
      handed.current = typed;
    }
    pendingEditor.finish();
    return true;
  };
  useLayoutEffect(() => {
    if (!editing) {
      handed.current = words;
      return;
    }
    pendingEditor.current = commit;
    return () => {
      if (pendingEditor.current === commit) pendingEditor.current = undefined;
    };
  });
  // A text that stops being written, whatever stopped it, is handed over.
  const last = useRef(commit);
  const wrote = useRef(editing);
  useEffect(() => {
    last.current = commit;
  });
  useEffect(() => {
    if (wrote.current && !editing) last.current();
    wrote.current = editing;
  }, [editing]);
  useEffect(
    () => () => {
      if (wrote.current) last.current();
    },
    [],
  );
  return (
    <div
      data-sheet-cell={index}
      data-selected={selected || undefined}
      onMouseDown={(event) => {
        acts.select(event.shiftKey);
      }}
      onDoubleClick={(event) => {
        if (!editing && !(event.target as Element).closest('a, button, pre, code')) acts.edit();
      }}
      className={cx(
        'relative rounded-[3px] border p-[5px]',
        active && !editing ? 'border-[var(--nb-select)]' : 'border-transparent',
      )}
    >
      <div className="flex items-stretch">
        <Bar selected={active} />
        <span className="hidden w-16 shrink-0 sm:block" />
        <div className="relative min-w-0 flex-1">
          {editing ? (
            <textarea
              ref={field}
              aria-label="Cell text in Markdown"
              value={typed}
              spellCheck={false}
              rows={Math.min(30, Math.max(2, typed.split('\n').length))}
              onChange={(event) => {
                pendingEditor.input();
                setTyped(event.target.value);
              }}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!commit()) {
                    handed.current = typed;
                    pendingEditor.finish();
                    setTyped(words);
                  }
                  acts.leave();
                  return;
                }
                if (
                  (event.key === 'Enter' &&
                    (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)) ||
                  ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's')
                ) {
                  if (!commit()) {
                    event.preventDefault();
                    event.stopPropagation();
                  }
                  return;
                }
                event.stopPropagation();
              }}
              className={cx(
                'mono block w-full resize-y rounded-[2px] border border-[var(--nb-select)] bg-surface px-2 py-[5px] text-[13px] leading-[1.5] text-ink outline-none',
                marks !== undefined && 'pr-[168px]',
              )}
            />
          ) : (
            <div
              className={cx(
                'nb-text border px-2 py-[4px]',
                active ? 'border-line' : 'border-transparent',
              )}
              // A press on a link is the link's alone. Selecting the cell under it lays the cell's marks
              // into the text's corner, the words move, and the press would end on another word than it began on.
              onMouseDown={(event) => {
                if ((event.target as Element).closest('a,button,pre,code') !== null)
                  event.stopPropagation();
              }}
            >
              {selected && marks !== undefined && (
                // The marks stand in the text's own corner, and its first line ends before them.
                <div className="float-right -mr-1 ml-3 h-5">
                  <div className="-mt-[2px]">
                    <CellToolbar marks={marks} />
                  </div>
                </div>
              )}
              <Markdown
                text={shown}
                codeBlock={(code) => (
                  <div className="relative">
                    <pre className="mono my-3 overflow-x-auto rounded-md border bg-sunken p-3 pr-9 text-xs leading-relaxed text-ink">
                      <code>{code}</code>
                    </pre>
                    <CopyButton
                      label="Copy code"
                      text={code}
                      className="absolute right-1 top-1 bg-sunken"
                    />
                  </div>
                )}
                agents={agents}
                follow={acts.follow((path) => {
                  setPreview((old) => (old === path ? undefined : path));
                })}
              />
              {preview && <InputPreview key={preview} path={preview} />}
            </div>
          )}
          {selected && editing && marks !== undefined && (
            <div className="absolute top-[3px] right-1">
              <CellToolbar marks={marks} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
