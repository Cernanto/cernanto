// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  callBase,
  commandOfLine,
  fileOverBound,
  withCallFile,
  withoutCallFile,
} from '@cernanto/package-format/browser';
import { Braces, ChevronDown, ChevronRight } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { PLANE_ADDRESS, wordsOf } from '../../api/plane.js';
import {
  editCall,
  inputsOf,
  lineForFile,
  references,
  removeRecordedItem,
} from '../../model/call-form.js';
import type { Inputs, Path } from '../../model/call-form.js';
import { entryOf } from '../../model/contract.js';
import type { FunctionCard, RecordedInput } from '../../model/contract.js';
import { composing } from '../../model/keys.js';
import { isPlayground, planeLabel } from '../../model/plane.js';
import { BY_ITSELF } from '../../model/plane-agents.js';
import { usePlane } from '../../state/plane.js';
import { Markdown } from '../markdown.js';
import { PlaneMark } from '../plane.js';
import { cx, Tip } from '../ui.js';
import { Drop, FieldRows, FileRow, GrowingText } from './fields.js';
import type { FileActions } from './fields.js';
import { FilePicker, InputChip } from './input-file.js';

export interface Inside {
  agents: string[];
  chosen: string | undefined;
  left: string | undefined;
  read: boolean;
  onChoose: (agentId: string) => void;
  through?: string;
}

function FunctionMenu({
  cards,
  chosen,
  choose,
  split,
}: {
  cards: FunctionCard[];
  chosen: string;
  choose: (name: string) => void;
  split: boolean;
}): ReactNode {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Choose a function"
          title={split ? undefined : 'Choose a function'}
          className={cx(
            'flex shrink-0 items-center justify-center',
            split
              ? 'h-8 w-7 rounded-r-md border-l border-on-accent/25 bg-accent text-on-accent hover:brightness-105'
              : 'size-6 rounded-md text-ink-muted hover:bg-hover hover:text-ink',
          )}
        >
          <ChevronDown size={14} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          side="top"
          sideOffset={6}
          collisionPadding={8}
          onKeyDown={(e) => {
            e.stopPropagation();
          }}
          className="sheet z-[60] max-h-[60vh] w-80 max-w-[95vw] overflow-y-auto p-1 text-[13px]"
        >
          {cards.map((card) => (
            <DropdownMenu.Item
              key={card.name}
              onSelect={() => {
                choose(card.name);
              }}
              className="flex cursor-pointer flex-col rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-hover"
            >
              <span className={cx('text-ink', card.name === chosen && 'font-semibold')}>
                {card.spoken}
              </span>
              {card.summary && (
                <Markdown text={card.summary} className="line-clamp-2 !text-xs !text-ink-muted" />
              )}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function InsideSelect({ inside }: { inside: Inside }): ReactNode {
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-secondary">
      In
      <select
        value={inside.chosen ?? ''}
        onChange={(e) => {
          inside.onChoose(e.target.value);
        }}
        className="h-8 max-w-64 min-w-0 rounded-md border border-line-strong bg-sunken px-2 text-[13px] text-ink"
      >
        {!inside.chosen && (
          <option value="" disabled>
            Choose where
          </option>
        )}
        {inside.agents.map((id) => (
          <option value={id} key={id}>
            {id === BY_ITSELF ? 'by itself' : id}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The command is the only persisted state. A preview never supplies the bytes
 * for a send. Sources are resolved independently when the call actually runs. */
export function CallForm({
  line,
  recorded,
  commandHeader,
  compact = false,
  card,
  cards,
  inside,
  edit,
  run,
  upload,
  beginAttachment,
  paths,
  local,
  pending = false,
  disabled = false,
  choose,
  onLineKey,
  notice,
}: {
  line: string;
  recorded?: RecordedInput | undefined;
  /** Only a notebook cell supplies a command editor. */
  commandHeader?: ReactNode;
  compact?: boolean;
  card: FunctionCard | undefined;
  cards: FunctionCard[];
  inside?: Inside | undefined;
  edit: (line: string, evidence?: RecordedInput) => void;
  /** Trace sends directly. The notebook runs the selected cell from its toolbar or keyboard. */
  run?: () => void;
  upload: (file: File) => Promise<string>;
  beginAttachment?: () => () => void;
  paths?: readonly string[] | undefined;
  local?: (path: string) => Uint8Array | undefined;
  pending?: boolean;
  disabled?: boolean;
  choose?: (name: string) => void;
  onLineKey?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  notice?: ReactNode;
}): ReactNode {
  const [plane] = usePlane();
  const [open, setExpanded] = useState<boolean>();
  const expanded = open ?? !compact;
  const [json, setJson] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [vacant, setVacant] = useState<string>();
  const current = useRef({ line, edit });
  current.current = { line, edit };
  const active = useRef(false);
  const attaching = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      attaching.current?.();
      attaching.current = undefined;
    };
  }, []);
  const call = commandOfLine(line);
  const [only] = card?.fields ?? [];
  const oneLine = card?.fields.length === 1 && only && entryOf(only.type) === 'text';
  const files = call.kind === 'call' ? references(call) : [];
  let inputs: Inputs | undefined;
  let problem: string | undefined;
  let base: unknown;
  if (call.kind === 'call' && card) {
    try {
      inputs = inputsOf(call, card);
      base = inputs.base;
    } catch (e) {
      problem = wordsOf(e);
      try {
        base = callBase(call.pairs, call.args, undefined, call.fn);
      } catch {
        if (call.args !== undefined) problem = 'Enter valid JSON for the arguments.';
      }
    }
  }
  const asJson =
    json || card?.unread === true || (!inputs && call.kind === 'call' && call.args !== undefined);
  const change = (command: string, removed?: Path): void => {
    setError(undefined);
    edit(command, removed && recorded ? removeRecordedItem(recorded, removed) : recorded);
  };
  const refuse = (e: unknown): void => {
    setError(wordsOf(e));
  };
  const actions: FileActions = {
    refuse,
    attach: async (place, sources) => {
      if (attaching.current) {
        const error = new Error('Wait for the current attachment to finish.');
        refuse(error);
        throw error;
      }
      const finish = beginAttachment?.() ?? (() => undefined);
      attaching.current = finish;
      setError(undefined);
      setBusy(true);
      try {
        let next = inputs && place ? lineForFile(line, inputs) : line;
        for (const [index, source] of sources.entries()) {
          if (typeof source !== 'string') {
            const over = fileOverBound(source.name, source.size);
            if (over) throw new Error(over);
          }
          const path = typeof source === 'string' ? source : await upload(source);
          if (!active.current || current.current.line !== line)
            throw new Error('The call changed. Attach the file again.');
          const at = index === 0 ? place : place.replace(/\d+$/, (n) => String(Number(n) + index));
          next = withCallFile(next, at, path, inputs?.parameters);
        }
        setVacant(undefined);
        current.current.edit(next);
      } catch (e) {
        refuse(e);
        throw e;
      } finally {
        if (attaching.current === finish) {
          attaching.current = undefined;
          finish();
          setBusy(false);
        }
      }
    },
    chip: (file, remove) => (
      <InputChip
        key={file.place + '=' + file.path}
        path={file.path}
        inRow
        bytes={local?.(file.path)}
        missing={
          paths !== undefined && !/^https?:\/\//i.test(file.path) && !paths.includes(file.path)
        }
        onRemove={
          remove ??
          (() => {
            setVacant(file.place);
            change(withoutCallFile(line, file.place, file.path));
          })
        }
      />
    ),
  };
  const hasDocument = call.kind === 'call' && call.from !== undefined;

  const raw = call.kind === 'call' ? call.args : undefined;
  const jsonText = !asJson ? '' : base === undefined ? (raw ?? '') : JSON.stringify(base, null, 2);
  const [typed, setTyped] = useState<{ line: string; text: string }>();
  if (typed && typed.line !== line) setTyped(undefined);
  const updateJson = (text: string): void => {
    let word = text.trim().replace(/[\r\n]+/g, ' ');
    let evidence = recorded;
    if (word) {
      try {
        const value: unknown = JSON.parse(text);
        word = JSON.stringify(value);
        if (recorded) evidence = recorded.afterJsonEdit(value);
      } catch {
        /* An incomplete document must not run as the previous value. */
      }
    }
    const next = editCall(line, { inputs: word ? ['--args', word] : [] });
    setTyped({ line: next, text });
    setError(undefined);
    edit(next, evidence);
  };
  const description = card?.summary ? (
    <Markdown text={card.summary} className="!text-[13px] !leading-normal !text-ink-secondary" />
  ) : undefined;
  const menu = cards.length > 1 || !!choose || (!card && cards.length > 0);
  const target = inside?.agents.length ? inside : undefined;
  const blocked =
    disabled ||
    busy ||
    (inside !== undefined && inside.chosen === undefined) ||
    call.kind !== 'call';
  return (
    <section
      data-call-form=""
      aria-label={call.kind === 'call' ? `Call a function of ${call.agent}` : undefined}
      className="measured flex min-h-0 min-w-0 flex-col rounded-lg border border-line-strong bg-surface p-2 focus-within:border-ink-muted"
      onKeyDown={(event) => {
        if (composing(event)) event.stopPropagation();
        if (
          blocked &&
          event.key === 'Enter' &&
          (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className="flex min-w-0 shrink-0 items-start gap-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={compact ? undefined : expanded ? 'Collapse call form' : 'Expand call form'}
          className={cx(
            'flex h-7 shrink-0 items-center justify-center rounded-md text-ink-secondary hover:bg-hover hover:text-ink',
            compact ? 'pr-1 text-xs' : 'w-7',
          )}
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          <ChevronRight
            size={16}
            className={cx('motion-safe:transition-transform', expanded && 'rotate-90')}
          />
          {compact && (expanded ? 'Hide inputs' : 'Inputs')}
        </button>
        {commandHeader ??
          (expanded && description ? (
            <div className="min-w-0 flex-1 pt-1 pr-1.5">{description}</div>
          ) : (
            <span className="min-w-0 truncate text-[13px] leading-7 font-medium text-ink">
              {card?.spoken ?? 'Call a function'}
            </span>
          ))}
      </div>
      {expanded && !pending && (
        <>
          <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto px-1.5 pt-2.5 pb-1 [overflow-wrap:anywhere] [&>*]:shrink-0">
            {commandHeader !== undefined && description}
            {problem && (
              <p role="alert" className="text-xs text-bad">
                {problem}
              </p>
            )}
            {asJson && !hasDocument && (
              <Drop
                accept={!jsonText ? (sources) => actions.attach('', sources) : undefined}
                refuse={refuse}
              >
                <div className="min-w-0 flex-1">
                  <GrowingText
                    label="Arguments as JSON"
                    value={typed?.line === line ? typed.text : jsonText}
                    mono
                    placeholder="Arguments as JSON"
                    onChange={updateJson}
                  />
                </div>
                {!jsonText && (
                  <FilePicker
                    label="the arguments"
                    onChoose={(source) => actions.attach('', [source])}
                  />
                )}
              </Drop>
            )}
            {asJson || !inputs || !card || hasDocument ? (
              <>
                {files.map((file, i) => (
                  <FileRow key={file.place + String(i)} file={file} actions={actions} />
                ))}
                {vacant !== undefined &&
                  !files.some((f) => f.place === vacant) &&
                  (!asJson || !!vacant) && (
                    <FilePicker
                      label={vacant || 'the arguments'}
                      onChoose={(source) => actions.attach(vacant, [source])}
                    />
                  )}
                {!asJson && !hasDocument && !card && !files.length && (
                  <span className="text-xs text-ink-muted">
                    {run
                      ? 'Edit the call in the command or as JSON.'
                      : 'Edit the call in the command above.'}
                  </span>
                )}
              </>
            ) : card.fields.length === 0 ? (
              <p className="text-xs text-ink-muted">This function takes no arguments.</p>
            ) : (
              <FieldRows
                editor={{
                  ...actions,
                  line,
                  inputs,
                  recorded,
                  vacant,
                  edit: change,
                  onLineKey: oneLine && !blocked ? onLineKey : undefined,
                }}
                fields={card.fields}
              />
            )}
          </div>
          {(run || menu || target) && (
            <div
              className={cx(
                'flex shrink-0 flex-wrap items-center justify-end gap-2 px-1.5',
                run && 'pt-1',
              )}
            >
              {run && (
                <>
                  <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                    {!isPlayground(plane) && `${planeLabel(plane, PLANE_ADDRESS)} · `}
                    {navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl'} Enter
                  </span>
                  <Tip
                    label={asJson ? 'Back to the form' : 'Arguments as a single JSON value'}
                    side="top"
                  >
                    <button
                      type="button"
                      aria-pressed={asJson}
                      aria-label="Arguments as a single JSON value"
                      onClick={() => {
                        if (asJson && !inputs) {
                          setError('Correct the arguments before returning to the form.');
                          return;
                        }
                        setError(undefined);
                        setJson(!asJson);
                      }}
                      className={cx(
                        'flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-hover hover:text-ink',
                        asJson ? 'bg-chosen text-ink' : 'text-ink-muted',
                      )}
                    >
                      <Braces size={15} />
                    </button>
                  </Tip>
                </>
              )}
              {target && <InsideSelect inside={target} />}
              {(run || menu) && (
                <div className="flex min-w-0 items-stretch">
                  {run && (
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={run}
                      className={cx(
                        'flex h-8 min-w-0 items-center gap-1.5 bg-accent px-3 text-[13px] font-semibold text-on-accent hover:brightness-105 disabled:opacity-50',
                        menu ? 'rounded-l-md' : 'rounded-md',
                      )}
                    >
                      <span className="truncate">{card?.spoken ?? 'Run'}</span>
                      <PlaneMark />
                    </button>
                  )}
                  {menu && (
                    <FunctionMenu
                      split={run !== undefined}
                      cards={cards}
                      chosen={card?.name ?? ''}
                      choose={(name) => {
                        if (choose) choose(name);
                        else if (name !== card?.name)
                          change(editCall(line, { fn: name, inputs: [], files: [] }));
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {inside?.read && inside.left && (
        <p role="alert" className="text-xs text-bad">
          This module no longer runs in {inside.left}. Choose where to call it.
        </p>
      )}
      {error && (
        <p role="alert" className="pt-1 text-xs text-bad">
          {error}
        </p>
      )}
      {notice}
    </section>
  );
}
