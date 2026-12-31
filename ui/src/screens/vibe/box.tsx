// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Check, ChevronDown, Paperclip, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { cx, IconButton, Menu, MenuItem } from '../../components/ui.js';
import { composing } from '../../model/keys.js';
import {
  aboutWords,
  effortWord,
  menuCommands,
  modeWord,
  offeredEfforts,
  offeredModes,
  sentChoice,
} from '../../model/vibe.js';
import type { About, Offered, OfferedCommand, RowChoice } from '../../model/vibe.js';
import type { HandedFile } from '../../state/vibe.js';
import { FOOT_BUTTON, FOOT_FRAME } from '../agent/trace/foot.js';

// The pane's box: what the request is about over it, the message, the
// coding assistant's own commands under a slash, a file handed with the
// message, and under it the row of three small controls the coding
// assistants' own apps have there: the model, the effort and how a step
// is let through.

/** The most of one file handed with a message, and how many a message takes. */
const FILE_MOST = 256 * 1024;
const FILES_MOST = 10;

/** The small button of the row: what is chosen, and the mark that it opens. */
function RowButton({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex h-6 max-w-[11rem] min-w-0 items-center gap-0.5 rounded-md px-1.5 text-xs text-ink-secondary hover:bg-hover hover:text-ink data-[state=open]:bg-hover"
    >
      <span className="truncate">{children}</span>
      <ChevronDown size={12} className="shrink-0 text-ink-muted" />
    </button>
  );
}

/** The row under the box. */
function Row({
  offered,
  choice,
  onChoice,
}: {
  offered: Offered;
  choice: RowChoice;
  onChoice: (next: RowChoice) => void;
}): ReactNode {
  const sent = sentChoice(offered, choice);
  const listed = offered.models.length > 0;
  const model = offered.models.find((one) => one.value === sent.model) ?? offered.models[0];
  const efforts = offeredEfforts(offered, sent);
  const modes = offeredModes(offered, sent);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 pt-1">
      {listed ? (
        <Menu align="start" trigger={<RowButton label="Model">{model?.name ?? 'Model'}</RowButton>}>
          {offered.models.map((one) => (
            <MenuItem
              key={one.value}
              icon={one.value === model?.value ? <Check size={14} /> : <span />}
              hint={one.description === '' ? undefined : one.description}
              onSelect={() => {
                onChoice({
                  ...choice,
                  model: one.value === offered.models[0]?.value ? undefined : one.value,
                });
              }}
            >
              {one.name}
            </MenuItem>
          ))}
        </Menu>
      ) : (
        <label className="flex min-w-0 items-center gap-1 text-xs text-ink-secondary">
          Model
          <input
            type="text"
            value={choice.model ?? ''}
            aria-label="Model name. Leave blank to use the coding assistant's default."
            title="Model name. Leave blank to use the coding assistant's default."
            spellCheck={false}
            onChange={(event) => {
              const typed = event.target.value.trim();
              onChoice({ ...choice, model: typed === '' ? undefined : typed });
            }}
            className="mono h-6 w-28 min-w-0 rounded-md border border-line-strong bg-sunken px-1.5 text-xs text-ink focus:border-ink focus:outline-none"
          />
        </label>
      )}
      {efforts.length > 0 && (
        <Menu
          align="start"
          trigger={
            <RowButton label="Effort">
              {sent.effort === undefined ? 'Default effort' : `${effortWord(sent.effort)} effort`}
            </RowButton>
          }
        >
          <MenuItem
            icon={sent.effort === undefined ? <Check size={14} /> : <span />}
            onSelect={() => {
              onChoice({ ...choice, effort: undefined });
            }}
          >
            Default
          </MenuItem>
          {efforts.map((one) => (
            <MenuItem
              key={one}
              icon={one === sent.effort ? <Check size={14} /> : <span />}
              onSelect={() => {
                onChoice({ ...choice, effort: one });
              }}
            >
              {effortWord(one)}
            </MenuItem>
          ))}
        </Menu>
      )}
      {modes.length > 0 && sent.mode !== undefined && (
        <Menu
          align="start"
          trigger={<RowButton label="How a step is let through">{modeWord(sent.mode)}</RowButton>}
        >
          {modes.map((one) => (
            <MenuItem
              key={one}
              icon={one === sent.mode ? <Check size={14} /> : <span />}
              hint={
                one === 'auto'
                  ? 'The coding assistant checks whether each step is allowed'
                  : 'Nothing checks a step'
              }
              onSelect={() => {
                onChoice({ ...choice, mode: one });
              }}
            >
              {modeWord(one)}
            </MenuItem>
          ))}
        </Menu>
      )}
    </div>
  );
}

/** Reads the files a reader chose or dropped as text. A file that is no
 * text, or that is too large, is told and left out. */
async function readFiles(
  list: FileList | File[],
): Promise<{ files: HandedFile[]; refused: string[] }> {
  const files: HandedFile[] = [];
  const refused: string[] = [];
  for (const file of Array.from(list)) {
    if (file.size > FILE_MOST) {
      refused.push(`${file.name} is larger than 256 KB`);
      continue;
    }
    const text = await file.text();
    if (text.includes('\u0000')) {
      refused.push(`${file.name} is no text file`);
      continue;
    }
    files.push({ name: file.name.replace(/[/\\]/g, '_'), text });
  }
  return { files, refused };
}

/** The pane's box. */
export function Box({
  about,
  onAboutOff,
  commands,
  offered,
  choice,
  onChoice,
  busy,
  disabled,
  focus,
  onSend,
}: {
  /** What the request is about, as the screen or a way in names it. */
  about: About | undefined;
  /** The reader takes the line off. */
  onAboutOff: () => void;
  commands: readonly OfferedCommand[];
  offered: Offered;
  choice: RowChoice;
  onChoice: (next: RowChoice) => void;
  /** A turn runs: the next message waits for its end. */
  busy: boolean;
  /** The plane has no agent to send to. */
  disabled: boolean;
  /** Changes when the cursor is to be put in the box. */
  focus: number;
  onSend: (message: string, files: HandedFile[], choice: RowChoice) => void;
}): ReactNode {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<HandedFile[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const [over, setOver] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const chooser = useRef<HTMLInputElement>(null);

  useEffect(() => {
    field.current?.focus();
  }, [focus]);

  // The field grows with what is written in it, up to some eight lines.
  useEffect(() => {
    const element = field.current;
    if (element === null) return;
    element.style.height = 'auto';
    element.style.height = `${String(Math.min(element.scrollHeight, 180))}px`;
  }, [text]);

  // The menu of the coding assistant's own commands stands open while
  // the message is a slash and the start of a name.
  const typed = /^\/(\S*)$/.exec(text)?.[1];
  const menu = typed === undefined ? [] : menuCommands(commands, typed).slice(0, 8);
  const chosenAt = Math.min(at, Math.max(0, menu.length - 1));

  const take = async (list: FileList | File[]): Promise<void> => {
    const read = await readFiles(list);
    setRefused(read.refused);
    setFiles((held) => {
      const names = new Set(held.map((file) => file.name));
      const added = read.files.filter((file) => !names.has(file.name));
      return [...held, ...added].slice(0, FILES_MOST);
    });
  };

  const send = (): void => {
    const message = text.trim();
    if (message === '' || busy || disabled) return;
    onSend(message, files, sentChoice(offered, choice));
    setText('');
    setFiles([]);
    setRefused([]);
  };

  const choose = (command: OfferedCommand): void => {
    setText(`/${command.name} `);
    setAt(0);
    field.current?.focus();
  };

  const words = aboutWords(about);
  return (
    <div className="shrink-0 px-3 pt-1 pb-2.5">
      {words !== '' && (
        <div className="mb-1 flex min-w-0 items-center gap-1 text-xs text-ink-muted">
          <span className="truncate" title={words}>
            {words}
          </span>
          <button
            type="button"
            aria-label="Take this off the request"
            title="Take this off the request"
            onClick={onAboutOff}
            className="flex size-4 shrink-0 items-center justify-center rounded-sm hover:bg-hover hover:text-ink"
          >
            <X size={11} />
          </button>
        </div>
      )}
      {files.length > 0 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {files.map((file) => (
            <span
              key={file.name}
              className="mono flex h-6 max-w-full items-center gap-1 rounded-md border border-line-strong px-1.5 text-[11px] text-ink-secondary"
            >
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                aria-label={`Take ${file.name} off`}
                onClick={() => {
                  setFiles((held) => held.filter((one) => one.name !== file.name));
                }}
                className="shrink-0 text-ink-muted hover:text-ink"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}
      {refused.length > 0 && (
        <div role="alert" className="mb-1 text-xs text-bad">
          {refused.join('; ')}
        </div>
      )}
      <div className="relative">
        {menu.length > 0 && (
          <ul
            role="listbox"
            aria-label="The coding assistant's commands"
            className="sheet absolute right-0 bottom-full left-0 z-20 mb-1 max-h-72 overflow-y-auto p-1 text-[13px]"
          >
            {menu.map((command, index) => (
              <li key={command.name} role="option" aria-selected={index === chosenAt}>
                <button
                  type="button"
                  onMouseDown={(event) => {
                    // The press keeps the cursor in the box.
                    event.preventDefault();
                    choose(command);
                  }}
                  onMouseEnter={() => {
                    setAt(index);
                  }}
                  className={cx(
                    'flex w-full min-w-0 flex-col rounded-md px-2 py-1 text-left',
                    index === chosenAt && 'bg-hover',
                  )}
                >
                  <span className="mono truncate text-[12.5px] text-ink">
                    /{command.name}
                    {command.argumentHint !== undefined && (
                      <span className="text-ink-muted"> {command.argumentHint}</span>
                    )}
                  </span>
                  <span className="truncate text-xs text-ink-muted">{command.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div
          className={cx(
            FOOT_FRAME,
            'flex items-end gap-1 focus-within:border-ink-muted',
            over && 'border-ink',
          )}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => {
            setOver(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            if (event.dataTransfer.files.length > 0) void take(event.dataTransfer.files);
          }}
        >
          <textarea
            ref={field}
            rows={1}
            value={text}
            disabled={disabled}
            aria-label="Ask the coding assistant"
            placeholder="Ask…"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              setAt(0);
            }}
            onKeyDown={(event) => {
              // A key the input method takes is its own.
              if (composing(event)) return;
              if (menu.length > 0) {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const step = event.key === 'ArrowDown' ? 1 : -1;
                  setAt((chosenAt + step + menu.length) % menu.length);
                  return;
                }
                if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
                  const command = menu[chosenAt];
                  if (command !== undefined) {
                    event.preventDefault();
                    choose(command);
                    return;
                  }
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  setText('');
                  return;
                }
              }
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            className="block min-h-8 w-full min-w-0 flex-1 resize-none bg-transparent px-1.5 py-[5px] text-[14px] leading-[1.45] text-ink placeholder:text-ink-muted focus:outline-none disabled:opacity-50"
          />
          <input
            ref={chooser}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              if (event.target.files !== null) void take(event.target.files);
              event.target.value = '';
            }}
          />
          <IconButton
            label="Attach"
            disabled={disabled}
            onClick={() => {
              chooser.current?.click();
            }}
          >
            <Paperclip size={15} />
          </IconButton>
          <button
            type="button"
            disabled={disabled || busy || text.trim() === ''}
            onClick={send}
            className={cx(FOOT_BUTTON, 'shrink-0 rounded-md')}
          >
            Ask
          </button>
        </div>
      </div>
      <Row offered={offered} choice={choice} onChoice={onChoice} />
    </div>
  );
}
