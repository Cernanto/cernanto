// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { Code, languageOfFile } from '../code.js';
import { Markdown } from '../markdown.js';
import { Button, Quiet } from '../ui.js';

// WHAT A NOTEBOOK DRAWS A VALUE AND A FILE WITH. A value is a tree that
// opens and closes. A file is drawn by its name's ending: a text as it
// reads, a picture as a picture, a PDF as a sequence of pages, a
// table for a CSV. NOTHING IN A FILE RUNS: workspace files may be
// another publisher's, so HTML stands in a frame that runs no script,
// and an SVG is drawn as a picture.

const PdfView = lazy(() => import('./pdf-view.js'));

/** How many entries of a list or a record a tree shows before it asks. */
const ENTRIES_SHOWN = 60;

/** How deep a tree stands open when it is first drawn. */
const OPEN_DEPTH = 2;

function Leaf({ value }: { value: unknown }): ReactNode {
  if (value === null) return <span className="text-ink-muted">null</span>;
  if (value === undefined) return <span className="text-ink-muted">nothing</span>;
  if (typeof value === 'string') {
    return (
      <span className="break-words whitespace-pre-wrap text-ink">{JSON.stringify(value)}</span>
    );
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return <span className="figures text-accent-text">{String(value)}</span>;
  }
  return <span className="text-ink-muted">{typeof value}</span>;
}

/** One value with its name: a leaf on its line, a list or a record that opens. */
function Branch({
  name,
  value,
  depth,
}: {
  name: string | undefined;
  value: unknown;
  depth: number;
}): ReactNode {
  const nested = typeof value === 'object' && value !== null;
  const [open, setOpen] = useState(depth < OPEN_DEPTH);
  const [all, setAll] = useState(false);
  const label = name === undefined ? null : <span className="text-ink-secondary">{name}: </span>;
  if (!nested) {
    return (
      <div className={depth === 0 ? undefined : 'pl-4'}>
        {label}
        <Leaf value={value} />
      </div>
    );
  }
  const list = Array.isArray(value);
  const entries: [string, unknown][] = list
    ? value.map((one, index): [string, unknown] => [String(index), one])
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const shown = all ? entries : entries.slice(0, ENTRIES_SHOWN);
  const marks = list ? ['[', ']'] : ['{', '}'];
  if (count === 0) {
    return (
      <div className="pl-4">
        {label}
        <span className="text-ink-muted">{marks.join('')}</span>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
        className="flex w-full items-start gap-0.5 rounded-sm text-left hover:bg-hover"
      >
        <span className="mt-[3px] flex w-3.5 shrink-0 justify-center text-ink-muted">
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </span>
        <span className="min-w-0">
          {label}
          <span className="text-ink-muted">
            {marks[0]}
            {!open && (
              <>
                {' '}
                {list
                  ? `${String(count)} ${count === 1 ? 'entry' : 'entries'}`
                  : entries
                      .slice(0, 4)
                      .map(([key]) => key)
                      .join(', ') + (count > 4 ? ', …' : '')}{' '}
                {marks[1]}
              </>
            )}
          </span>
        </span>
      </button>
      {open && (
        <div className="ml-[7px] border-l pl-2">
          {shown.map(([key, one]) => (
            <Branch key={key} name={list ? undefined : key} value={one} depth={depth + 1} />
          ))}
          {count > shown.length && (
            <button
              type="button"
              className="pl-4 text-ink-muted underline hover:text-ink"
              onClick={() => {
                setAll(true);
              }}
            >
              {String(count - shown.length)} more
            </button>
          )}
          <div className="pl-4 text-ink-muted">{marks[1]}</div>
        </div>
      )}
    </div>
  );
}

/** One JSON value as a tree that opens and closes. */
export function JsonTree({ value }: { value: unknown }): ReactNode {
  return (
    <div className="mono text-xs leading-relaxed">
      <Branch name={undefined} value={value} depth={0} />
    </div>
  );
}

/** The kinds a file is drawn as, by its name's ending. */
export type FileKind = 'picture' | 'pdf' | 'csv' | 'json' | 'markdown' | 'html' | 'code' | 'text';

const PICTURES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/** A name's ending, in small letters. */
function endingOf(path: string): string {
  return path.slice(path.lastIndexOf('.') + 1).toLowerCase();
}

/** The kind a name's ending tells, or nothing for an ending no kind is drawn by. */
function kindOfEnding(path: string): FileKind | undefined {
  const ending = endingOf(path);
  if (Object.hasOwn(PICTURES, ending)) return 'picture';
  if (ending === 'pdf') return 'pdf';
  if (ending === 'csv' || ending === 'tsv') return 'csv';
  if (ending === 'json') return 'json';
  if (ending === 'md' || ending === 'markdown') return 'markdown';
  if (ending === 'html' || ending === 'htm') return 'html';
  if (['ts', 'tsx', 'js', 'mjs', 'yaml', 'yml'].includes(ending)) return 'code';
  return undefined;
}

/**
 * The kind a file is drawn as, by its name's ending.
 *
 * @example fileKind('notebooks/data/HK-77812.pdf'); // 'pdf'
 */
export function fileKind(path: string): FileKind {
  return kindOfEnding(path) ?? 'text';
}

/** A content type without its parameters, in small letters. */
function plainType(contentType: string): string {
  return (contentType.split(';', 1)[0] ?? '').trim().toLowerCase();
}

/** The kinds a content type is drawn as, the pictures aside. */
const TYPE_KINDS: Readonly<Record<string, FileKind>> = {
  'application/pdf': 'pdf',
  'text/csv': 'csv',
  'application/json': 'json',
  'text/markdown': 'markdown',
  'text/html': 'html',
};

/**
 * The kind a file that comes with a content type is drawn as: by its
 * name's ending, and by its content type where the ending tells none.
 * Nothing for a file that neither tells.
 *
 * @example fileKindOf('scan', 'image/png'); // 'picture'
 */
export function fileKindOf(path: string, contentType: string): FileKind | undefined {
  const byName = kindOfEnding(path);
  if (byName !== undefined) return byName;
  const type = plainType(contentType);
  if (Object.values(PICTURES).includes(type)) return 'picture';
  if (Object.hasOwn(TYPE_KINDS, type)) return TYPE_KINDS[type];
  return type.startsWith('text/') ? 'text' : undefined;
}

/** The content type a picture is handed to the browser under. */
function pictureType(path: string, contentType: string | undefined): string | undefined {
  return (
    PICTURES[endingOf(path)] ?? (contentType === undefined ? undefined : plainType(contentType))
  );
}

/** The icon of each kind of file. */
export const FILE_ICONS: Readonly<Record<FileKind, LucideIcon>> = {
  pdf: FileText,
  picture: FileImage,
  csv: FileSpreadsheet,
  json: FileJson,
  markdown: FileText,
  html: FileCode2,
  code: FileCode2,
  text: FileText,
};

/** A file's weight in a reader's words. */
export function weightWords(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** An address of the browser's own for some bytes, let go when they are no longer shown. */
function useBlobAddress(bytes: Uint8Array, type: string | undefined): string | undefined {
  const [address, setAddress] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (type === undefined) return;
    const made = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    setAddress(made);
    return () => {
      URL.revokeObjectURL(made);
    };
  }, [bytes, type]);
  return address;
}

/** How many lines of a table are drawn before it asks. */
const LINES_SHOWN = 200;

/** A CSV as a table. Its lines and fields are read by PapaParse, asked for when a table is first shown. */
function CsvTable({ text, tabs }: { text: string; tabs: boolean }): ReactNode {
  const [rows, setRows] = useState<string[][] | undefined>(undefined);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let here = true;
    void import('papaparse')
      .then((papa) => {
        if (!here) return;
        const read = papa.default.parse<string[]>(text, {
          skipEmptyLines: true,
          ...(tabs ? { delimiter: '\t' } : {}),
        });
        setRows(read.data);
      })
      .catch((error: unknown) => {
        if (here) setTrouble(wordsOf(error));
      });
    return () => {
      here = false;
    };
  }, [text, tabs]);
  if (trouble !== undefined) return <Quiet>{trouble}</Quiet>;
  if (rows === undefined) return <Quiet>Reading the table…</Quiet>;
  const [head, ...lines] = rows;
  const shown = all ? lines : lines.slice(0, LINES_SHOWN);
  return (
    <div className="overflow-auto">
      <table className="border-collapse text-xs">
        {head !== undefined && (
          <thead>
            <tr>
              {head.map((cell, index) => (
                <th
                  key={index}
                  className="sticky top-0 border bg-sunken px-2 py-1 text-left font-semibold"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {shown.map((line, at) => (
            <tr key={at}>
              {line.map((cell, index) => (
                <td key={index} className="border px-2 py-1 align-top whitespace-pre-wrap">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {lines.length > shown.length && (
        <Button
          small
          look="quiet"
          className="mt-2"
          onClick={() => {
            setAll(true);
          }}
        >
          {String(lines.length - shown.length)} more lines
        </Button>
      )}
    </div>
  );
}

function textOf(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

/** How large a text is drawn whole: a longer one is saved to be read. */
const TEXT_SHOWN = 400_000;

/**
 * A picture or a PDF drawn small, as a message carries it: a picture at
 * the height of the place it is given, a PDF by its first page. A press
 * on either asks for the whole of it.
 */
export function FileBrief({
  path,
  bytes,
  type,
  onOpen,
}: {
  path: string;
  bytes: Uint8Array;
  /** The file's content type, which tells its kind where its name's ending does not. */
  type: string;
  onOpen: () => void;
}): ReactNode {
  const kind = fileKindOf(path, type);
  const address = useBlobAddress(bytes, kind === 'picture' ? pictureType(path, type) : undefined);
  if (kind === 'picture') {
    return (
      <button
        type="button"
        aria-label={`Show ${path === '' ? 'the picture' : path} large`}
        className="block h-full max-w-full cursor-zoom-in"
        onClick={onOpen}
      >
        {address !== undefined && (
          // An SVG is drawn as a picture, where nothing of it runs.
          <img
            src={address}
            alt=""
            className="h-full w-auto max-w-full rounded-sm object-contain object-left"
          />
        )}
      </button>
    );
  }
  if (kind === 'pdf') {
    return (
      <Suspense fallback={<Quiet>Loading PDF…</Quiet>}>
        <PdfView bytes={bytes} name={path === '' ? 'PDF' : path} onOpen={onOpen} />
      </Suspense>
    );
  }
  return null;
}

/** One file, drawn by its name's ending, and by its content type where it comes with one and the ending tells no kind. */
export function FileView({
  path,
  bytes,
  type,
}: {
  path: string;
  bytes: Uint8Array;
  type?: string;
}): ReactNode {
  const kind = type === undefined ? fileKind(path) : (fileKindOf(path, type) ?? 'text');
  const ending = endingOf(path);
  const address = useBlobAddress(bytes, kind === 'picture' ? pictureType(path, type) : undefined);
  const text = useMemo(
    () => (kind === 'picture' || kind === 'pdf' ? '' : textOf(bytes.subarray(0, TEXT_SHOWN))),
    [bytes, kind],
  );
  const cut = bytes.length > TEXT_SHOWN && kind !== 'picture' && kind !== 'pdf';
  const parsed = useMemo((): { value: unknown } | undefined => {
    if (kind !== 'json' || cut) return undefined;
    try {
      return { value: JSON.parse(text) as unknown };
    } catch {
      return undefined;
    }
  }, [kind, text, cut]);

  let body: ReactNode;
  if (kind === 'picture') {
    // An SVG is drawn as a picture, where nothing of it runs.
    body =
      address === undefined ? null : (
        <img src={address} alt={path} className="max-h-[64vh] max-w-full object-contain" />
      );
  } else if (kind === 'pdf') {
    body = (
      <Suspense fallback={<Quiet>Loading PDF…</Quiet>}>
        <PdfView bytes={bytes} name={path} />
      </Suspense>
    );
  } else if (kind === 'csv') {
    body = <CsvTable text={text} tabs={ending === 'tsv'} />;
  } else if (kind === 'json' && parsed !== undefined) {
    body = <JsonTree value={parsed.value} />;
  } else if (kind === 'markdown') {
    body = <Markdown text={text} />;
  } else if (kind === 'html') {
    // A closed frame: no script runs in it, and it reaches nothing of the page.
    body = (
      <iframe
        srcDoc={text}
        sandbox=""
        title={path}
        className="h-[60vh] w-full rounded-md border bg-white"
      />
    );
  } else if (kind === 'code' || kind === 'json') {
    body = (
      <div className="h-[60vh] overflow-hidden rounded-md border">
        <Code text={text} language={languageOfFile(path)} label={path} />
      </div>
    );
  } else {
    body = (
      <pre className="mono overflow-auto text-xs leading-relaxed whitespace-pre-wrap text-ink">
        {text}
      </pre>
    );
  }
  return (
    <div className="flex min-h-0 flex-col gap-2">
      {body}
      {cut && (
        <p className="text-xs text-ink-muted">
          The first {weightWords(TEXT_SHOWN)} of {weightWords(bytes.length)} are shown. Save the
          file to read the rest.
        </p>
      )}
    </div>
  );
}
