// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  importAddress,
  importedNotebookName,
  notebookNameTrouble,
} from '@cernanto/package-format/browser';
import type { ImportTarget } from '@cernanto/package-format/browser';
import {
  ArrowDownToLine,
  FileText,
  Link2,
  LoaderCircle,
  Plus,
  SquarePen,
  UploadCloud,
  X,
} from 'lucide-react';
import { Tabs } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../api/plane.js';
import { importLink, importLocal } from '../state/imports.js';
import type { PreparedImport } from '../state/imports.js';
import { KindMark } from './party.js';
import { VibeMark } from './vibe-mark.js';
import { Button, Field, IconButton, Menu, MenuItem, Sheet, ErrorLine, cx } from './ui.js';

type AddProps = { onNew: () => void; onImport: () => void; framed?: boolean } & (
  { target: 'agent'; onRegistry: () => void; onAssistant: () => void } | { target: 'notebook' }
);

/** The two list headers use the same add menu and the same import entry. */
export function AddFileMenu(props: AddProps): ReactNode {
  const title = props.target === 'agent' ? 'Add an agent' : 'Add a notebook';
  return (
    <Menu
      align="start"
      trigger={
        <IconButton
          label={title}
          {...(props.framed ? { className: 'border border-line-strong bg-surface' } : {})}
        >
          <Plus size={17} />
        </IconButton>
      }
    >
      <MenuItem
        picture={<SquarePen size={20} strokeWidth={1.75} />}
        hint={<span className="block w-52">Start a draft here</span>}
        onSelect={props.onNew}
      >
        New {props.target}
      </MenuItem>
      {props.target === 'agent' && (
        <MenuItem
          picture={<KindMark kind="registry" size={20} />}
          hint="Install a published agent"
          onSelect={props.onRegistry}
        >
          From registry
        </MenuItem>
      )}
      <MenuItem
        picture={<ArrowDownToLine size={20} strokeWidth={1.75} />}
        hint="Upload files or use a URL"
        onSelect={props.onImport}
      >
        Import {props.target}…
      </MenuItem>
      {props.target === 'agent' && (
        <MenuItem
          picture={<VibeMark size={20} />}
          hint="Describe what the agent should do"
          onSelect={props.onAssistant}
        >
          With coding assistant
        </MenuItem>
      )}
    </Menu>
  );
}

const tabStyle =
  'flex flex-1 items-center justify-center gap-2 rounded-[5px] py-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-sm';

/** Mount for one import only. Dismissal cancels a pending download or local file read. */
export function ImportFiles({
  target,
  initialUrl,
  onClose,
  onRead,
}: {
  target: ImportTarget;
  initialUrl?: string | undefined;
  onClose: () => void;
  onRead: (selection: PreparedImport[], name?: string) => void;
}): ReactNode {
  const [mode, setMode] = useState(initialUrl ? 'url' : 'upload');
  const [notebookName, setNotebookName] = useState('');
  const [url, setUrl] = useState(initialUrl ?? '');
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const agent = target === 'agent';
  const fromUrl = mode === 'url';
  const changed = (list: FileList | null): void => {
    if (!list?.length || busy) return;
    setFiles(Array.from(list));
    setNotebookName('');
    setError(undefined);
  };
  useEffect(
    () => () => {
      pending.current?.abort();
    },
    [],
  );
  const close = (): void => {
    pending.current?.abort();
    onClose();
  };
  const latest = useRef(onRead);
  latest.current = onRead;
  const start = async (): Promise<void> => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setError(undefined);
    setBusy(true);
    try {
      const selection = fromUrl
        ? await importLink(target, url, controller.signal)
        : await importLocal(target, files, controller.signal);
      if (!controller.signal.aborted)
        latest.current(
          selection,
          !agent && selection.length === 1 ? notebookName.trim() || undefined : undefined,
        );
    } catch (e) {
      if (!controller.signal.aborted) setError(wordsOf(e));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  let invalid: string | undefined;
  let suggestion = !fromUrl && files.length === 1 ? files[0]?.name : undefined;
  if (fromUrl && url.trim()) {
    try {
      suggestion = importAddress(url, target).file;
    } catch (e) {
      invalid = wordsOf(e);
    }
  }
  if (!agent && suggestion && notebookName.trim())
    invalid = notebookNameTrouble(notebookName.trim());
  return (
    <Sheet
      open
      onOpenChange={(value) => {
        if (!value) close();
      }}
      title={`Import ${target}`}
      width={476}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
        className="flex min-w-0 flex-col gap-4"
      >
        <Tabs.Root
          value={mode}
          onValueChange={(value) => {
            setMode(value);
            setNotebookName('');
            setError(undefined);
          }}
        >
          <Tabs.List
            aria-label="Import method"
            className="mb-4 flex gap-1 rounded-lg border bg-sunken p-1"
          >
            <Tabs.Trigger type="button" disabled={busy} value="upload" className={tabStyle}>
              <UploadCloud size={16} />
              Upload files
            </Tabs.Trigger>
            <Tabs.Trigger type="button" disabled={busy} value="url" className={tabStyle}>
              <Link2 size={16} />
              From URL
            </Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="upload" className="flex min-w-0 flex-col gap-2">
            <input
              type="file"
              ref={input}
              multiple
              hidden
              accept={agent ? '.cern.md,.cern' : '.md,.markdown'}
              onChange={(e) => {
                changed(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={busy}
              className={cx(
                'flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong py-6 text-[13px] text-ink hover:bg-hover',
                over && 'bg-chosen ring-1 ring-accent',
              )}
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => {
                setOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                changed(e.dataTransfer.files);
              }}
            >
              <UploadCloud size={25} strokeWidth={1.5} className="mb-1 text-ink-secondary" />
              <span>
                Drop files here or{' '}
                <span className="font-medium text-accent-text underline underline-offset-2">
                  browse
                </span>
              </span>
              <span className="text-xs text-ink-muted">
                {agent ? '.cern.md sources and .cern packages' : '.md and .markdown notebooks'}
              </span>
            </button>
            {files.length > 0 && (
              <ul className="max-h-36 overflow-auto">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${String(index)}`}
                    className="flex items-center gap-2 py-1 text-[13px]"
                  >
                    <FileText size={15} />
                    <span className="min-w-0 flex-1 truncate" title={file.name}>
                      {file.name}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded p-1 hover:bg-hover"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => {
                        setFiles((old) => old.filter((_, i) => i !== index));
                        setError(undefined);
                      }}
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Tabs.Content>
          <Tabs.Content value="url" className="flex flex-col gap-2">
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
              File URL
              <Field
                type="url"
                autoFocus
                value={url}
                disabled={busy}
                required
                placeholder={
                  agent ? 'https://example.org/greeting.cern.md' : 'https://example.org/index.md'
                }
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => {
                  setUrl(event.target.value);
                  setError(undefined);
                }}
              />
            </label>
            <p className="text-xs leading-5 text-ink-secondary">
              Use a public file or GitHub link.{' '}
              {agent
                ? 'Sources support HTTP and HTTPS. Compiled packages require HTTPS.'
                : 'Import one Markdown file over HTTP or HTTPS. Linked files stay where they are.'}
            </p>
          </Tabs.Content>
        </Tabs.Root>
        {!agent && suggestion && (
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
            Notebook name
            <Field
              value={notebookName}
              placeholder={importedNotebookName(suggestion)}
              className="mono"
              disabled={busy}
              onChange={(event) => {
                setNotebookName(event.target.value);
                setError(undefined);
              }}
            />
          </label>
        )}
        {(error || invalid) && <ErrorLine>{error ?? invalid}</ErrorLine>}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" look="quiet" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            look="main"
            disabled={busy || (fromUrl ? !url.trim() || !!invalid : files.length === 0)}
          >
            {busy && <LoaderCircle className="animate-spin" size={14} />}
            {busy ? 'Reading…' : 'Import'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
