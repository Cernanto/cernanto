// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  isNotebookCell,
  parseNotebook,
  quotedWord,
  notebookNameTrouble,
  notebookPath,
  notebookRevisionSubject,
  sheetCells,
  textCellWords,
  withCellCommand,
  withCommandBeside,
  withSheetCellMoved,
  withSheetCellRemoved,
  withTextBeside,
  withTextCell,
} from '@cernanto/package-format/browser';
import type { NotebookCell, SheetCell } from '@cernanto/package-format/browser';
import { useQueries } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Download, MoreHorizontal, PanelLeftOpen, Trash2, Undo2 } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { standaloneURL, framed, keepContext } from '../../api/connection.js';
import { wordsOf } from '../../api/plane.js';
import { useStanding } from '../../app/standing.js';
import { contractQuery, useAskAgain } from '../../api/queries.js';
import { ImportedNotebook } from '../../components/call-form/input-file.js';
import { NotebookMaps } from './map-activity.js';
import { NotebookImport } from './import.js';
import { getPref } from '../../state/prefs.js';
import { headingAnchor, linkOf, linkedNotebookURL } from '../../app/notebook-links.js';
import type { LinkedFrom } from '../../app/notebook-links.js';
import { Code } from '../../components/code.js';
import type { Follow } from '../../components/markdown.js';
import {
  Button,
  ErrorLine,
  Field,
  IconButton,
  Menu,
  MenuItem,
  Quiet,
  Sheet,
  Tag,
} from '../../components/ui.js';
import { useFileView, ViewSwitch } from '../../components/view-switch.js';
import { functionCards } from '../../model/contract.js';
import {
  emptyCommand,
  isOpen,
  notebookPlace,
  placesWithOneAdded,
  placesWithOneChanged,
  placesWithOneRemoved,
} from '../../model/notebook.js';
import type { Origin, PlaceMap, ReadNotebook } from '../../model/notebook.js';
import { mergeCells, mergedRange, splitCell } from '../../model/notebook-edit.js';
import { validEmbed } from '../../shared/notebook-embed.js';
import type { EmbedDisplay } from './embed.js';
import { helpFor } from '../../model/call-form.js';
import type { HelpFunction } from '../../model/notebook-help.js';
import { useNamedAgents, usePlaneAgents } from '../../model/plane-agents.js';
import { ALL_NAMESPACES, NAMESPACE } from '../../state/namespace.js';
import { NotebookRunner } from '../../state/notebook-run.js';
import type { RunSnapshot, RunNotebook } from '../../state/notebook-run.js';
import {
  DraftInputs,
  stillEditing,
  readInputFile,
  uploadInputFile,
  useWorkspaceFiles,
  drawId,
  useNotebookDraftKept,
  removeNotebook,
  publishDraft,
  useAskNotebooks,
  useNotebook,
  useNotebookDraft,
  useNotebookDrafts,
  useNotebookListHidden,
  useNotebooks,
} from '../../state/notebooks.js';
import type { NotebookDraft } from '../../state/notebooks.js';
import { useClock } from '../../state/prefs.js';
import { saveFile } from '../../state/save.js';
import { sha256Hex } from '../../state/sha256.js';
import type { PendingEditor } from '../../components/call-form/command-field.js';
import type { NotebookHelps } from './form.js';
import { CopyButton } from '../agent/trace/body.js';
import { RawAnswer } from './results.js';
import { CommandCell, TextCell } from './sheet-cell.js';
import { followSheet, useSheetPosition } from './position.js';
import { ReplySummary } from './run-summary.js';
import { NotebookToolbar } from './toolbar.js';
import type { CellKind, CellMarks } from './toolbar.js';

// ONE NOTEBOOK, OPEN, AS A NOTEBOOK'S READER KNOWS ONE: a sheet of
// cells, a text or a command, with one of them selected; a bar of marks
// above it that act on the selected cell; a number at each command's
// left; and what a command answered right under it. Opening it runs
// nothing. A cell runs in the namespace the page stands in, and what an
// edit changes is a draft the browser keeps until it is saved.

const encoder = new TextEncoder();

/** The revision of what is shown: the namespace's own, or one of the draft's text. */
function shownRevision(
  origin: Origin,
  name: string,
  held: ReadNotebook | null | undefined,
  draft: NotebookDraft | null,
): string | undefined {
  if (draft === null) return held?.revision;
  const subject = notebookRevisionSubject({
    origin,
    name,
    text: sha256Hex(encoder.encode(draft.text)),
  });
  const inputs = draft.files?.map((file) => [file.path, file.sha256]);
  return `draft-${sha256Hex(encoder.encode(inputs?.length ? JSON.stringify([subject, inputs]) : subject))}`;
}

const NO_RUN: RunSnapshot = {
  run: undefined,
  parts: [],
  readings: new Map(),
  views: new Map(),
  all: undefined,
  queued: new Set(),
  step: undefined,
  trouble: undefined,
};

/** What an act of the sheet says of the cells' places: the text it found, the text it made, and where each cell of the one stands in the other. */
interface Edit {
  from: string;
  to: string;
  placeOf: PlaceMap;
}

function useRunner(
  notebook: RunNotebook | undefined,
  planeChanged: () => void,
  onOpen: (opened: NotebookRunner) => void,
  edit: { current: Edit | undefined },
): { runner: NotebookRunner | undefined; shot: RunSnapshot } {
  const [clock] = useClock();
  const [runner, setRunner] = useState<NotebookRunner | undefined>(undefined);
  const before = useRef<{ runner: NotebookRunner; text: string }>(undefined);
  useLayoutEffect(
    () => () => {
      before.current?.runner.dispose();
      before.current = undefined;
    },
    [],
  );
  useLayoutEffect(() => {
    const was = before.current;
    if (!notebook) {
      was?.runner.endAll();
      edit.current = undefined;
      return;
    }
    const said = edit.current;
    edit.current = undefined;
    if (was) {
      const places =
        said && said.from === was.text && said.to === notebook.text ? said.placeOf : undefined;
      was.runner.revise(notebook, places, clock === 'utc');
      was.text = notebook.text;
      if (was.runner.snapshot().run) onOpen(was.runner);
      return;
    }
    const next = new NotebookRunner(notebook, {
      page: { namespace: NAMESPACE, all: ALL_NAMESPACES },
      utc: clock === 'utc',
      fileBytes: readInputFile,
      planeChanged,
    });
    before.current = { runner: next, text: notebook.text };
    setRunner(next);
    void next.open().then(() => {
      if (before.current?.runner === next) onOpen(next);
    });
  }, [notebook, clock, edit, onOpen, planeChanged]);
  const subscribe = useCallback(
    (listener: () => void) => runner?.subscribe(listener) ?? (() => undefined),
    [runner],
  );
  const shot = useSyncExternalStore(subscribe, () => runner?.snapshot() ?? NO_RUN);
  return { runner, shot };
}

/** What a command field offers: the namespace's agents, and each agent's functions once its contract was read. */
function useHelps(planeAgents: NotebookHelps['planeAgents']): NotebookHelps {
  const [asked, setAsked] = useState<readonly string[]>([]);
  const read = useQueries({
    queries: asked.map(contractQuery),
  });
  const agents = useMemo(
    () =>
      planeAgents.agents
        .filter((agent) => !agent.pair)
        .map((agent) => ({
          id: agent.id,
          type: agent.ls.type,
          description: agent.entry?.description,
        })),
    [planeAgents.agents],
  );
  const known = useMemo(() => {
    const out = new Map<string, readonly HelpFunction[]>();
    asked.forEach((agent, index) => {
      const answer = read[index];
      if (answer?.data !== undefined) {
        const { contract, functions } = answer.data;
        out.set(agent, contract ? functionCards(contract, functions).map(helpFor) : []);
      } else if (answer?.isError === true) out.set(agent, []);
    });
    return out;
    // The answers are told by how many of them stand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, read.map((one) => one.status + String(one.dataUpdatedAt)).join(',')]);
  const functionsOf = useCallback((agent: string) => known.get(agent), [known]);
  const askFor = useCallback((agent: string) => {
    setAsked((previous) => (previous.includes(agent) ? previous : [...previous, agent]));
  }, []);
  return { agents, functionsOf, askFor, planeAgents };
}

/** The last part of a notebook's name: what a file of it is saved as. */
function lastPart(name: string): string {
  return name.slice(name.lastIndexOf('/') + 1);
}

/** What a cell holds when it is cut or copied. */
type Clip =
  | {
      kind: 'command';
      command: string;
      shown?: string | undefined;
      rules: Pick<NotebookCell, 'own' | 'waits'>;
    }
  | { kind: 'text'; words: string };

/** The cell the keys act on: one of the sheet's cells by its place, or the new cell a reader writes in. */
type Selected = number | 'new';

/**
 * The new cell: where it stands on the sheet (at its end where none is
 * said), its kind, what was typed in it, and whether it was opened, by
 * an insert or by the run of the last cell, and so stands on the sheet
 * until it is written or taken out.
 */
interface Fresh {
  at: number | undefined;
  kind: CellKind;
  text: string;
  opened: boolean;
}

const NO_NEW_CELL: Fresh = { at: undefined, kind: 'command', text: '', opened: false };

/** Where a cell stands on a sheet after an edit: the cell of its kind and its words nearest to where it is expected. */
function placeOn(sheet: readonly SheetCell[], cell: SheetCell, near: number): number {
  const same = (one: SheetCell): boolean =>
    one.kind === 'cell' && cell.kind === 'cell'
      ? one.command === cell.command
      : one.kind === 'text' && cell.kind === 'text' && one.text.includes(cell.text.trim());
  let best = -1;
  sheet.forEach((one, index) => {
    if (same(one) && (best === -1 || Math.abs(index - near) < Math.abs(best - near))) best = index;
  });
  return best === -1 ? Math.max(0, Math.min(near, sheet.length - 1)) : best;
}

/** One notebook, open. */
/** The heading of the sheet's text that an anchor names, repeated headings counted as the text's own are. */
function headingOnSheet(sheet: HTMLElement, anchor: string): HTMLElement | undefined {
  const seen = new Map<string, number>();
  for (const heading of sheet.querySelectorAll<HTMLElement>(
    '.nb-text :is(h1, h2, h3, h4, h5, h6)',
  )) {
    const own = headingAnchor(heading.textContent);
    const times = seen.get(own) ?? 0;
    seen.set(own, times + 1);
    if ((times === 0 ? own : `${own}-${String(times)}`) === anchor) return heading;
  }
  return undefined;
}

export function NotebookView({
  origin,
  name,
  at,
  embed,
}: {
  origin: Origin;
  name: string;
  embed?: EmbedDisplay;
  /** The heading the address names, for the notebook to open at. */
  at?: string | undefined;
}): ReactNode {
  const [listHidden, hideList] = useNotebookListHidden();
  const navigate = useNavigate();
  const router = useRouter();
  const listed = useNotebooks();
  const held = useNotebook(origin, name);
  const removal = useRef<{ revision: string; draft: NotebookDraft | null } | undefined>(undefined);
  const [draft, setDraft] = useNotebookDraft(origin, name);
  const draftKept = useNotebookDraftKept(origin, name);
  const standing = useStanding();
  const saving = useRef(false);
  // Pin what the reader began editing. Private input stays in the field.
  const input = useRef<{
    text: string;
    draft: NotebookDraft | null;
    revision?: string | undefined;
  }>(undefined);
  const pendingEditor = useRef<PendingEditor>({
    current: undefined,
    input: () => undefined,
    canCommit: () => false,
    finish: () => {
      input.current = undefined;
    },
  }).current;
  const drafts = useNotebookDrafts();
  const [linked, setLinked] = useState<string>();
  const source = getPref<{ revision: string; directory: string } | null>(
    `notebook.directory.${origin}/${name}`,
    null,
  );
  const directory =
    draft?.directory ?? (source?.revision === held.data?.revision ? source?.directory : undefined);
  const askNotebooks = useAskNotebooks();
  const askAgain = useAskAgain();
  const planeAgents = usePlaneAgents();
  const agents = useNamedAgents(planeAgents);
  const helps = useHelps(planeAgents);
  const [preferredView, setView] = useFileView('notebook.view');
  const view = embed ? 'rendered' : preferredView;
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const pendingAttachments = useRef(new Set<symbol>());
  const [attaching, setAttaching] = useState(false);
  const workspace = useWorkspaceFiles();
  const [asking, setAsking] = useState<'save-as' | 'remove' | undefined>(undefined);
  const [saveName, setSaveName] = useState(name);
  const [anchor, setAnchor] = useState<number>();
  const [selected, setSelected] = useState<Selected>(0);
  const [mode, setMode] = useState<'command' | 'edit'>('command');
  const [fresh, setFresh] = useState<Fresh>(NO_NEW_CELL);
  const [clip, setClip] = useState<Clip | undefined>(undefined);
  // What a reader typed into a cell that is their own to run: this window's, for one run, kept nowhere.
  const [typedOwn, setTypedOwn] = useState<ReadonlyMap<NotebookCell, string>>(new Map());
  const typedNow = useRef(new Map<NotebookCell, string>());
  const sheetBox = useRef<HTMLDivElement>(null);
  const history = useRef<string[]>([]);
  const undone = useRef<string[]>([]);
  const lastDelete = useRef(0);
  // The save its key asks for is made once the text that was being typed stands in the draft.
  const [saveAsked, setSaveAsked] = useState(0);
  const saveNow = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (saveAsked > 0) saveNow.current();
  }, [saveAsked]);
  // What the new cell just became, for the keys that run it and go on: its place on the sheet, and among the commands where it is one.
  const taken = useRef<{ index: number; place: number | undefined } | undefined>(undefined);

  const incoming = draft?.text ?? held.data?.text;
  const original = input.current;
  if (
    original &&
    saving.current &&
    original.text === incoming &&
    (!draft || draft.id === original.draft?.id)
  ) {
    original.draft = draft;
    original.revision = held.data?.revision;
  }
  const conflict =
    !!original &&
    (original.text !== incoming ||
      original.revision !== held.data?.revision ||
      original.draft?.id !== draft?.id ||
      original.draft?.at !== draft?.at ||
      original.draft?.base !== draft?.base);
  const pinned = conflict && mode === 'edit' ? original : undefined;
  const text = pinned?.text ?? incoming;
  const shownDraft = pinned ? pinned.draft : draft;
  useEffect(() => {
    if (mode === 'command') pendingEditor.finish();
  }, [mode, pendingEditor]);
  const revision = useMemo(
    () =>
      pinned && !shownDraft ? pinned.revision : shownRevision(origin, name, held.data, shownDraft),
    [origin, name, held.data, shownDraft, pinned],
  );
  const parsed = useMemo(() => parseNotebook(text ?? ''), [text]);
  const { parts, sheet, commands } = parsed;
  // Keep one document, one runner and the original cell keys at both sizes.
  // Full screen changes the space available, never what Run all executes.
  const excerpt = embed?.excerpt;
  const limited = excerpt;
  const first = limited?.from ?? 0;
  const untilPlace = limited?.until ?? commands.length;
  const firstRow =
    first || limited?.commandsOnly
      ? sheet.findIndex((c) => c.kind === 'cell' && c.place === first)
      : 0;
  const lastRow =
    limited?.until === undefined && !limited?.commandsOnly
      ? sheet.length - 1
      : sheet.findIndex((c) => c.kind === 'cell' && c.place === untilPlace - 1);
  const inline = embed && !embed.expanded && window.frameElement !== null;
  const notebook = useMemo(
    () =>
      text === undefined || revision === undefined
        ? undefined
        : { origin, name, revision, text, parsed, files: shownDraft?.files },
    [origin, name, revision, text, parsed, shownDraft?.files],
  );
  // Edits can be committed and run by the same key. A queued dispatch
  // names the exact document to prevent a later edit taking its place.
  const changing = useRef<string | undefined>(undefined);
  const runWhenOpen = useRef<{ text: string; execute: (open: NotebookRunner) => void } | undefined>(
    undefined,
  );
  const edit = useRef<Edit | undefined>(undefined);
  const opened = useCallback((open: NotebookRunner) => {
    changing.current = undefined;
    const queued = runWhenOpen.current;
    runWhenOpen.current = undefined;
    if (queued && !pendingAttachments.current.size && open.matches(queued.text))
      queued.execute(open);
  }, []);
  const { runner, shot } = useRunner(notebook, askAgain, opened, edit);
  useLayoutEffect(() => {
    if (conflict) runner?.endAll();
  }, [conflict, runner]);
  useLayoutEffect(() => {
    typedNow.current.clear();
    setTypedOwn((before) => (before.size ? new Map() : before));
    if (parsed.error && !excerpt) {
      runWhenOpen.current = undefined;
      changing.current = undefined;
      setView('raw');
    }
  }, [parsed, setView, excerpt]);
  // What the new cell became is for the keys of the press that wrote it: it is no word once the text was drawn again.
  useEffect(() => {
    taken.current = undefined;
  }, [text]);
  // The sheet of a notebook that was just opened takes the keys.
  const sheetOf = `${origin}/${name}`;
  const read = text !== undefined;
  const halt = shot.step?.do === 'halt' ? shot.step : undefined;
  const running = shot.all !== undefined && !halt && shot.step?.do !== 'done';
  // Let a same-origin host avoid navigating away from a running batch.
  useLayoutEffect(() => {
    if (!framed) return;
    const frame = window.frameElement;
    if (!frame) return;
    frame.setAttribute('data-notebook', NAMESPACE + '#' + notebookPlace(origin, name));
    frame.toggleAttribute('data-notebook-running', running);
    const clear = () => {
      frame.removeAttribute('data-notebook');
      frame.removeAttribute('data-notebook-running');
    };
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('pagehide', clear);
      clear();
    };
  }, [name, origin, running]);
  const reveal = useSheetPosition(
    sheetBox,
    sheetOf,
    read && view === 'rendered' && at === undefined ? (held.data?.revision ?? sheetOf) : undefined,
    selected === 'new' ? 0 : selected,
    setSelected,
    running && shot.all?.direct === true,
  );
  useEffect(() => {
    if (!excerpt) sheetBox.current?.focus({ preventScroll: true });
  }, [sheetOf, read, excerpt]);
  const revealed = useRef<typeof halt>(undefined);
  useLayoutEffect(() => {
    if (!halt || halt === revealed.current) return;
    const index = sheet.findIndex((part) => part.kind === 'cell' && part.place === halt.place);
    if (index < 0) return;
    if (view !== 'rendered') {
      setView('rendered');
      return;
    }
    revealed.current = halt;
    setAnchor(undefined);
    setSelected(index);
    setMode('command');
    reveal(index);
  }, [halt, sheet, view, setView, reveal]);
  // A file preview above a linked heading can grow after the heading
  // appears. Keep the target in view until the reader takes control.
  useEffect(() => {
    const sheet = sheetBox.current;
    if (at === undefined || !read || sheet === null) return;
    return followSheet(sheet, () => {
      headingOnSheet(sheet, at)?.scrollIntoView({ block: 'start' });
    });
  }, [at, sheetOf, read]);
  const paths = useMemo(
    () => [
      ...new Set([...(workspace.data ?? []), ...(draft?.files ?? [])].map((file) => file.path)),
    ],
    [workspace.data, draft?.files],
  );
  // Where a link of the text leads, by the notebook's own rule: a place of the UI, a heading, another notebook, a file.
  const from = useMemo<LinkedFrom>(
    () => ({
      origin,
      name,
      text: text ?? '',
      files: paths,
      notebooks: [...(listed.data ?? []), ...Object.values(drafts).filter((d) => d !== null)],
    }),
    [origin, name, text, paths, listed.data, drafts],
  );
  const follow = useCallback(
    (showFile: (path: string) => void): Follow =>
      (address) => {
        const link = linkOf(address, from);
        if (link === undefined) {
          const url = linkedNotebookURL(address, directory);
          if (!url) return undefined;
          return {
            href: url,
            press: () => {
              setLinked(url);
            },
          };
        }
        if (link.kind === 'file') {
          return {
            href: `#${notebookPlace(origin, name)}`,
            press: () => {
              showFile(link.path);
            },
          };
        }
        if (link.kind === 'heading') {
          return {
            href: `#${link.place}`,
            press: () => {
              const sheet = sheetBox.current;
              if (sheet === null) return;
              headingOnSheet(sheet, link.heading)?.scrollIntoView({ block: 'start' });
            },
          };
        }
        if (excerpt) {
          return {
            href: standaloneURL(link.place),
            press: () => {
              window.open(standaloneURL(link.place), '_blank', 'noopener,noreferrer');
            },
          };
        }
        return {
          href: `#${link.place}`,
          press: () => {
            router.history.push(link.place);
          },
        };
      },
    [from, origin, name, router, directory, excerpt],
  );
  const toCommandMode = useCallback((): void => {
    setMode('command');
    requestAnimationFrame(() => {
      sheetBox.current?.focus({ preventScroll: true });
    });
  }, []);

  if (held.isPending && draft === null) {
    return <Quiet className="flex-1">Reading the notebook…</Quiet>;
  }
  if (held.isError && draft === null) {
    return <Quiet className="flex-1">{wordsOf(held.error)}</Quiet>;
  }
  if (text === undefined || notebook === undefined) {
    return <Quiet className="flex-1">No notebook named {name}.</Quiet>;
  }
  if (excerpt && !validEmbed(excerpt, commands)) {
    return (
      <Quiet>
        This selection no longer matches the notebook.{' '}
        <a href={'/ui#/notebooks/release/' + name} target="_blank" rel="noopener noreferrer">
          Open the full notebook
        </a>
      </Quiet>
    );
  }

  const run = shot.run;
  const attempts = run?.attempts ?? {};
  const visible = commands
    .slice(first, untilPlace)
    .filter((c) => !limited?.skip?.includes(c.place));
  const cellCount = visible.filter((cell) => !emptyCommand(cell.command)).length;
  const ranCount = limited
    ? visible.filter((cell) => attempts[String(cell.place)]).length
    : Object.keys(attempts).length;
  const openPlaces = Object.values(attempts)
    .filter((attempt) => isOpen(attempt))
    .map((attempt) => attempt.place);
  const savedHere = held.data !== null && held.data !== undefined;
  const removable =
    origin === 'namespace' &&
    held.data &&
    (!draft || (draft.base && draft.base === held.data.revision))
      ? held.data.revision
      : undefined;
  const freshAt = fresh.at === undefined ? sheet.length : Math.min(fresh.at, sheet.length);
  const visibleRows = sheet.flatMap((cell, index) =>
    index >= firstRow &&
    index <= lastRow &&
    (!limited?.commandsOnly || (cell.kind === 'cell' && !limited.skip?.includes(cell.place)))
      ? [index]
      : [],
  );
  const chosen: Selected =
    selected === 'new'
      ? 'new'
      : sheet.length === 0
        ? 'new'
        : (visibleRows.find((index) => index >= selected) ?? lastRow);
  // The new cell stands on the sheet once it was opened, while it is selected, and while it holds what was typed.
  const freshShown = fresh.opened || chosen === 'new' || fresh.text !== '';
  const currentIndex = chosen === 'new' ? freshAt : chosen;
  const [groupStart, groupEnd] =
    chosen === 'new' ? [freshAt, freshAt] : mergedRange(text, sheet, currentIndex);
  const firstSelected = embed ? currentIndex : Math.min(anchor ?? currentIndex, groupStart);
  const lastSelected = embed ? currentIndex : Math.max(anchor ?? currentIndex, groupEnd);
  const inSelection = (index: number) =>
    chosen !== 'new' && index >= firstSelected && index <= lastSelected;
  const chosenCell = chosen === 'new' ? undefined : sheet[chosen];
  pendingEditor.canCommit = () => {
    if (conflict) return false;
    if (input.current && !stillEditing(origin, name, input.current.draft)) {
      setTrouble('This draft changed in another tab.');
      return false;
    }
    return true;
  };
  pendingEditor.input = () => {
    input.current ??= { text, revision: held.data?.revision, draft };
  };

  /** Keeps the notebook's text as the draft; an edit that leaves it as the plane holds it is no edit. */
  const keep = (nextText: string, how: 'edit' | 'undo' | 'redo' = 'edit'): void => {
    const base = draft?.base ?? held.data?.revision ?? '';
    const stands = held.data ?? undefined;
    const same =
      !saving.current && stands !== undefined && nextText === stands.text && !draft?.files?.length;
    if (nextText === text) return;
    // An edit is undone by the text before it, and an undone edit is made again by the text it left.
    if (how === 'undo') undone.current.push(text);
    else history.current.push(text);
    if (how === 'edit') undone.current = [];
    changing.current = nextText;
    if (same) {
      setDraft(null);
      return;
    }
    setDraft({
      id: draft?.id ?? drawId(),
      origin,
      name,
      base,
      text: nextText,
      ...(draft?.files ? { files: draft.files } : {}),
      ...(draft?.imported ? { imported: true } : {}),
      ...(directory ? { directory } : {}),
      at: new Date().toISOString(),
    });
  };

  /**
   * Keeps an edit of the sheet, read again by the shared reader first:
   * an edit whose second reading does not hold the commands it was
   * meant to hold is refused, and nothing is changed.
   */
  const change = (next: string, meant: readonly string[], placeOf?: PlaceMap): boolean => {
    if (conflict) return false;
    const prospective = parseNotebook(next);
    if (prospective.error) {
      setTrouble(prospective.error);
      return false;
    }
    const read = prospective.commands.map((one) => one.command).sort();
    const wanted = [...meant].sort();
    const rulesChanged = commands.some((cell) => {
      const place = placeOf ? placeOf(cell.place) : cell.place;
      if (place === undefined) return false;
      const after = prospective.commands[place];
      return (
        !after ||
        after.command !== cell.command ||
        after.own !== cell.own ||
        after.waits !== cell.waits
      );
    });
    if (
      rulesChanged ||
      wanted.length !== read.length ||
      wanted.some((command, at) => command !== read[at])
    ) {
      setTrouble(
        'This edit would change another command or how it runs. Review the Markdown in Raw view.',
      );
      return false;
    }
    setTrouble(undefined);
    // What each cell showed goes with the cell: the act says where the cells stand after it.
    edit.current = placeOf === undefined ? undefined : { from: text, to: next, placeOf };
    keep(next);
    return true;
  };
  /** How many commands stand before a place of the sheet. */
  const commandsBefore = (index: number): number =>
    sheet.slice(0, index).filter((one) => one.kind === 'cell').length;
  const allCommands = commands.map((cell) => cell.command);

  /** Takes what was typed into the new cell into the notebook, where it is a text or a command. */
  const commitFresh = (typed: string): boolean => {
    const words = typed.trim();
    taken.current = undefined;
    if (words === '' || (fresh.kind === 'command' && words === 'cernanto')) {
      setFresh({ ...fresh, text: words });
      return true;
    }
    const anchor = freshAt < sheet.length ? sheet[freshAt] : sheet.at(-1);
    const where = freshAt < sheet.length ? 'above' : 'below';
    if (fresh.kind === 'text') {
      const next = withTextBeside(text, anchor, where, words);
      if (!change(next, allCommands)) return false;
      taken.current = { index: freshAt, place: undefined };
      setFresh(NO_NEW_CELL);
      setSelected(Math.min(freshAt, sheetCells(next).length - 1));
      return true;
    }
    if (!isNotebookCell(words)) {
      setFresh({ ...fresh, text: words });
      setTrouble(
        'Command cells accept one cernanto command. Choose Markdown to write a note instead.',
      );
      return false;
    }
    const next = withCommandBeside(text, anchor, where, words);
    const place = commandsBefore(freshAt);
    if (!change(next, [...allCommands, words], placesWithOneAdded(place))) return false;
    taken.current = { index: freshAt, place };
    setFresh(NO_NEW_CELL);
    setSelected(freshAt);
    return true;
  };

  /** Takes what was typed into a command cell: into the notebook, or for a cell that is the reader's own, for one run. */
  const commitCommand = (cell: NotebookCell, typed: string): boolean => {
    const words = typed.trim() || 'cernanto';
    if (!isNotebookCell(words)) {
      setTrouble('Enter a cernanto command or choose Markdown. Nothing was run.');
      return false;
    }
    if (cell.own !== undefined) {
      typedNow.current.set(cell, words);
      setTypedOwn(new Map(typedNow.current));
      return true;
    }
    if (words === cell.command) return true;
    const next = withCellCommand(text, cell, words);
    return change(next, allCommands.with(cell.place, words), placesWithOneChanged(cell.place));
  };

  /** Takes what was typed into a text cell; a text left empty is taken out. */
  const commitText = (cell: Extract<SheetCell, { kind: 'text' }>, words: string): boolean => {
    const next =
      words.trim() === '' ? withSheetCellRemoved(text, cell) : withTextCell(text, cell, words);
    return change(next, allCommands);
  };

  /** Runs a cell; a text has nothing to run. */
  const runCell = (target: Selected, retry = false): void => {
    if (conflict || pendingAttachments.current.size || (running && !shot.all?.direct)) return;
    if (
      parsed.error ||
      (target === chosen && mode === 'edit' && pendingEditor.current?.() === false)
    )
      return;
    if (target === 'new') {
      // Its command was taken into the notebook by the keys that run it: it runs once that text's run is open.
      const place = taken.current?.place;
      if (place !== undefined && changing.current)
        runWhenOpen.current = {
          execute: (open) => {
            open.start(place);
          },
          text: changing.current,
        };
      return;
    }
    const cell = sheet[target];
    if (cell === undefined || cell.kind !== 'cell') return;
    if (changing.current !== undefined) {
      runWhenOpen.current = {
        execute: (open) => {
          open.start(cell.place);
        },
        text: changing.current,
      };
      return;
    }
    if (!runner?.matches(text) || isOpen(attempts[String(cell.place)])) return;
    const own = typedNow.current.get(cell);
    if (own !== undefined) {
      typedNow.current.delete(cell);
      setTypedOwn(new Map(typedNow.current));
    }
    runner.start(cell.place, own, retry);
  };

  /** The places of the sheet in the order the arrows go through them, the new cell where it stands. */
  const order: Selected[] = freshShown
    ? [
        ...sheet.slice(0, freshAt).map((_one, index) => index),
        'new',
        ...sheet.slice(freshAt).map((_one, index) => freshAt + index),
      ]
    : visibleRows;
  const step = (by: 1 | -1, extend = false): void => {
    const edge = chosen === 'new' ? 'new' : by === 1 ? groupEnd : groupStart;
    const next = order[order.indexOf(edge) + by];
    if (next !== undefined) {
      setAnchor(extend && next !== 'new' && chosen !== 'new' ? (anchor ?? chosen) : undefined);
      setSelected(next);
      reveal(next === 'new' ? -1 : next);
    }
  };
  /** Opens the new cell at a place of the sheet, at its end where none is said, to be written in. */
  const openNew = (at: number | undefined): void => {
    setAnchor(undefined);
    setFresh({ at, kind: 'command', text: '', opened: true });
    setSelected('new');
    setMode('edit');
    reveal(-1, 'center');
  };
  /** Selects the cell after one that ran; after the last, a new cell, opened to be written in. */
  const advance = (from: Selected): void => {
    setAnchor(undefined);
    if (from === 'new') {
      const took = taken.current;
      if (took === undefined) {
        // Nothing of it was taken: the cell after it is next, where one stands.
        const after = order[order.indexOf('new') + 1];
        if (after !== undefined) {
          setSelected(after);
          reveal(after === 'new' ? -1 : after, 'center');
          toCommandMode();
        }
        return;
      }
      // The cell it became stands where the new cell stood, and the cell after that one is next.
      if (took.index < sheet.length) {
        setSelected(took.index + 1);
        reveal(took.index + 1, 'center');
        toCommandMode();
      } else openNew(undefined);
      return;
    }
    const next = order[order.indexOf(from) + 1];
    if (next === undefined) {
      if (embed) toCommandMode();
      else openNew(undefined);
      return;
    }
    setSelected(next);
    reveal(next === 'new' ? -1 : next, 'center');
    if (next === 'new') setMode('edit');
    else toCommandMode();
  };

  /** Opens a new cell beside the selected one, to be written in. */
  const insert = (where: 'above' | 'below'): void => {
    if (chosen === 'new') {
      // Beside the cell the new cell just became, where the keys of this press wrote it; else the new cell is the one.
      const took = taken.current;
      openNew(took === undefined ? fresh.at : where === 'above' ? took.index : took.index + 1);
      return;
    }
    openNew(where === 'above' ? chosen : chosen + 1);
  };
  const copy = (): Clip | undefined => {
    if (chosenCell === undefined) return undefined;
    const held_: Clip =
      chosenCell.kind === 'cell'
        ? {
            kind: 'command',
            command: chosenCell.command,
            shown: chosenCell.shown,
            rules: chosenCell,
          }
        : { kind: 'text', words: textCellWords(text, chosenCell) };
    setClip(held_);
    return held_;
  };
  const remove = (): void => {
    if (chosen === 'new') {
      setFresh(NO_NEW_CELL);
      setSelected(sheet.length === 0 ? 'new' : Math.max(0, Math.min(freshAt, sheet.length) - 1));
      toCommandMode();
      return;
    }
    if (chosenCell === undefined) return;
    const next = withSheetCellRemoved(text, chosenCell);
    const gone =
      chosenCell.kind === 'cell'
        ? change(
            next,
            allCommands.filter((_, index) => index !== chosenCell.place),
            placesWithOneRemoved(chosenCell.place),
          )
        : change(next, allCommands);
    if (!gone) return;
    const left = sheetCells(next).length;
    setSelected(left === 0 ? 'new' : Math.min(chosen, left - 1));
  };
  /** Lays a copied cell beside a cell, and selects it. */
  const lay = (what: Clip, cell: SheetCell | undefined, near: number): void => {
    const next =
      what.kind === 'command'
        ? withCommandBeside(text, cell, 'below', what.command, what.shown, what.rules)
        : withTextBeside(text, cell, 'below', what.words);
    // A command laid under a cell stands right after it among the commands.
    const place =
      cell === undefined
        ? 0
        : cell.kind === 'cell'
          ? cell.place + 1
          : commandsBefore(sheet.indexOf(cell) + 1);
    const laidDown =
      what.kind === 'command'
        ? change(next, [...allCommands, what.command], placesWithOneAdded(place))
        : change(next, allCommands);
    if (!laidDown) return;
    const after = sheetCells(next);
    const laid: SheetCell | undefined = after.find(
      (one, index) =>
        index >= near &&
        (what.kind === 'command'
          ? one.kind === 'cell' && one.command === what.command
          : one.kind === 'text' && one.text.includes(what.words.trim())),
    );
    setSelected(laid === undefined ? Math.min(near, after.length - 1) : after.indexOf(laid));
  };
  const paste = (): void => {
    if (clip === undefined) return;
    const at = chosen === 'new' ? sheet.length - 1 : chosen;
    lay(clip, sheet[at], at + 1);
  };
  const move = (to: 'up' | 'down'): void => {
    if (chosen === 'new') {
      setFresh({
        ...fresh,
        at: Math.max(0, Math.min(sheet.length, freshAt + (to === 'up' ? -1 : 1))),
      });
      return;
    }
    if (chosenCell === undefined) return;
    const moved = withSheetCellMoved(text, chosenCell, to);
    if ('refused' in moved) {
      setTrouble(moved.refused);
      return;
    }
    // Where each command stands after the move, told by where its line went: two cells alike are told apart.
    const order = commands
      .map((cell) => ({ place: cell.place, line: moved.lineAfter(cell.line) }))
      .sort((a, b) => a.line - b.line);
    const to_ = new Map(order.map((one, index) => [one.place, index]));
    const beside = chosen + (to === 'up' ? -1 : 1);
    if (moved.text === text) {
      // Two cells alike changed places and the text stands as it was: what they show changes places with them.
      const changed = [...to_].filter(([from, now]) => from !== now).map(([from]) => from);
      const [one, other] = changed;
      if (changed.length === 2 && one !== undefined && other !== undefined) {
        runner?.swap(one, other);
      }
      setSelected(Math.max(0, Math.min(beside, sheet.length - 1)));
      return;
    }
    if (!change(moved.text, allCommands, (place) => to_.get(place))) return;
    const after = sheetCells(moved.text);
    const line = moved.lineAfter(chosenCell.line);
    const at = after.findIndex((one) => one.line === line);
    setSelected(at === -1 ? placeOn(after, chosenCell, beside) : at);
  };
  const undo = (): void => {
    const before = history.current.pop();
    if (before === undefined) return;
    setTrouble(undefined);
    keep(before, 'undo');
  };
  const redo = (): void => {
    const again = undone.current.pop();
    if (again === undefined) return;
    setTrouble(undefined);
    keep(again, 'redo');
  };
  /** Changes the kind of the selected cell: of the new cell always, and of a cell of the notebook where its lines can be written the other way. */
  const kindOf: CellKind | undefined =
    chosen === 'new' ? fresh.kind : chosenCell?.kind === 'text' ? 'text' : 'command';
  const setKind =
    chosen === 'new'
      ? (kind: CellKind): void => {
          setFresh({ ...fresh, kind });
        }
      : chosenCell === undefined ||
          (chosenCell.kind === 'cell' &&
            (!chosenCell.alone ||
              chosenCell.waits ||
              chosenCell.own !== undefined ||
              chosenCell.shown !== undefined))
        ? undefined
        : (kind: CellKind): void => {
            if (chosenCell.kind === 'cell' && kind === 'text') {
              const withText = withTextBeside(text, chosenCell, 'below', chosenCell.command);
              change(
                withSheetCellRemoved(withText, chosenCell),
                allCommands.filter((_, index) => index !== chosenCell.place),
                placesWithOneRemoved(chosenCell.place),
              );
            } else if (chosenCell.kind === 'text' && kind === 'command') {
              const words = textCellWords(text, chosenCell).trim();
              const line = words.includes('\n') ? undefined : words.replace(/^\$\s+/, '');
              if (line === undefined || !isNotebookCell(line)) {
                setTrouble(
                  'Only a single Cernanto command can become a command cell. Keep other lines in a separate text cell.',
                );
                return;
              }
              const withCommand = withCommandBeside(text, chosenCell, 'below', line);
              change(
                withSheetCellRemoved(withCommand, chosenCell),
                [...allCommands, line],
                placesWithOneAdded(commandsBefore(sheet.indexOf(chosenCell))),
              );
            }
          };

  const save = (as: string): void => {
    if (conflict || !draft || busy || saving.current || pendingAttachments.current.size) return;
    const stillHere = standing();
    saving.current = true;
    setBusy(true);
    setTrouble(undefined);
    void (async () => {
      const other = as !== name || origin !== 'namespace';
      const unchanged = await publishDraft(draft, as);
      askNotebooks('namespace', as);
      if (!stillHere()) return;
      if (!unchanged) {
        setAsking(undefined);
        setTrouble('The submitted version was saved. Newer changes are still a draft.');
        return;
      }
      setAsking(undefined);
      // A copy under the original's name stands in its place, and so does its address: a step back leads past both.
      if (other) void navigate({ to: notebookPlace('namespace', as), replace: as === name });
    })()
      .catch((error: unknown) => {
        setTrouble(wordsOf(error));
      })
      .finally(() => {
        saving.current = false;
        setBusy(false);
      });
  };

  const beginAttachment = (): (() => void) => {
    const token = Symbol();
    pendingAttachments.current.add(token);
    runWhenOpen.current = undefined;
    runner?.endAll();
    setAttaching(true);
    return () => {
      pendingAttachments.current.delete(token);
      setAttaching(pendingAttachments.current.size > 0);
    };
  };
  const upload = (file: File): Promise<string> => uploadInputFile(name, file);
  const firstPlace = commandsBefore(firstSelected);
  const activePlace = commandsBefore(groupStart);
  const until = commandsBefore(lastSelected + (chosen === 'new' ? 0 : 1));
  const selectedPlaces = new Set(commands.slice(firstPlace, until).map((cell) => cell.place));
  const runRange = (range: 'all' | 'above' | 'below' | 'selected'): void => {
    if (
      conflict ||
      pendingAttachments.current.size ||
      parsed.error ||
      !runner ||
      !run ||
      running ||
      ALL_NAMESPACES
    )
      return;
    if (pendingEditor.current?.() === false) return;
    const start = range === 'below' ? activePlace : range === 'selected' ? firstPlace : first;
    const end =
      range === 'above' ? activePlace : range === 'selected' ? until : (limited?.until ?? Infinity);
    const inputs = new Map<number, string>();
    for (const [cell, command] of typedNow.current) {
      if (cell.place < start || cell.place >= end) continue;
      inputs.set(cell.place, command);
      typedNow.current.delete(cell);
    }
    if (inputs.size) setTypedOwn(new Map(typedNow.current));
    setTrouble(undefined);
    toCommandMode();
    // Jupyter sets the active cell once, when the batch starts. The last
    // visible cell can be Markdown or an empty input. Later progress must
    // leave the reader's selection alone, except to reveal a failure.
    const finalCell =
      changing.current !== undefined && !embed
        ? sheetCells(changing.current).length - 1
        : order.at(-1);
    const execute = (open: NotebookRunner) => {
      const previous = open.snapshot().all;
      open.runAll(start, {
        until: end,
        skip: limited?.skip,
        inputs,
        range: range !== 'all',
      });
      const { all, step } = open.snapshot();
      if (!all || all === previous || step?.do === 'halt') return;
      setAnchor(undefined);
      if (range === 'above') return;
      const target = range === 'selected' ? lastSelected : finalCell;
      if (target === undefined || target === -1) return;
      setSelected(target);
      if (range !== 'selected') reveal(target === 'new' ? -1 : target);
    };
    // Committing an edit and pressing Run All are a single action. Bind it
    // to that exact text so another tab's draft can never run in its place.
    if (changing.current !== undefined) runWhenOpen.current = { text: changing.current, execute };
    else if (runner.matches(text)) execute(runner);
  };
  const canBatch =
    !attaching &&
    !conflict &&
    !run?.recoveryBlocked &&
    !!run &&
    !ALL_NAMESPACES &&
    !running &&
    !parsed.error;
  const canRun = canBatch && openPlaces.length === 0 && (cellCount > 0 || mode === 'edit');
  const runSelected = (): void => {
    if (firstSelected !== lastSelected) runRange('selected');
    else {
      runCell(chosen);
      toCommandMode();
    }
  };

  const merge = (): void => {
    if (chosen === 'new' || running || attaching || conflict) return;
    const last = anchor === undefined ? lastSelected + 1 : lastSelected;
    if (last >= sheet.length) return;
    const next = mergeCells(text, sheet, firstSelected, last);
    if (next === undefined) {
      setTrouble(
        'Select adjacent Markdown cells or plain commands. Keep waits, private inputs and expected results separate.',
      );
      return;
    }
    if (change(next, allCommands)) {
      setAnchor(undefined);
      setSelected(firstSelected);
      reveal(firstSelected);
    }
  };
  const split = (event: KeyboardEvent): void => {
    if ((event.target as Element).closest('[data-notebook-map]')) return;
    if ((event.target as Element).closest('[contenteditable=true]')) return;
    if (
      !(event.ctrlKey || event.metaKey) ||
      !event.shiftKey ||
      (event.code !== 'Minus' && event.key !== '-' && event.key !== '_')
    )
      return;
    if (
      event.nativeEvent.isComposing ||
      event.repeat ||
      running ||
      attaching ||
      conflict ||
      !chosenCell
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const field = event.target;
    const editing = field instanceof HTMLTextAreaElement && mode === 'edit';
    const words = editing ? field.value : '';
    const caret = editing ? field.selectionStart : 0;
    if (pendingEditor.current?.() === false) return;
    const source = changing.current ?? text;
    const updated = parseNotebook(source);
    const cell = updated.sheet[currentIndex];
    if (!cell || updated.error || cell.kind !== chosenCell.kind) return;
    let next = splitCell(source, cell, words, caret);
    const intended = updated.commands.map((command) => command.command);
    let target = currentIndex + 1;
    if (cell.kind === 'cell') {
      if (next !== undefined) target = currentIndex;
      else {
        if (!editing || cell.own || cell.waits || cell.shown !== undefined) return;
        const left = words.slice(0, caret).trim() || 'cernanto';
        const right =
          words
            .slice(caret)
            .trim()
            .replace(/^\$\s+/, '') || 'cernanto';
        if (!isNotebookCell(left) || !isNotebookCell(right)) {
          setTrouble(
            'Split between two Cernanto commands, or at either end to insert an empty cell.',
          );
          return;
        }
        const replaced = withCellCommand(source, cell, left);
        const before = parseNotebook(replaced).commands[cell.place];
        if (!before) return;
        next = withCommandBeside(replaced, before, 'below', right);
        intended.splice(cell.place, 1, left, right);
      }
    }
    if (!next) {
      setTrouble('Place the cursor between two sections of Markdown to split this cell.');
      return;
    }
    const shifted =
      intended.length > commands.length && chosenCell.kind === 'cell'
        ? chosenCell.place
        : undefined;
    const placeOf = (place: number) => {
      if (
        chosenCell.kind === 'cell' &&
        chosenCell.place === place &&
        intended[place] !== chosenCell.command
      )
        return undefined;
      return shifted !== undefined && place > shifted ? place + 1 : place;
    };
    if (change(next, intended, placeOf)) {
      setAnchor(undefined);
      setSelected(target);
      toCommandMode();
      reveal(target);
    }
  };

  /** The keys of the sheet: the ones that run a cell from anywhere, and the ones that act on the selected cell while no text is typed. */
  const keys = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if ((event.target as Element).closest('[data-notebook-map]')) return;
    if (embed) {
      const execute = event.key === 'Enter' && (event.shiftKey || event.metaKey || event.ctrlKey);
      const navigate =
        !event.ctrlKey && !event.metaKey && ['ArrowUp', 'ArrowDown', 'j', 'k'].includes(event.key);
      if (event.altKey || (!execute && !navigate)) return;
    }
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 's') {
      // The save key: what is being typed is taken first, and the notebook is saved as it then stands.
      event.preventDefault();
      if (pendingAttachments.current.size || pendingEditor.current?.() === false) return;
      if (mode === 'edit') toCommandMode();
      setSaveAsked((count) => count + 1);
      return;
    }
    if (
      event.key === 'Enter' &&
      (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
    ) {
      event.preventDefault();
      if (conflict || pendingAttachments.current.size) return;
      if (event.repeat) return;
      const row = (event.target as Element).closest<HTMLElement>('[data-sheet-cell]');
      const focused = row ? Number(row.dataset.sheetCell) : undefined;
      const target = focused === undefined ? chosen : focused === -1 ? 'new' : focused;
      if (target !== chosen) select(target);
      if (target === chosen && firstSelected !== lastSelected) {
        runRange('selected');
        if (event.shiftKey) advance(lastSelected);
        else if (event.altKey) openNew(lastSelected + 1);
        return;
      }
      runCell(target);
      if (event.shiftKey) advance(target);
      else if (event.altKey && target === chosen) insert('below');
      else toCommandMode();
      return;
    }
    if ((event.target as Element).closest('[contenteditable=true]')) return;
    if (
      mode === 'command' &&
      event.shiftKey &&
      (event.ctrlKey || event.metaKey) &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    ) {
      event.preventDefault();
      move(event.key === 'ArrowUp' ? 'up' : 'down');
      return;
    }
    if (mode === 'edit' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    // A key typed into a field is the field's. A button or a link of a cell keeps the one key that presses it,
    // and the sheet's other keys act on the selected cell from there too.
    if (target.closest('input, textarea, select') !== null) return;
    if (event.key === 'Enter' && target.closest('button, a') !== null) return;
    // A key of the sheet is the sheet's alone: the letter that opens a cell is no letter of its text.
    if (event.shiftKey && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      redo();
      return;
    }
    if (event.shiftKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      merge();
      return;
    }
    if (event.shiftKey && event.key.length === 1) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (
      ![
        'ArrowUp',
        'ArrowDown',
        'Enter',
        'a',
        'b',
        'c',
        'd',
        'j',
        'k',
        'm',
        'v',
        'x',
        'y',
        'z',
      ].includes(key)
    ) {
      return;
    }
    event.preventDefault();
    switch (key) {
      case 'ArrowUp':
      case 'k':
        step(-1, event.shiftKey);
        return;
      case 'ArrowDown':
      case 'j':
        step(1, event.shiftKey);
        return;
      case 'Enter':
        setAnchor(undefined);
        setMode('edit');
        return;
      case 'a':
        insert('above');
        return;
      case 'b':
        insert('below');
        return;
      case 'd': {
        // Two presses, as the delete of a notebook's cell is.
        const now = Date.now();
        if (now - lastDelete.current < 800) {
          lastDelete.current = 0;
          remove();
        } else lastDelete.current = now;
        return;
      }
      case 'z':
        undo();
        return;
      case 'c':
        copy();
        return;
      case 'x':
        if (copy() !== undefined) remove();
        return;
      case 'v':
        paste();
        return;
      case 'm':
        setKind?.('text');
        return;
      case 'y':
        setKind?.('command');
        return;
    }
  };

  const select = (index: Selected, extend = false): void => {
    setAnchor(extend && index !== 'new' && chosen !== 'new' ? (anchor ?? chosen) : undefined);
    if (chosen === index) return;
    setSelected(index);
    // A press on another cell leaves the one that was typed in: its field took its text when it lost the keys.
    setMode('command');
  };
  const marksOf = (index: Selected): CellMarks | undefined => {
    if (embed || chosen !== index) return undefined;
    if (index === 'new') {
      return {
        duplicate: undefined,
        moveUp:
          freshAt > 0
            ? () => {
                move('up');
              }
            : undefined,
        moveDown:
          freshAt < sheet.length
            ? () => {
                move('down');
              }
            : undefined,
        insertAbove: undefined,
        insertBelow: undefined,
        remove,
      };
    }
    return {
      duplicate: () => {
        const held_ = copy();
        if (held_ !== undefined) lay(held_, sheet[index], index + 1);
      },
      moveUp:
        index > 0
          ? () => {
              move('up');
            }
          : undefined,
      moveDown:
        index < sheet.length - 1
          ? () => {
              move('down');
            }
          : undefined,
      insertAbove: () => {
        insert('above');
      },
      insertBelow: () => {
        insert('below');
      },
      remove,
    };
  };

  const edited = draft !== null;
  const wouldReplace =
    asking === 'save-as' &&
    (listed.data ?? []).some((one) => one.origin === 'namespace' && one.name === saveName);
  /** Saves an edited notebook: one of the namespace's own in its place, any other under a name its reader gives. */
  const saveEdited = (): void => {
    if (!edited || busy || saving.current || pendingAttachments.current.size) return;
    if (origin === 'namespace' && savedHere && draft.base) save(name);
    else {
      setSaveName(name);
      setAsking('save-as');
    }
  };
  saveNow.current = saveEdited;

  const freshCell =
    fresh.kind === 'text' ? (
      <TextCell
        pendingEditor={pendingEditor}
        key="new"
        index={-1}
        shown={fresh.text}
        words={fresh.text}
        agents={agents}
        selected={chosen === 'new'}
        editing={chosen === 'new' && mode === 'edit'}
        marks={marksOf('new')}
        acts={{
          select: () => {
            select('new');
          },
          edit: () => {
            setSelected('new');
            setMode('edit');
          },
          commit: commitFresh,
          leave: toCommandMode,
          follow,
        }}
      />
    ) : (
      <CommandCell
        key="new"
        index={-1}
        cell={undefined}
        command={fresh.text}
        pendingEditor={pendingEditor}
        reading={undefined}
        attempt={undefined}
        view={undefined}
        agents={agents}
        files={paths}
        helps={helps}
        selected={chosen === 'new'}
        editing={chosen === 'new' && mode === 'edit'}
        halt={undefined}
        marks={marksOf('new')}
        acts={{
          select: () => {
            select('new');
          },
          edit: () => {
            setSelected('new');
            setMode('edit');
          },
          commit: commitFresh,
          leave: toCommandMode,
          run: () => {
            runCell('new');
          },
          countAsMade: () => undefined,
          lookAgain: () => undefined,
          upload,
          beginAttachment,
          attaching,
          ready: workspace.isSuccess,
        }}
      />
    );

  const rows: ReactNode[] = [];
  let index = 0;
  for (const part of parts) {
    if (
      limited &&
      ((limited.commandsOnly && part.kind !== 'cell') ||
        (part.kind === 'cell' && limited.skip?.includes(part.place)) ||
        part.line < (sheet[firstRow]?.line ?? 0) ||
        part.line > (sheet[lastRow]?.endLine ?? Infinity))
    ) {
      if (part.kind === 'cell' || part.kind === 'text') index += 1;
      continue;
    }
    if (part.kind === 'text' || part.kind === 'cell') {
      const at = index;
      index += 1;
      if (freshShown && at === freshAt) rows.push(freshCell);
      if (part.kind === 'text') {
        rows.push(
          <TextCell
            pendingEditor={pendingEditor}
            key={`text ${String(at)}`}
            index={at}
            shown={part.text}
            words={textCellWords(text, part)}
            agents={agents}
            selected={inSelection(at)}
            active={chosen === at}
            editing={chosen === at && mode === 'edit'}
            marks={marksOf(at)}
            acts={{
              select: (extend) => {
                select(at, extend);
              },
              edit: () => {
                if (embed) return;
                setAnchor(undefined);
                setSelected(at);
                setMode('edit');
              },
              commit: (words) => {
                return commitText(part, words);
              },
              leave: toCommandMode,
              follow,
            }}
          />,
        );
        continue;
      }
      rows.push(
        <CommandCell
          key={`cell ${String(at)}`}
          index={at}
          cell={part}
          pendingEditor={pendingEditor}
          command={part.own === undefined ? part.command : (typedOwn.get(part) ?? part.command)}
          reading={shot.readings.get(part.place)}
          attempt={attempts[String(part.place)]}
          view={shot.views.get(part.place)}
          agents={agents}
          files={paths}
          helps={helps}
          selected={inSelection(at)}
          active={chosen === at}
          editing={chosen === at && mode === 'edit'}
          halt={halt?.place === part.place ? halt.why : undefined}
          queued={shot.queued.has(part.place)}
          compact={!!limited}
          marks={marksOf(at)}
          acts={{
            select: (extend) => {
              select(at, extend);
            },
            edit: () => {
              setAnchor(undefined);
              setSelected(at);
              setMode('edit');
            },
            commit: (typed) => commitCommand(part, typed),
            addCall:
              !embed && canBatch && !part.own && !part.waits
                ? (agent, fn) => {
                    if (pendingEditor.current?.() === false || changing.current !== undefined)
                      return;
                    setAnchor(undefined);
                    lay(
                      {
                        kind: 'command',
                        command: `cernanto call ${quotedWord(agent)} ${quotedWord(fn)}`,
                        rules: { waits: false },
                      },
                      part,
                      at + 1,
                    );
                    toCommandMode();
                    reveal(at + 1);
                  }
                : undefined,
            leave: toCommandMode,
            run: () => {
              select(at);
              runCell(at);
              toCommandMode();
            },
            retry: () => {
              runCell(at, true);
            },
            readyToContinue: () => runner?.ready(part.place),
            countAsMade: () => runner?.countAsMade(part.place),
            lookAgain: () => runner?.lookAgain(part.place),
            upload,
            beginAttachment,
            attaching,
            ready: workspace.isSuccess,
          }}
        />,
      );
      continue;
    }
    if (part.kind === 'code') {
      rows.push(
        <div key={`code ${String(part.line)}`} className="flex p-[5px]">
          <span className="w-[72px] shrink-0" />
          <pre className="mono min-w-0 flex-1 overflow-x-auto px-2 py-[5px] text-[13px] leading-[1.5] text-ink-muted">
            {part.text}
          </pre>
          <CopyButton text={part.text} label="Copy code" />
        </div>,
      );
      continue;
    }
    const waited = part.of === undefined ? undefined : shot.views.get(part.of)?.call;
    const waiting = part.of === undefined ? undefined : attempts[String(part.of)];
    rows.push(
      <div key={`due ${String(part.line)}`} className="flex p-[5px]">
        <span className="w-[72px] shrink-0" />
        <div className="min-w-0 flex-1 px-2 py-[5px] text-[13px] text-ink-secondary">
          <div>
            The waiting call's result appears here{part.note === '' ? '.' : `: ${part.note}.`}
            {waiting !== undefined && isOpen(waiting) && ' It is still waiting.'}
          </div>
          {waited?.answered === true && (
            <div className="mt-1.5">
              <RawAnswer value={waited.result} />
            </div>
          )}
          {part.shown !== undefined && (
            <pre className="mono mt-1.5 overflow-x-auto text-xs whitespace-pre-wrap text-ink-muted">
              <span className="font-sans text-[11px] font-semibold tracking-wider uppercase">
                Should show{'\n'}
              </span>
              {part.shown}
            </pre>
          )}
        </div>
      </div>,
    );
  }
  if (freshShown && freshAt >= index) rows.push(freshCell);

  return (
    <div className={inline ? 'flex min-w-0 flex-col' : 'flex h-full min-w-0 flex-1 flex-col'}>
      <header
        className={embed ? 'shrink-0 px-3 empty:hidden' : 'shrink-0 border-b px-4 pt-2.5 pb-2'}
      >
        {!embed && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            {listHidden && (
              <IconButton
                label="Show notebook list"
                onClick={() => {
                  hideList(false);
                }}
              >
                <PanelLeftOpen size={16} />
              </IconButton>
            )}
            <h1 className="mr-1 text-[15px] font-semibold text-ink">{name}</h1>
            {edited && (
              <Tag
                title={
                  savedHere ? 'Changes saved only in this browser' : 'Unsaved draft in this browser'
                }
              >
                Draft
              </Tag>
            )}
            <span className="figures">
              {String(ranCount)} of {String(cellCount)} {cellCount === 1 ? 'cell' : 'cells'} run
            </span>
          </div>
        )}
        {parsed.error && (
          <ErrorLine>{parsed.error} Fix the Markdown in Raw view to run cells.</ErrorLine>
        )}
        {conflict && mode === 'edit' && (
          <ErrorLine>
            The notebook changed while you were editing. Copy your edit before pressing Escape to
            reload.
          </ErrorLine>
        )}
        {draft && !draftKept && (
          <ErrorLine>This draft is only in memory. Save or export it before leaving.</ErrorLine>
        )}
        {workspace.error && <ErrorLine>{wordsOf(workspace.error)}</ErrorLine>}
        {trouble !== undefined && (
          <div className="mt-1.5">
            <ErrorLine>{trouble}</ErrorLine>
          </div>
        )}
        {shot.trouble !== undefined && shot.trouble !== parsed.error && (
          <div className="mt-1.5">
            <ErrorLine>{shot.trouble}</ErrorLine>
          </div>
        )}
        {shot.all && !shot.all.direct && !halt && (
          <div role="status" className="mt-1 flex items-center gap-2 text-xs text-ink-secondary">
            {shot.step?.do === 'done' ? (
              <>
                {' '}
                <span>{shot.all.range ? 'Selected cells finished.' : 'Run all finished.'}</span>
                <Button small look="quiet" onClick={() => runner?.endAll()}>
                  Close
                </Button>
              </>
            ) : (
              <span>
                Running cells… {shot.queued.size > 0 && `${String(shot.queued.size)} queued`}
              </span>
            )}
          </div>
        )}
      </header>

      <NotebookToolbar
        embed={
          embed && {
            ...embed,
            continueRun: edited || ranCount > 0 || !!keepContext,
            title: held.data?.title ?? name,
            progress:
              String(ranCount) +
              ' of ' +
              String(cellCount) +
              (cellCount === 1 ? ' cell run' : ' cells run'),
          }
        }
        busy={ALL_NAMESPACES ? undefined : openPlaces.length > 0}
        marks={{
          save:
            busy || attaching || conflict
              ? undefined
              : edited || mode === 'edit'
                ? () => {
                    if (pendingEditor.current?.() === false) return;
                    if (mode === 'edit') toCommandMode();
                    setSaveAsked((count) => count + 1);
                  }
                : undefined,
          add: () => {
            insert('below');
          },
          cut:
            chosenCell === undefined
              ? undefined
              : () => {
                  if (copy() !== undefined) remove();
                },
          copy: chosenCell === undefined ? undefined : () => void copy(),
          paste: clip === undefined ? undefined : paste,
          run:
            parsed.error ||
            attaching ||
            conflict ||
            ALL_NAMESPACES ||
            (running && !shot.all?.direct)
              ? undefined
              : () => {
                  if (pendingEditor.current?.() === false) return;
                  if (firstSelected !== lastSelected) runRange('selected');
                  else runCell(chosen);
                  advance(chosen === 'new' ? chosen : lastSelected);
                },
          stop: !openPlaces.length && !running ? undefined : () => runner?.interrupt(),
          clear: running
            ? undefined
            : () => {
                runner?.clear();
                toCommandMode();
              },
          clearSelected:
            running || ![...selectedPlaces].some((place) => attempts[String(place)])
              ? undefined
              : () => runner?.clear(selectedPlaces),
          runAll: canRun
            ? () => {
                runRange('all');
              }
            : undefined,
          runSelected: canBatch && until > firstPlace ? runSelected : undefined,
          runAbove:
            canBatch && activePlace > 0
              ? () => {
                  runRange('above');
                }
              : undefined,
          runBelow:
            canBatch && activePlace < commands.length
              ? () => {
                  runRange('below');
                }
              : undefined,
          kind: kindOf,
          setKind,
        }}
      >
        <ViewSwitch
          view={view}
          onChoose={(next) => {
            if (conflict) return;
            if (pendingAttachments.current.size) {
              setTrouble('Wait for the attachment to finish before switching views.');
              return;
            }
            setView(next);
          }}
          label="How the notebook is shown"
        />
        <Menu
          trigger={
            <IconButton label="More">
              <MoreHorizontal size={16} />
            </IconButton>
          }
        >
          <MenuItem
            icon={<Download size={14} />}
            onSelect={() => {
              saveFile(`${lastPart(name)}.md`, text, 'text/markdown');
            }}
          >
            Export
          </MenuItem>
          <MenuItem
            disabled={!edited || busy || attaching || conflict}
            onSelect={() => {
              setSaveName(name);
              setAsking('save-as');
            }}
          >
            Save as…
          </MenuItem>
          {/* The two acts on the notebook itself stand in the menu always, greyed where they have nothing to act on. */}
          <MenuItem
            icon={<Undo2 size={14} />}
            disabled={!edited || conflict}
            {...(edited ? {} : { hint: 'No unsaved changes' })}
            onSelect={() => {
              setDraft(null);
              setTrouble(undefined);
              history.current = [];
              undone.current = [];
            }}
          >
            {origin === 'namespace' && !savedHere ? 'Discard the draft' : 'Discard changes'}
          </MenuItem>
          <MenuItem
            danger
            icon={<Trash2 size={14} />}
            disabled={!removable || busy || attaching || conflict}
            {...(origin === 'release'
              ? { hint: "This notebook comes with Cernanto and can't be removed" }
              : !savedHere
                ? { hint: 'Not saved yet' }
                : removable
                  ? {}
                  : { hint: 'Review the saved version before removing this notebook' })}
            onSelect={() => {
              if (!removable) return;
              removal.current = { revision: removable, draft };
              setAsking('remove');
            }}
          >
            Remove
          </MenuItem>
        </Menu>
      </NotebookToolbar>
      {limited && <ReplySummary cells={visible} shot={shot} />}

      {!embed && (view === 'raw' || parsed.error) ? (
        <div className="min-h-0 flex-1">
          <Code
            key={`${origin}/${name}`}
            text={text}
            language="markdown"
            label={notebookPath(name)}
            wrap
            onChange={(next) => {
              if (next !== text) keep(next);
            }}
          />
        </div>
      ) : (
        // The sheet takes the keys while no text is typed: they act on the cell that is selected.
        <div
          ref={sheetBox}
          tabIndex={0}
          role="group"
          aria-label="The cells of the notebook"
          data-multiselect={(mode === 'command' && firstSelected !== lastSelected) || undefined}
          onKeyDownCapture={embed ? undefined : split}
          onKeyDown={keys}
          className={
            inline
              ? 'flow-root bg-sunken outline-none'
              : 'min-h-0 flex-1 overflow-y-auto bg-sunken outline-none'
          }
        >
          <div className="mx-auto mt-4 mb-3 w-[calc(100%-32px)] max-w-[1180px] rounded-[2px] border bg-surface px-2 py-4 shadow-sm">
            <DraftInputs value={shownDraft?.files}>
              <ImportedNotebook value={draft?.imported === true}>
                <NotebookMaps
                  planeAgents={planeAgents}
                  enabled={Array.from(shot.views.values()).some((cell) => cell.map !== undefined)}
                >
                  {rows}
                </NotebookMaps>
              </ImportedNotebook>
            </DraftInputs>
          </div>
          {!embed && (
            <button
              type="button"
              onClick={() => {
                openNew(undefined);
              }}
              className="nb-add-cell mx-auto mb-[100px] block h-[27px] w-[calc(100%-32px)] max-w-[1180px] rounded-[2px] border border-line-strong text-center text-[13px] text-ink-muted transition-opacity duration-150"
            >
              Click to add a cell.
            </button>
          )}
        </div>
      )}

      {linked && (
        <NotebookImport
          initialUrl={linked}
          onClose={() => {
            setLinked(undefined);
          }}
        />
      )}
      <Sheet
        open={asking === 'save-as'}
        onOpenChange={(open) => {
          if (!open) setAsking(undefined);
        }}
        title="Save a copy in this namespace"
        description={
          origin === 'release'
            ? 'This saves a copy in this namespace. If you keep the original name, the list will show your copy in its place. The notebook that came with Cernanto stays unchanged.'
            : undefined
        }
        width={460}
      >
        <div className="flex flex-col gap-3">
          <Field
            aria-label="The notebook's name"
            value={saveName}
            spellCheck={false}
            className="mono"
            onChange={(event) => {
              setSaveName(event.target.value);
            }}
          />
          {wouldReplace && (
            <ErrorLine>This name is already in use. Choose a different name.</ErrorLine>
          )}
          {notebookNameTrouble(saveName) !== undefined && (
            <p className="text-xs text-ink-secondary">{notebookNameTrouble(saveName)}</p>
          )}
          {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setAsking(undefined);
              }}
            >
              Cancel
            </Button>
            <Button
              look="main"
              disabled={
                busy || attaching || wouldReplace || notebookNameTrouble(saveName) !== undefined
              }
              onClick={() => {
                save(saveName);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={asking === 'remove'}
        onOpenChange={(open) => {
          if (!open) setAsking(undefined);
        }}
        title="Remove this notebook"
        width={460}
      >
        <div className="flex flex-col gap-3 text-[13px] text-ink-secondary">
          <p>
            Remove <span className="mono text-ink">{name}</span> from this namespace for everyone.
            Removing the notebook won't undo any commands you've run.
          </p>
          {trouble !== undefined && <ErrorLine>{trouble}</ErrorLine>}
          <div className="flex justify-end gap-2">
            <Button
              look="quiet"
              onClick={() => {
                setAsking(undefined);
              }}
            >
              Cancel
            </Button>
            <Button
              look="danger"
              disabled={busy}
              onClick={() => {
                const confirmed = removal.current;
                if (!confirmed || confirmed.revision !== removable) {
                  setTrouble('The saved notebook changed. Review it before removing it.');
                  return;
                }
                const stillHere = standing();
                setBusy(true);
                removeNotebook(name, confirmed.revision, confirmed.draft)
                  .then(() => {
                    askNotebooks('namespace', name);
                    if (!stillHere()) return;
                    setAsking(undefined);
                    // The screen opens by the name left last: on the original, where this one was its copy, or else on the first of the list.
                    void navigate({ to: '/notebooks' });
                  })
                  .catch((error: unknown) => {
                    askNotebooks('namespace', name);
                    setTrouble(wordsOf(error));
                  })
                  .finally(() => {
                    setBusy(false);
                  });
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
