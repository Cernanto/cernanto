// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { isOmitted, takesAttachment } from '@cernanto/package-format/browser';
import type { GivenFile } from '@cernanto/package-format/browser';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { Switch } from 'radix-ui';
import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { changeValue, isRecord, placeFor, under, valueAt } from '../../model/call-form.js';
import type { Inputs, Path } from '../../model/call-form.js';
import { entryOf, labelOf, typeWord } from '../../model/contract.js';
import type { PlainField, PlainType, RecordedInput } from '../../model/contract.js';
import { Markdown } from '../markdown.js';
import { cx } from '../ui.js';
import { FilePicker } from './input-file.js';

export interface FileActions {
  attach: (place: string, sources: readonly (File | string)[]) => Promise<void>;
  chip: (file: GivenFile, onRemove?: () => void) => ReactNode;
  refuse: (problem: unknown) => void;
}

interface Editor extends FileActions {
  recorded?: RecordedInput | undefined;
  inputs: Inputs;
  vacant: string | undefined;
  line: string;
  edit: (line: string, removed?: Path) => void;
  onLineKey?: ((event: KeyboardEvent<HTMLTextAreaElement>) => void) | undefined;
}

export function GrowingText({
  value,
  onChange,
  label,
  placeholder,
  mono = false,
  onKeyDown,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  placeholder?: string;
  mono?: boolean;
  onKeyDown?: ((event: KeyboardEvent<HTMLTextAreaElement>) => void) | undefined;
}): ReactNode {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    const previous = area.offsetHeight;
    area.style.height = 'auto';
    area.style.height = String(Math.min(area.scrollHeight + 2, 220)) + 'px';
    if (previous !== area.offsetHeight && document.activeElement === area)
      area.scrollIntoView({ block: 'nearest' });
  }, [value]);
  return (
    <textarea
      rows={1}
      ref={ref}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      spellCheck={!mono}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      onKeyDown={onKeyDown}
      className={cx(
        'block w-full min-w-0 resize-none rounded-md border border-line-strong bg-sunken px-2.5 py-[5px] text-[14px] leading-[1.45] text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none',
        mono && 'mono',
      )}
    />
  );
}

/** A drop on a nested row belongs to that row alone. */
export function Drop({
  children,
  accept,
  refuse,
  multiple = false,
}: {
  children: ReactNode;
  accept: ((files: File[]) => Promise<void>) | undefined;
  refuse: (problem: unknown) => void;
  multiple?: boolean;
}): ReactNode {
  const [over, setOver] = useState(false);
  return (
    <div
      className={cx('flex min-w-0 items-start gap-1 rounded-md', over && 'ring-1 ring-ink')}
      onDragOver={(event) => {
        if (!accept || !event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={(event) => {
        if (!accept || !event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        setOver(false);
        const files = [...event.dataTransfer.files];
        if (files.length > 1 && !multiple) {
          refuse(new Error('Choose one file for this field.'));
          return;
        }
        void accept(files).catch(refuse);
      }}
    >
      {children}
    </div>
  );
}

/** Keep partial input (e.g. a trailing decimal point or unclosed object)
 * while editing, and follow changes from the command or a recalled call. */
function Scalar({
  type,
  value,
  label,
  change,
  onLineKey,
}: {
  type: PlainType;
  value: unknown;
  label: string;
  change: (value: unknown) => void;
  onLineKey: Editor['onLineKey'];
}): ReactNode {
  const entry = entryOf(type);
  const written =
    value === undefined
      ? ''
      : entry === 'json'
        ? JSON.stringify(value, null, 2)
        : typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : JSON.stringify(value);
  const [draft, setDraft] = useState<{ text: string; written: string }>();
  if (draft && written !== draft.written) setDraft(undefined);
  const text = draft?.written === written ? draft.text : written;
  if (entry === 'switch')
    return (
      <div className="flex h-8 items-center gap-2 text-[13px] text-ink-secondary">
        <Switch.Root
          checked={value === true}
          aria-label={label}
          onCheckedChange={change}
          className="relative h-5 w-9 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-ink"
        >
          <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-surface transition-transform data-[state=checked]:translate-x-[18px]" />
        </Switch.Root>
        {value === undefined ? 'Unset' : value === true ? 'Yes' : 'No'}
        {value === undefined && (
          <button
            type="button"
            className="text-xs underline"
            aria-label={`Set ${label} to no`}
            onClick={() => {
              change(false);
            }}
          >
            Set to no
          </button>
        )}
      </div>
    );
  if (type.kind === 'oneOf') {
    if (type.options.length <= 3)
      return (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
          {type.options.map((option) => (
            <button
              type="button"
              key={option}
              role="radio"
              aria-checked={value === option}
              className={cx(
                'h-8 rounded-md border px-2.5 text-[13px]',
                value === option
                  ? 'border-ink bg-ink text-ground'
                  : 'border-line-strong text-ink-secondary hover:bg-hover',
              )}
              onClick={() => {
                change(option);
              }}
            >
              {option}
            </button>
          ))}
        </div>
      );
    return (
      <select
        aria-label={label}
        value={text}
        onChange={(event) => {
          change(event.target.value);
        }}
        className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2 text-[13px] text-ink focus:border-ink focus:outline-none"
      >
        <option value="" disabled>
          Choose…
        </option>
        {type.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (entry === 'number')
    return (
      <input
        inputMode="decimal"
        aria-label={label}
        value={text}
        placeholder="A number"
        className="figures h-8 w-full max-w-48 rounded-md border border-line-strong bg-sunken px-2.5 text-[14px] text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
        onChange={(e) => {
          const typed = e.target.value;
          const next =
            typed === ''
              ? undefined
              : typed.trim() !== '' && Number.isFinite(Number(typed))
                ? Number(typed)
                : typed;
          setDraft({ text: typed, written: next === undefined ? '' : String(next) });
          change(next);
        }}
      />
    );
  if (entry === 'nothing')
    return <span className="text-xs text-ink-muted">No arguments required.</span>;
  return (
    <GrowingText
      label={label}
      value={text}
      mono={entry === 'json'}
      onKeyDown={onLineKey}
      placeholder={entry === 'json' ? 'JSON' : ''}
      onChange={(typed) => {
        if (entry !== 'json' || typed === '') {
          change(typed === '' ? undefined : typed);
          return;
        }
        let next: unknown;
        try {
          next = JSON.parse(typed) as unknown;
        } catch {
          next = typed;
        }
        setDraft({ text: typed, written: JSON.stringify(next, null, 2) });
        change(next);
      }}
    />
  );
}

function initial(type: PlainType): unknown {
  if (type.kind === 'fields' || type.kind === 'map') return {};
  if (type.kind === 'list') return [];
  if (entryOf(type) === 'switch') return false;
  if (entryOf(type) === 'bytes') return null;
  return '';
}

const GRID =
  'grid min-w-0 grid-cols-1 items-start gap-x-3 gap-y-1 @sm:grid-cols-[minmax(7rem,18%)_minmax(0,1fr)]';
const SMALL =
  'flex h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-ink-secondary hover:bg-hover hover:text-ink';

function Row({
  editor,
  field,
  path,
  label,
  remove,
  inherited = false,
}: {
  editor: Editor;
  field: PlainField;
  path: Path;
  label: string;
  remove?: () => void;
  inherited?: boolean;
}): ReactNode {
  const { inputs, line, edit, chip, attach, refuse } = editor;
  const { type } = field;
  const value = valueAt(inputs.values, path);
  const refs = inputs.files.filter((file) => under(file.steps, path));
  const file = refs.find((f) => f.steps.length === path.length);
  const source = inherited || !!file;
  const change = (next: unknown): void => {
    edit(changeValue(line, inputs, path, next));
  };
  const group =
    type.kind === 'fields' &&
    (!takesAttachment(type) || (isRecord(value) && Object.keys(value).length > 0));
  const list = type.kind === 'list';
  const onlyFile = entryOf(type) === 'bytes' || (type.kind === 'fields' && !group);
  const items: unknown[] = Array.isArray(value) ? value : [];
  const indices = refs.flatMap((f) =>
    f.steps.length > path.length ? [Number(f.steps[path.length])] : [],
  );
  // Explicit references may extend a list supplied by a parent document.
  const count = list
    ? indices.reduce((n, i) => (Number.isSafeInteger(i) ? Math.max(n, i + 1) : n), items.length)
    : 0;
  if (count > 1000)
    return (
      <div className="text-xs text-ink-secondary">
        {label} has too many items to display here. Edit the list as JSON.
      </div>
    );
  const attachments = list && (takesAttachment(type.of) || entryOf(type.of) === 'bytes');
  const place = placeFor(inputs.parameters, path);
  const vacant =
    value === undefined ||
    value === '' ||
    onlyFile ||
    (group && isRecord(value) && !Object.keys(value).length);
  const canAttach = !file && (attachments || (!inherited && vacant && (group || !refs.length)));
  const append = attachments || (list && source);
  const destination = append ? `${place}.${String(count)}` : place;
  const take = (files: readonly (File | string)[]): Promise<void> => attach(destination, files);
  const removeButton = remove ? (
    <button type="button" className={SMALL} aria-label={`Remove ${label}`} onClick={remove}>
      <X size={14} />
    </button>
  ) : null;
  const showChildren =
    group &&
    (!source ||
      type.fields.some(
        (child) =>
          child.type.kind === 'list' || refs.some((f) => f.steps[path.length] === child.name),
      ));
  const wirePath =
    inputs.parameters.length === 1
      ? path.slice(1)
      : inputs.tuple
        ? [String(inputs.parameters.findIndex((p) => p.name === path[0])), ...path.slice(1)]
        : path;
  const missing = isOmitted(value) && !editor.recorded?.literal(wirePath, inputs.base);
  return (
    <div className={GRID} data-argument={path.join('.')}>
      <div
        className="min-w-0 self-start pt-1 text-[13px] break-words text-ink-secondary"
        title={path.join('.')}
      >
        <span className="mono text-ink">{field.name}</span>{' '}
        <span className="text-xs text-ink-muted">
          {onlyFile ? 'file' : attachments ? 'files' : typeWord(type)}
          {field.optional ? ' · optional' : ''}
        </span>
      </div>
      {file ? (
        chip(file, remove)
      ) : (
        <div className="min-w-0">
          <Drop accept={canAttach ? take : undefined} multiple={append} refuse={refuse}>
            {missing ? (
              <span role="alert" className="text-xs text-bad">
                This value is missing from the trace.
              </span>
            ) : list ? (
              <>
                {!source && (
                  <button
                    type="button"
                    className={SMALL}
                    aria-label={`Add item to ${label}`}
                    onClick={() => {
                      const next = [...items];
                      while (next.length < count) next.push(null);
                      next.push(initial(type.of));
                      change(next);
                    }}
                  >
                    <Plus size={14} /> Add item
                  </button>
                )}
              </>
            ) : group || onlyFile ? null : (
              <div className="min-w-0 flex-1">
                <Scalar
                  type={type}
                  label={label}
                  value={value}
                  change={change}
                  onLineKey={path.length === 1 ? editor.onLineKey : undefined}
                />
              </div>
            )}
            {canAttach && (
              <FilePicker
                label={label}
                wide={onlyFile}
                onChoose={(source) => take([source])}
                {...(append ? { onMany: take } : {})}
              />
            )}
            {!remove &&
              (missing ||
                ((entryOf(type) === 'switch' || type.kind === 'oneOf') && value !== undefined)) && (
                <button
                  type="button"
                  aria-label={`Clear ${label}`}
                  onClick={() => {
                    change(undefined);
                  }}
                  className={SMALL}
                >
                  <X size={13} />
                </button>
              )}
            {removeButton}
          </Drop>
        </div>
      )}
      {field.doc.length > 0 && (
        <Markdown text={field.doc.join(' ')} className="@sm:col-start-2 !text-xs !text-ink-muted" />
      )}
      {showChildren && !missing && (
        <div className={cx('col-span-full min-w-0', !source && 'border-l-2 border-line pl-3')}>
          <FieldRows editor={editor} fields={type.fields} path={path} inherited={source} />
        </div>
      )}
      {type.kind === 'list' && !missing && count > 0 && (
        <div
          className={cx(
            'col-span-full flex min-w-0 flex-col gap-2',
            !attachments && 'border-l-2 border-line pl-3',
          )}
        >
          {Array.from({ length: count }, (_, index) => {
            const itemPath = [...path, String(index)];
            if (source && !refs.some((f) => under(f.steps, itemPath))) return null;
            return (
              <Row
                key={index}
                editor={editor}
                path={itemPath}
                field={{ name: `[${String(index)}]`, type: type.of, optional: false, doc: [] }}
                label={`${label}, item ${String(index + 1)}`}
                remove={() => {
                  edit(changeValue(line, inputs, itemPath, undefined, true), [
                    ...wirePath,
                    String(index),
                  ]);
                }}
              />
            );
          })}
        </div>
      )}
      {!list &&
        !group &&
        refs
          .filter((f) => f !== file)
          .map((f) => <FileRow key={f.place} file={f} actions={editor} />)}
    </div>
  );
}

export function FileRow({ file, actions }: { file: GivenFile; actions: FileActions }): ReactNode {
  return (
    <div className={cx(GRID, 'col-span-full')}>
      <div className="mono pt-1 text-xs break-all text-ink-secondary">
        {file.place || 'Arguments'}
      </div>
      {actions.chip(file)}
    </div>
  );
}

export function FieldRows({
  editor,
  fields,
  path = [],
  inherited = false,
}: {
  editor: Editor;
  fields: PlainField[];
  path?: Path;
  inherited?: boolean;
}): ReactNode {
  const [more, setMore] = useState(false);
  const available = fields.filter(
    (field) =>
      !inherited ||
      field.type.kind === 'list' ||
      editor.inputs.files.some((f) => under(f.steps, [...path, field.name])),
  );
  const folded = available.filter((field) => {
    const at = [...path, field.name];
    const place = placeFor(editor.inputs.parameters, at);
    if (editor.vacant === place || editor.vacant?.startsWith(place + '.')) return false;
    return (
      !inherited &&
      field.optional &&
      valueAt(editor.inputs.values, at) === undefined &&
      !editor.inputs.files.some((f) => under(f.steps, at))
    );
  });
  return (
    <div className="measured flex min-w-0 flex-col gap-2">
      {available
        .filter((f) => more || !folded.includes(f))
        .map((field) => (
          <Row
            key={field.name}
            editor={editor}
            field={field}
            label={labelOf(field.name)}
            path={[...path, field.name]}
            inherited={inherited}
          />
        ))}
      {(folded.length > 0 || more) && (
        <button
          type="button"
          aria-expanded={more}
          onClick={() => {
            setMore(!more);
          }}
          className={cx(SMALL, 'h-auto min-h-6 self-start text-left')}
        >
          {more ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {more ? 'Fewer arguments' : `More arguments · ${folded.map((f) => f.name).join(' · ')}`}
        </button>
      )}
    </div>
  );
}
