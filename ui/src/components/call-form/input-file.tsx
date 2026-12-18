// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { fileNameOf, fileURL } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  Link2,
  LoaderCircle,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import { Popover } from 'radix-ui';
import { createContext, useContext, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { Button, cx, ErrorLine } from '../ui.js';
import { DraftInputs, readDraftInput, readInputFile } from '../../state/notebooks.js';
import { fileKind, FileView } from './values.js';

/** A source is a file chosen by the user or a URL written into the command. */
export function FilePicker({
  label,
  onChoose,
  onMany,
  wide = false,
}: {
  label: string;
  onChoose: (source: File | string) => Promise<void>;
  onMany?: (files: File[]) => Promise<void>;
  wide?: boolean;
}): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const choose = async (source: File | string | File[]): Promise<void> => {
    setError(undefined);
    setBusy(true);
    try {
      if (typeof source === 'string' && (!fileURL(source) || /[\r\n]/.test(source)))
        throw new Error('Enter an HTTP or HTTPS file URL.');
      if (Array.isArray(source)) await onMany?.(source);
      else await onChoose(source);
      setOpen(false);
    } catch (e) {
      setError(wordsOf(e));
      setOpen(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <input
        type="file"
        multiple={onMany !== undefined}
        ref={input}
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          const file = files[0];
          event.target.value = '';
          if (file) void choose(onMany ? files : file);
        }}
      />
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setAddress(undefined);
          setError(undefined);
        }}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={`Attach a file to ${label}`}
            title="Attach a file"
            disabled={busy}
            onKeyDown={(e) => {
              e.stopPropagation();
            }}
            className={cx(
              'inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-ink-secondary hover:bg-hover hover:text-ink',
              wide ? 'h-8 w-full border border-dashed border-line-strong text-[13px]' : 'size-7',
            )}
          >
            {busy ? <LoaderCircle className="animate-spin" size={14} /> : <Paperclip size={14} />}
            {wide && 'Choose a file'}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={5}
            collisionPadding={10}
            aria-label={`Attach to ${label}`}
            onKeyDown={(e) => {
              e.stopPropagation();
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="z-[100] max-w-[calc(100vw-20px)] rounded-lg border border-line-strong bg-surface p-1 text-[13px] text-ink shadow-lg"
          >
            {address === undefined ? (
              <div className="flex min-w-44 flex-col">
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-hover"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                >
                  <Upload size={15} />
                  Upload file
                </button>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-hover"
                  disabled={busy}
                  onClick={() => {
                    setAddress('');
                    setError(undefined);
                  }}
                >
                  <Link2 size={15} />
                  From URL
                </button>
              </div>
            ) : (
              <form
                className="flex w-80 max-w-full items-center gap-2 p-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void choose(address.trim());
                }}
              >
                <input
                  type="url"
                  aria-label="File URL"
                  placeholder="https://example.com/file.pdf"
                  required
                  autoFocus
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                  }}
                  className="h-8 min-w-0 flex-1 rounded-md border bg-sunken px-2 text-ink outline-none focus:border-ink"
                />
                <Button type="submit" look="main" disabled={busy || !address.trim()}>
                  Attach
                </Button>
              </form>
            )}
            {error && (
              <div className="max-w-72 p-2">
                <ErrorLine>{error}</ErrorLine>
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}

const icons = {
  pdf: FileText,
  picture: FileImage,
  csv: FileSpreadsheet,
  json: FileJson,
  markdown: FileText,
  html: FileCode2,
  code: FileCode2,
  text: FileText,
};

// Importing someone else's Markdown must not make requests to third parties.
export const ImportedNotebook = createContext(false);

/** Load only when expanded. Local bytes from the Trace form need no network read. */
export function InputPreview({
  path,
  bytes,
}: {
  path: string;
  bytes?: Uint8Array | undefined;
}): ReactNode {
  const imported = useContext(ImportedNotebook);
  const draft = useContext(DraftInputs)?.find((file) => file.path === path);
  const [requested, setRequested] = useState(false);
  const url = imported ? fileURL(path) : undefined;
  const deferred = url !== undefined && !requested;
  const preview = useQuery({
    queryKey: [
      'input-preview',
      path.startsWith('notebooks/') ? 'workspace' : 'remote',
      path,
      draft?.key,
      draft?.sha256,
    ],
    queryFn: ({ signal }) => (draft ? readDraftInput(draft, signal) : readInputFile(path, signal)),
    enabled: !bytes && !deferred,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const data = bytes ?? preview.data;
  const pdf = fileKind(fileNameOf(path)) === 'pdf';
  return (
    <div
      className={cx(
        'my-1 w-full min-w-0 text-xs',
        !pdf && 'max-h-[min(60vh,32rem)] overflow-auto rounded-md border bg-surface p-2',
      )}
      onMouseDown={(event) => {
        event.stopPropagation();
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
      }}
    >
      {deferred ? (
        <Button
          small
          onClick={() => {
            setRequested(true);
          }}
        >
          Load preview from {url.host}
        </Button>
      ) : preview.error && !bytes ? (
        <ErrorLine>{wordsOf(preview.error)}</ErrorLine>
      ) : data ? (
        <FileView path={fileNameOf(path)} bytes={data} />
      ) : (
        <span className="text-ink-muted">Reading file…</span>
      )}
    </div>
  );
}

/** The whole filename toggles the inline preview. Only the cross removes a reference. */
export function InputChip({
  path,
  inRow = false,
  missing,
  onRemove,
  bytes,
}: {
  path: string;
  /** Use the argument grid for the chip and span both columns for its preview. */
  inRow?: boolean;
  missing?: boolean;
  onRemove: () => void;
  bytes?: Uint8Array | undefined;
}): ReactNode {
  const [open, setOpen] = useState(true);
  const id = useId();
  let name: string;
  let trouble: string | undefined;
  try {
    name = fileNameOf(path);
  } catch (e) {
    name = path;
    trouble = wordsOf(e);
  }
  const Icon = icons[fileKind(name)];
  return (
    <div
      className={inRow ? 'contents' : 'flex w-full min-w-0 flex-col items-start gap-1'}
      onKeyDown={(e) => {
        e.stopPropagation();
      }}
    >
      <span
        className={cx(
          'inline-flex h-7 max-w-full items-center rounded-md border border-line-strong bg-sunken text-[13px]',
          inRow && 'min-w-0 justify-self-start @sm:col-start-2',
          missing || trouble ? 'text-bad' : 'text-ink',
        )}
      >
        <button
          type="button"
          title={path}
          className="flex h-full min-w-0 items-center gap-1.5 rounded-l-md px-2 hover:bg-hover"
          aria-expanded={open && !missing && !trouble}
          aria-controls={open && !missing && !trouble ? id : undefined}
          disabled={missing || !!trouble}
          onClick={() => {
            setOpen((v) => !v);
          }}
        >
          {!missing && !trouble && (
            <ChevronRight
              aria-hidden="true"
              size={14}
              className={cx(
                'shrink-0 text-ink-secondary motion-safe:transition-transform',
                open && 'rotate-90',
              )}
            />
          )}
          <Icon size={14} className="shrink-0" />
          <span className="truncate">{name}</span>
        </button>
        <button
          type="button"
          className="grid h-full w-6 shrink-0 place-items-center rounded-r-md text-ink-muted hover:bg-hover hover:text-ink"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
        >
          <X size={13} />
        </button>
      </span>
      {(trouble || missing) && (
        <div className={inRow ? '@sm:col-start-2' : undefined}>
          <ErrorLine>{trouble ?? `File not found: ${path}`}</ErrorLine>
        </div>
      )}
      {open && !missing && !trouble && (
        <div id={id} className="col-span-full w-full min-w-0">
          <InputPreview path={path} bytes={bytes} />
        </div>
      )}
    </div>
  );
}
