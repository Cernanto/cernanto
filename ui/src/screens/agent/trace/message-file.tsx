// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { textOfFile } from '@cernanto/package-format/browser';
import { ChevronRight, File } from 'lucide-react';
import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import {
  FILE_ICONS,
  FileBrief,
  fileKindOf,
  FileView,
} from '../../../components/call-form/values.js';
import { cx } from '../../../components/ui.js';
import { fileFacts } from '../../../model/message-files.js';
import type { MessageFile } from '../../../model/message-files.js';

// A FILE A MESSAGE CARRIES, DRAWN IN THE MESSAGE, by what a notebook
// draws a file with. A picture shows itself and a PDF its first page,
// each at one height, which the place has before the file is read; any
// other file is its name and its size. A press opens a file where it
// stands, to the whole of it, and nothing of a file runs.

/**
 * The files of a conversation that stand open, each by the message and
 * the line that hold it, and the way to open and close one. A
 * conversation's column holds them: a message out of sight is not in
 * the document, and comes back as its reader left it.
 */
export const OpenFiles = createContext<
  { open: ReadonlySet<string>; toggle: (at: string) => void } | undefined
>(undefined);

/** A file's bytes from the text the wire spells them in, or nothing for a text that spells none. */
function bytesOf(base64: string): Uint8Array | undefined {
  let raw: string;
  try {
    raw = atob(base64);
  } catch {
    return undefined;
  }
  const bytes = new Uint8Array(raw.length);
  for (let at = 0; at < raw.length; at += 1) bytes[at] = raw.charCodeAt(at);
  return bytes;
}

/**
 * One file of a message: what it shows of itself, and under it the line
 * that names it, which opens and closes it.
 *
 * @param at - The message and the line that hold the file, by which the conversation keeps it open.
 * @param name - The file's name as the message writes it, the searched words marked in it.
 */
export function MessageFileTile({
  file,
  at,
  name,
}: {
  file: MessageFile;
  at: string;
  name: ReactNode;
}): ReactNode {
  const held = useContext(OpenFiles);
  const [alone, setAlone] = useState(false);
  const open = held === undefined ? alone : held.open.has(at);
  const toggle = (): void => {
    if (held === undefined) setAlone((value) => !value);
    else held.toggle(at);
  };
  const told = fileKindOf(file.name, file.contentType);
  const shows = told === 'picture' || told === 'pdf';
  // The bytes are read where they are drawn, and where they alone tell what the file is.
  const wanted = shows || open || told === undefined;
  const bytes = useMemo(
    () => (wanted && file.base64 !== undefined ? bytesOf(file.base64) : undefined),
    [wanted, file.base64],
  );
  // A file whose name and type tell no kind is drawn as a text where its bytes are one.
  const kind = useMemo(
    () => told ?? (bytes !== undefined && textOfFile(bytes) !== undefined ? 'text' : undefined),
    [told, bytes],
  );
  const Icon = kind === undefined ? File : FILE_ICONS[kind];
  const drawn = kind !== undefined && file.base64 !== undefined;
  const words = (
    <>
      <Icon size={14} className="shrink-0" />
      {file.name !== '' && <span className="truncate">{name}</span>}
      <span className="shrink-0 text-ink-muted">{fileFacts(file)}</span>
    </>
  );
  return (
    <div
      className="flex max-w-full min-w-0 flex-col items-start gap-1"
      onClick={(event) => {
        // A press on a file is the file's, and chooses no call.
        event.stopPropagation();
      }}
    >
      {shows &&
        bytes !== undefined &&
        (open ? (
          told === 'picture' ? (
            <div className="max-w-full cursor-zoom-out" onClick={toggle}>
              <FileView path={file.name} bytes={bytes} type={file.contentType} />
            </div>
          ) : (
            <div className="w-[min(880px,75vw)] max-w-full">
              <FileView path={file.name} bytes={bytes} type={file.contentType} />
            </div>
          )
        ) : (
          <div className="h-44 w-full [--call-page-height:11rem]">
            <FileBrief path={file.name} bytes={bytes} type={file.contentType} onOpen={toggle} />
          </div>
        ))}
      <span
        className={cx(
          'inline-flex h-7 max-w-full items-center rounded-md border border-line-strong bg-sunken text-[13px]',
          file.base64 === undefined ? 'text-ink-muted' : 'text-ink',
        )}
      >
        {drawn ? (
          <button
            type="button"
            aria-expanded={open}
            className="flex h-full min-w-0 items-center gap-1.5 rounded-md px-2 hover:bg-hover"
            onClick={toggle}
          >
            <ChevronRight
              aria-hidden="true"
              size={14}
              className={cx(
                'shrink-0 text-ink-secondary motion-safe:transition-transform',
                open && 'rotate-90',
              )}
            />
            {words}
          </button>
        ) : (
          <span className="flex h-full min-w-0 items-center gap-1.5 px-2">{words}</span>
        )}
      </span>
      {!shows && open && drawn && bytes !== undefined && (
        <div className="max-h-[min(60vh,32rem)] w-[min(640px,70vw)] max-w-full overflow-auto rounded-md border bg-surface p-2 text-xs">
          <FileView path={file.name} bytes={bytes} type={file.contentType} />
        </div>
      )}
    </div>
  );
}
