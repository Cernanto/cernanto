// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { excludedFromUpload, parsePackageRef } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, Undo2 } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';

import { PlaceLink, usePlace } from '../../../app/place.js';
import { readPackageBytes } from '../../../api/queries.js';
import { useRegistry } from '../../../api/registry.js';
import { TypeSign } from '../../../components/agent-type.js';
import { Code } from '../../../components/code.js';
import { FoldHead } from '../../../components/fold-head.js';
import { MarkdownBox } from '../../../components/markdown-box.js';
import { partyKind } from '../../../components/party.js';
import { PlaneMark } from '../../../components/plane.js';
import { Button, cx, Field, Sheet, Tag } from '../../../components/ui.js';
import { useFileView } from '../../../components/view-switch.js';
import {
  entryOf,
  excludedFile,
  filesTrouble,
  isFileGrantPath,
  linesOfPicked,
  namesAPlaceTwice,
  pickedRefusal,
  placeOf,
  withEntryAs,
  withoutEntry,
} from '../../../model/files.js';
import type { FileStanding, WaitingFile } from '../../../model/files.js';
import type * as MarkdownReading from '../../../model/markdown.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { composing } from '../../../model/keys.js';
import { weightWord } from '../../../model/package.js';
import {
  AGENT_TYPES,
  entryLead,
  idRefusal,
  labelEntries,
  lineDiff,
  scanSource,
  sectionText,
  setLabel,
  setSectionText,
  setType,
  typeOf,
  withEntry,
} from '../../../model/source.js';
import type { IdRefusal, LabelName, Scope } from '../../../model/source.js';
import { startCompile, useCompiles, useKeptCompile } from '../../../state/compiles.js';
import type { CompileKind, CompileSwitches } from '../../../state/compiles.js';
import { draftFilesQuery } from '../../../state/draft-files.js';
import {
  alsoUnder,
  currentDraft,
  draftHeld,
  useDraftKept,
  useDrafts,
} from '../../../state/drafts.js';
import type { Draft, Moved } from '../../../state/drafts.js';
import { drawFileKey, dropBytes, keepBytes, keepLines } from '../../../state/files.js';
import { copyText } from '../../../state/save.js';
import { setIdTyped } from '../../../state/typing.js';
import { gatherUploads } from '../../../state/uploads.js';
import { AssistantMark } from './assistant-mark.js';
import { CompileArea } from './compile.js';
import { useCircleRefusal } from '../../map/graph.js';
import {
  carriesFiles,
  FileSheet,
  pickedOfDrop,
  standingWords,
  useFileStandings,
  useLostFiles,
} from './files.js';
import type { Chosen, Picked } from './files.js';
import { Chip, GrantField } from './grants.js';
import type { GrantKind } from './grants.js';
import { PartHead, Row } from './parts.js';
import { DeployLine, GitWords, InstalledWords, SourceStrip } from './strip.js';
import { DEPLOY_WAYS } from './ways.js';

/** The licenses offered first; any SPDX expression can be typed. */
const LICENSES = ['Apache-2.0', 'MIT', 'BSD-3-Clause', 'MPL-2.0', 'GPL-3.0-only', 'UNLICENSED'];

/** Why a draft cannot stand under the id typed for it, in words. */
const ID_TROUBLE: Record<IdRefusal, string> = {
  invalid:
    'Use a path like payments/recovery. Each part can contain lowercase letters, digits and single hyphens between words. The last part cannot be "tests".',
  agent: 'An agent on this platform already uses this ID.',
  draft: 'A draft in this browser already uses this ID.',
};

/** The six kinds to choose among, each with its sign, its name and the
 * guide's line of when it fits, so that the six are read side by side. */
function TypeMenu({
  type,
  onChoose,
}: {
  type: string;
  onChoose: (type: string) => void;
}): ReactNode {
  const chosen = AGENT_TYPES.some((entry) => entry.type === type) ? type : 'task';
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Type: ${chosen}`}
          className="flex h-8 items-center gap-2 rounded-md border border-line-strong bg-sunken pr-1.5 pl-2 text-[13px] text-ink focus:border-ink focus:outline-none data-[state=open]:border-ink"
        >
          <TypeSign type={chosen} size={14} className="text-ink-secondary" />
          <span>{chosen}</span>
          <ChevronDown size={13} className="text-ink-muted" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="sheet z-[60] w-[22rem] max-w-[calc(100vw-2rem)] p-1 text-[13px] text-ink"
        >
          <DropdownMenu.RadioGroup value={chosen} onValueChange={onChoose}>
            {AGENT_TYPES.map((entry) => (
              <DropdownMenu.RadioItem
                key={entry.type}
                value={entry.type}
                className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-hover"
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-chosen text-ink">
                  <TypeSign type={entry.type} size={16} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{entry.type}</span>
                  <span className="text-xs text-ink-muted">{entry.when}</span>
                </span>
                <DropdownMenu.ItemIndicator className="mt-1.5 shrink-0 text-ink-secondary">
                  <Check size={14} aria-label="Chosen" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A label's entries as chips, and after them the field that adds one. */
function Entries({
  entries,
  onChange,
  onAdd,
  kinds,
  planeAgents,
  self,
  only,
  takes,
  label,
  files,
  refuses,
  digest,
}: {
  entries: string[];
  /** Takes the entries that are left once one was removed. */
  onChange: (entries: string[]) => void;
  /** Adds one entry. It may be called a while after the entry was
   * chosen, once the registry said what it is. */
  onAdd: (entry: string) => void;
  kinds: GrantKind[];
  planeAgents: PlaneAgents;
  self: string;
  only?: (agentId: string, type: string) => boolean;
  takes?: string;
  /** The field's name, for a reader who does not see its row. */
  label: string;
  /** The label's files, where it takes files: how each line that names
   * one stands, what opens it, and what takes files chosen for the label. */
  files?:
    | {
        standingOf: (entry: string) => FileStanding | undefined;
        onOpen: (entry: string) => void;
        onPicked: (picked: Picked) => void;
        /** The label takes one document, and no other file. */
        document?: boolean;
        /** Why what was chosen last was not taken, in words. */
        said: string | undefined;
      }
    | undefined;
  /** Why an agent is not granted here beside the label's own rules: a circle among the sources. */
  refuses?: (agentId: string) => string | undefined;
  /** The package the agent runs, where it runs one: a thing's picture is asked with it. */
  digest?: string | undefined;
}): ReactNode {
  const [over, setOver] = useState(false);
  return (
    <>
      {/* The field that adds an entry stands in the entries' own row, after
          the last of them, so a label is as tall as it reads; where the row
          leaves it less room than its list needs, it goes under them, and it
          is never wider than the page. Files dropped on the row are the
          label's. */}
      <div
        className={cx(
          'flex flex-wrap items-center gap-1.5 rounded-md',
          over && 'outline-2 outline-offset-4 outline-accent outline-dashed',
        )}
        {...(files === undefined
          ? {}
          : {
              onDragOver: (event: DragEvent<HTMLDivElement>) => {
                if (!carriesFiles(event.dataTransfer)) return;
                event.preventDefault();
                setOver(true);
              },
              onDragLeave: () => {
                setOver(false);
              },
              onDrop: (event: DragEvent<HTMLDivElement>) => {
                if (!carriesFiles(event.dataTransfer)) return;
                event.preventDefault();
                setOver(false);
                void pickedOfDrop(event.dataTransfer).then((all) => {
                  for (const picked of all) files.onPicked(picked);
                });
              },
            })}
      >
        {entries.map((entry) => {
          const standing = files?.standingOf(entry);
          return (
            <Chip
              key={entry}
              entry={entry}
              digest={digest}
              // Following an entry leaves the page and loses nothing: a draft is kept.
              lead={entryLead(entry, (id) => planeAgents.byId.has(id))}
              // A file has no page to lead to: its chip opens it.
              onOpen={
                standing === undefined
                  ? undefined
                  : () => {
                      files?.onOpen(entry);
                    }
              }
              trouble={
                standing?.standing === 'missing'
                  ? 'No file selected. Open this entry to choose one.'
                  : standing?.standing === 'excluded'
                    ? excludedFile(standing)
                    : standing?.standing === 'outside'
                      ? 'This path is outside the workspace.'
                      : standing?.standing === 'unread'
                        ? "Couldn't read the files in the deployed package."
                        : undefined
              }
              onRemove={() => {
                onChange(entries.filter((held) => held !== entry));
              }}
            />
          );
        })}
        <div className="min-w-[min(20rem,100%)] flex-1">
          <GrantField
            kinds={kinds}
            entries={entries}
            planeAgents={planeAgents}
            self={self}
            label={label}
            {...(only === undefined ? {} : { only })}
            {...(takes === undefined ? {} : { takes })}
            {...(refuses === undefined ? {} : { refuses })}
            {...(files === undefined
              ? {}
              : { onFiles: files.onPicked, takesDocument: files.document === true })}
            onAdd={onAdd}
          />
        </div>
      </div>
      {files?.said !== undefined && (
        <p role="alert" className="mt-1 text-xs text-bad">
          {files.said}
        </p>
      )}
    </>
  );
}

/** No file waits: one value, so that what reads it is not asked to read again. */
const NO_FILES: WaitingFile[] = [];

/**
 * What the editor says of the agents a source grants that this plane
 * does not run. A deploy installs a published one from the registry by
 * itself, so the line says which of them the registry holds, and names
 * the ones a deploy would refuse: a draft of this browser that was
 * never deployed, and an id nobody published.
 */
function Absent({ ids, drafts }: { ids: string[]; drafts: ReadonlySet<string> }): ReactNode {
  const registry = useRegistry(ids.length > 0);
  if (ids.length === 0) return null;
  const published = new Map(
    (registry.data?.packages ?? []).map((entry) => [entry.name, entry.latest]),
  );
  return (
    <ul className="mt-1.5 flex flex-col gap-0.5 text-xs text-ink-muted">
      {ids.map((id) => {
        const latest = published.get(id);
        return (
          <li key={id}>
            <span className="mono text-ink-secondary">{id}</span>{' '}
            {drafts.has(id) ? (
              <span className="text-bad">is a draft in this browser. Deploy it first.</span>
            ) : latest !== undefined ? (
              <>
                is missing from the platform. Deploying will install it from the registry ({latest}
                ).
              </>
            ) : registry.data !== undefined ? (
              <span className="text-bad">
                is missing from both the platform and the registry. The deployment will fail.
              </span>
            ) : (
              <>
                is missing from the platform. Deployment will install it if the registry has a
                matching package.
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The draft held against the deployed source, line by line: what a
 * person with git reads before a commit, under git's own word for it. */
function DraftDiff({
  open,
  onOpenChange,
  before,
  after,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  before: string;
  after: string;
}): ReactNode {
  const lines = useMemo(() => (open ? lineDiff(before, after) : []), [open, before, after]);
  const changed = lines.some((line) => line.kind !== 'same');
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Compare draft and deployed source"
      description={
        changed
          ? 'Review what deploying this draft would change.'
          : 'The draft matches the deployed source.'
      }
      width={860}
    >
      <pre className="mono overflow-x-auto rounded-md bg-sunken py-2 text-[12.5px] leading-[1.55]">
        {lines.map((line, index) => (
          <div
            key={index}
            className={cx(
              'flex px-3 whitespace-pre-wrap',
              line.kind === 'new' && 'bg-good/15 text-ink',
              line.kind === 'gone' && 'bg-bad/15 text-ink-secondary line-through decoration-bad/50',
              line.kind === 'same' && 'text-ink-muted',
            )}
          >
            <span className="w-4 shrink-0 select-none">
              {line.kind === 'new' ? '+' : line.kind === 'gone' ? '-' : ' '}
            </span>
            <span className="min-w-0 flex-1">{line.text === '' ? ' ' : line.text}</span>
          </div>
        ))}
      </pre>
    </Sheet>
  );
}

/** The page's reading of Markdown, once it is here: it comes with the
 * editor's own parser, and is loaded with the first source a page
 * opens. */
let reading: typeof MarkdownReading | undefined;

/** What the page knows of a source's saying. */
interface Said {
  /** Whether the source says what its agent does, by the page's
   * reading of Markdown: undefined until that reading is here. */
  says: boolean | undefined;
  /** The reading did not come: a part of the page failed to load. */
  unread: boolean;
  /** Asks for the reading once more. */
  readAgain: () => void;
}

function useSaysWhatItDoes(text: string): Said {
  const [read, setRead] = useState(reading);
  const [unread, setUnread] = useState(false);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (read !== undefined) return undefined;
    let shown = true;
    void import('../../../model/markdown.js').then(
      (loaded) => {
        reading = loaded;
        if (shown) setRead(loaded);
      },
      () => {
        if (shown) setUnread(true);
      },
    );
    return () => {
      shown = false;
    };
  }, [read, asked]);
  const says = useMemo(() => read?.saysWhatItDoes(text), [read, text]);
  return {
    says,
    unread: unread && read === undefined,
    readAgain: () => {
      setUnread(false);
      setAsked((times) => times + 1);
    },
  };
}

/**
 * The one part of a source a page holds, where it holds one. On the
 * Map a source is written in parts, each beside what the picture draws
 * of it, and what a source grants is changed on the picture itself:
 * `text` is what the agent is and does, its id while it can still be
 * given, its kind and its own text; `tests` is what the source says of
 * its tests, in its text; a `file` is one line that names a file, with
 * how it stands and the sheet that shows and changes it. The source is
 * still one, under the same line of a draft.
 */
export type SourcePart = 'text' | 'tests' | { file: { scope: Scope; entry: string } };

/**
 * The page of a source, which is read and written in one place: a
 * source in the parts the scan splits it into, in the order its file
 * holds them, or the whole file as one text. Rendered, the agent's
 * labels stand as fields over the agent's own text, the tests' labels
 * over the tests' text, and the notice last; a field's change rewrites
 * its label's own lines and a text's change its own lines, and no other
 * byte. Raw, the file is one text to write, where a line that is
 * neither a label nor a section's text is seen too. Both are the one
 * `.cern.md`, read again at every change.
 *
 * NOTHING OPENS AN EDIT. The page shows the source an agent runs, and
 * what a reader changes on it is a draft from its first change on: the
 * line under the page comes with the draft, to discard it, to read its
 * diff and to deploy it, and leaves with it. A reader who changes
 * nothing holds no draft and sees no such line.
 */
export function SourceEditor({
  draft,
  held,
  deployed,
  installed,
  planeAgents,
  onChange,
  onRename,
  onDiscard,
  onPutBack,
  onRebase,
  onBegin,
  unchecked = false,
  simple = false,
  part,
}: {
  /** What the page shows: the draft the browser holds, or the source the
   * agent runs, as the draft a first change would make of it. */
  draft: Draft;
  /** Whether the browser holds a draft: something was changed, or the agent is new. */
  held: boolean;
  /** The source the plane runs, and its package; none for an agent never deployed. */
  deployed: { text: string; digest: string } | undefined;
  /** The registry's package the agent was installed from, where it was. */
  installed?: { version?: string | undefined; publisher?: string | undefined } | undefined;
  planeAgents: PlaneAgents;
  /** Takes the source as it was changed, and with it the files that
   * wait for the deploy where the change is of them; without, they
   * stay as they are. */
  onChange: (text: string, files?: WaitingFile[]) => void;
  /** Gives the draft of a new agent another id, and answers how that
   * came out; absent for a draft opened on a deployed agent, since an
   * id is a path. */
  onRename?: (to: string) => Promise<Moved>;
  onDiscard: () => void;
  /** Puts back the changes that were discarded here, while they are
   * offered: absent where nothing is. */
  onPutBack?: () => void;
  /** Takes the source the plane runs now for the draft's ground, once the reader saw it moved. */
  onRebase: () => void;
  /** Hears a deploy begin before it is sent. */
  onBegin?: () => void;
  /** The plane's listing could not be read, so whether an agent stands
   * under the draft's id is not known: the draft is written on, and a
   * plan and a deploy wait for a listing that was read. */
  unchecked?: boolean;
  /** The page without the strip over it, in its fields alone: the form
   * it has in a column. The strip's switch to the whole file as one
   * text, its copy and its save stay on the agent's own page. */
  simple?: boolean;
  /** The one part of the source the page holds, where it holds one. */
  part?: SourcePart;
}): ReactNode {
  const whole = part === undefined;
  // What the agent is and does stands on the whole page and on its own part.
  const ownText = whole || part === 'text';
  const fileOnly = typeof part === 'object' ? part.file : undefined;
  // A NEW CONNECTION ASKS FOR ITS SENTENCE: where the page was opened to
  // be written on, a grant just added on the picture, the caret stands
  // after the agent's text. The mark that asks is said once.
  const { mark, dropMark } = usePlace();
  const [writing, setWriting] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (mark !== 'write') return;
    setWriting((held) => (held ?? 0) + 1);
    dropMark();
  }, [mark, dropMark]);
  const compiles = useCompiles();
  const run = compiles.get(draft.id);
  const [diffing, setDiffing] = useState(false);
  const [line, setLine] = useState<number | undefined>(undefined);
  const [view, setView] = useFileView('source.view');
  // A line of the file is one of the whole file's: it is shown where the
  // file stands as one text, with its own numbers.
  const showLine = (at: number | undefined): void => {
    setLine(at);
    if (at !== undefined) setView('raw');
  };
  const [id, setId] = useState(draft.id);
  // The id a move to which was refused where it read as sound and free,
  // and why: the browser did not keep the draft under it, or another
  // window took it for a draft at that moment.
  const [unmoved, setUnmoved] = useState<{ id: string; why: 'unkept' | 'taken' } | undefined>(
    undefined,
  );
  const text = draft.text;
  const isNew = deployed === undefined;
  const changed = isNew || text !== deployed.text;
  // A draft stands on the package it was opened on. Where the agent runs
  // another, the deployed source moved under the draft, and a deploy
  // waits for the reader to have seen it. A draft of a new agent was
  // opened on none: an agent deployed under its id since is not its own.
  const behind = !isNew && draft.base !== deployed.digest;
  const collides = !isNew && draft.base === undefined;
  // A compile of this agent is under way while this window follows one,
  // and while the browser keeps one at all: one that another window
  // started, or that this window stopped reading, still runs, and a
  // second one beside it waits for its end.
  const kept = useKeptCompile(draft.id);
  const followed = run !== undefined && run.endedAt === undefined;
  const compiling = followed || kept;
  // An id is held by every draft the browser keeps, one that was
  // discarded and can still be put back among them.
  const { drafts, every, save } = useDrafts();
  const stored = useDraftKept(draft.id);
  // The id this draft had, where it was given the one it has on a page
  // the browser offers no lock: it stands under both until the reader
  // discards the one under the old id.
  const had = alsoUnder(draft.id);
  const twin = had !== undefined && draftHeld(drafts, had) ? had : undefined;
  // A new agent's draft whose id an agent already stands under, by any
  // reading of the plane this window holds: it is not deployed as new.
  const taken = isNew && planeAgents.occupied(draft.id);
  const refusal = idRefusal(id, {
    agent: (held) => (held === draft.id ? collides || taken : planeAgents.occupied(held)),
    draft: (held) => held !== draft.id && draftHeld(every, held),
  });
  const idTrouble = refusal === undefined ? undefined : ID_TROUBLE[refusal];

  // THE FILES THE SOURCE NAMES. Each line that names one stands with the
  // files chosen for it in this browser, which wait for the deploy, or
  // with the ones the package the agent runs carries; a line with
  // neither holds the deploy, said in words under the page.
  const waiting = draft.files ?? NO_FILES;
  const lost = useLostFiles(waiting);
  const atHand = useMemo(
    () => (lost.size === 0 ? waiting : waiting.filter((file) => !lost.has(file.key))),
    [waiting, lost],
  );
  const standings = useFileStandings(text, draft.id, atHand, isNew ? undefined : deployed.digest);
  // TWO LINES OF THE ONE SOURCE MAY NAME ONE PLACE, its own and its
  // tests', and a deploy carries one file there; one may name the place
  // of the source itself, or a file under the folder of another.
  // Whether what they name agrees is told by the bytes, so it is asked
  // of the one reading of a draft's files, the Map's own, and only
  // where the lines may claim one place between them.
  const twice = namesAPlaceTwice(standings, draft.id);
  const judged = useQuery({
    ...draftFilesQuery({ id: draft.id, text, files: atHand }, isNew ? undefined : deployed.digest),
    enabled: twice,
  });
  const placesWait = !twice
    ? undefined
    : judged.data !== undefined
      ? judged.data.wait
      : judged.isError
        ? "Can't deploy yet. Some files listed in the source couldn't be read."
        : 'Reading the files needed for deployment…';
  const filesWait =
    lost.size > 0
      ? `This browser no longer has ${lost.size === 1 ? 'a file' : `${String(lost.size)} files`} you selected for this draft. Select ${lost.size === 1 ? 'it' : 'them'} again before deploying.`
      : (filesTrouble(standings) ?? placesWait);
  const [opened, setOpened] = useState<{ scope: Scope; entry: string } | undefined>(undefined);
  // The one line a page of a file holds, as it stands.
  const fileLine =
    fileOnly === undefined
      ? undefined
      : standings.find(
          (one) => one.named.scope === fileOnly.scope && one.named.entry === fileOnly.entry,
        );
  const openLine =
    opened === undefined
      ? undefined
      : standings.find(
          (one) => one.named.scope === opened.scope && one.named.entry === opened.entry,
        );
  // Why what was chosen last for a label was not taken, at that label.
  const [said, setSaid] = useState<{ at: string; words: string } | undefined>(undefined);

  /** The waiting files of the lines some entries were: they wait no more once the entries go. */
  const waitedFor = (scope: Scope, entries: readonly string[]): WaitingFile[] =>
    waiting.filter(
      (file) =>
        file.scope === scope &&
        entries.some(
          (entry) =>
            /^(file|openapi):/.test(entry) && entry.slice(entry.indexOf(':') + 1) === file.written,
        ),
    );
  const write = (scope: Scope, name: LabelName, entries: string[]): void => {
    const gone = waitedFor(
      scope,
      labelEntries(text, scope, name).filter((entry) => !entries.includes(entry)),
    );
    onChange(
      setLabel(text, scope, name, entries),
      gone.length === 0 ? undefined : waiting.filter((file) => !gone.includes(file)),
    );
    if (gone.length > 0) void dropBytes(gone.map((file) => file.key));
  };

  /**
   * Takes files chosen on the computer for lines of a label: their
   * bytes are kept by the browser, the lines are written into the
   * source, and what waited for the same lines before waits no more.
   */
  const takeLines = async (
    scope: Scope,
    label: 'Uses' | 'Implements',
    lines: { written: string; files: Chosen[] }[],
  ): Promise<void> => {
    const fresh = await keepLines(scope, lines);
    // The source and its files as the browser holds them now: the bytes
    // took a moment to keep, and what was written meanwhile stays.
    const now = currentDraft(draft.id);
    let next = now?.text ?? text;
    const stood = now?.files ?? waiting;
    const replaced = new Set(lines.map((line) => line.written));
    for (const line of lines) {
      const entry = entryOf(label, line.written);
      // An agent implements one document: another takes the place of the one named.
      const document =
        label === 'Implements'
          ? labelEntries(next, scope, label).find((held) => held.startsWith('openapi:'))
          : undefined;
      if (document !== undefined && document !== entry) {
        replaced.add(document.slice('openapi:'.length));
        next = withEntryAs(next, scope, label, document, entry);
      } else {
        next = withEntry(next, scope, label, entry);
      }
    }
    const gone = stood.filter((file) => file.scope === scope && replaced.has(file.written));
    onChange(next, [...stood.filter((file) => !gone.includes(file)), ...fresh]);
    void dropBytes(gone.map((file) => file.key));
  };
  /** Files chosen for a label: each a line of its own, in the agent's own
   * folder under its name; a folder chosen whole is one line. */
  const addPicked = (scope: Scope, label: 'Uses' | 'Implements', picked: Picked): void => {
    const at = `${scope}:${label}`;
    const made = linesOfPicked(draft.id, label, picked, weightWord);
    if ('refused' in made) {
      setSaid({ at, words: made.refused });
      return;
    }
    setSaid(undefined);
    void takeLines(scope, label, made.lines);
  };
  /** Other files for a line that stands: the line as it is written, its files as they were chosen. */
  const replaceLine = (line: FileStanding, picked: Picked): void => {
    const { scope, label, written } = line.named;
    const whole = picked.folder !== undefined;
    const files = whole
      ? picked.files
      : picked.files.slice(0, 1).map((one) => ({ rel: '', file: one.file }));
    const refused =
      files.length === 0 ? 'This folder is empty.' : pickedRefusal([], files, weightWord);
    if (refused !== undefined) {
      setSaid({ at: `${scope}:${label}`, words: refused });
      return;
    }
    setSaid(undefined);
    void takeLines(scope, label, [{ written, files }]);
  };
  const removeLine = (line: FileStanding): void => {
    const { scope, label, entry } = line.named;
    const gone = waitedFor(scope, [entry]);
    onChange(
      withoutEntry(text, scope, label, entry),
      gone.length === 0 ? undefined : waiting.filter((file) => !gone.includes(file)),
    );
    if (gone.length > 0) void dropBytes(gone.map((file) => file.key));
    setOpened(undefined);
  };
  /** Gives a line another path, and answers in words why it cannot have it. */
  const moveLine = (line: FileStanding, to: string): string | undefined => {
    const { scope, label, entry, written } = line.named;
    if (to === written) return undefined;
    if (!isFileGrantPath(to)) return 'Enter a valid file path for this source.';
    const place = placeOf(draft.id, to);
    if (place === undefined) return 'This path is outside the workspace.';
    if (excludedFromUpload(place))
      return 'Choose a path without node_modules or dot-prefixed names.';
    const next = entryOf(label, to);
    if (labelEntries(text, scope, label).includes(next))
      return 'This source already uses that path.';
    const mine = waiting.filter((file) => file.scope === scope && file.written === written);
    const lastOf = (path: string): string => path.replace(/\/+$/, '').split('/').at(-1) ?? '';
    // Under another name the package's file is taken to wait under the
    // new one, which takes knowing what the package carries.
    if (
      (line.standing === 'reading' || line.standing === 'unread') &&
      lastOf(to) !== lastOf(written)
    ) {
      return 'Keep this name until the deployed package finishes loading.';
    }
    if (mine.length > 0 || line.standing !== 'carried' || lastOf(to) === lastOf(written)) {
      // A file that waits goes with its line, and one the package carries
      // is found again wherever a line names it by the same name.
      onChange(
        withEntryAs(text, scope, label, entry, next),
        mine.length === 0
          ? undefined
          : waiting.map((file) => (mine.includes(file) ? { ...file, written: to } : file)),
      );
    } else if (deployed !== undefined) {
      // Under another name the package's file is not found again: its
      // bytes are taken to wait under the new one.
      const from = deployed.digest;
      void (async () => {
        const fresh: WaitingFile[] = [];
        for (const file of line.files) {
          if (!('carried' in file.from)) continue;
          const bytes = await readPackageBytes(from, file.from.carried);
          const key = drawFileKey();
          await keepBytes(key, bytes);
          fresh.push({
            key,
            scope,
            written: to,
            rel: file.rel,
            name: file.name,
            size: file.size,
            type: bytes.type,
          });
        }
        const now = currentDraft(draft.id);
        onChange(withEntryAs(now?.text ?? text, scope, label, entry, next), [
          ...(now?.files ?? waiting),
          ...fresh,
        ]);
      })();
    }
    setOpened({ scope, entry: next });
    return undefined;
  };
  /** What a label's row is handed for its files. */
  const filesOf = (
    scope: Scope,
    label: 'Uses' | 'Implements',
  ): NonNullable<Parameters<typeof Entries>[0]['files']> => ({
    standingOf: (entry) =>
      standings.find((one) => one.named.scope === scope && one.named.entry === entry),
    onOpen: (entry) => {
      setOpened({ scope, entry });
    },
    onPicked: (picked) => {
      addPicked(scope, label, picked);
    },
    document: label === 'Implements',
    said: said?.at === `${scope}:${label}` ? said.words : undefined,
  });
  // An entry may be confirmed a while after it was chosen, the registry
  // asked first for what it is. So it is added to the source as the
  // browser holds it at that moment: what was written meanwhile stays.
  // Where the browser holds no draft, the entry is the first change of
  // the source the agent runs; a new agent's draft that was discarded
  // meanwhile is not brought back.
  const addEntry = (scope: Scope, name: LabelName, entry: string): void => {
    const now = currentDraft(draft.id);
    const stood = now?.text ?? deployed?.text;
    if (stood === undefined) return;
    const next = withEntry(stood, scope, name, entry);
    if (next === stood) return;
    const updatedAt = new Date().toISOString();
    if (now !== undefined) save({ ...now, text: next, updatedAt });
    else if (deployed !== undefined) {
      save({
        id: draft.id,
        text: next,
        base: deployed.digest,
        baseText: deployed.text,
        updatedAt,
      });
    }
  };
  const begin = (kind: CompileKind, switches: CompileSwitches = {}): void => {
    onBegin?.();
    const base = isNew ? undefined : deployed.digest;
    startCompile({
      agentId: draft.id,
      text,
      base,
      kind,
      switches,
      // The source goes up with every file it names.
      uploads: () => gatherUploads({ agentId: draft.id, text, waiting: atHand, base }),
    });
  };
  // The agents a label grants that this plane does not run, by their
  // ids: an entry may carry the version wanted after an `@`.
  const draftIds = useMemo(
    () => new Set(Object.keys(drafts).filter((held) => held !== draft.id)),
    [drafts, draft.id],
  );
  // The id typed becomes the draft's when its field is left, or at Enter.
  // The move is answered a moment later; until then, and after a move
  // that was refused, the field shows an id that is not the draft's, and
  // a plan and a deploy wait.
  // One move is asked at a time: Enter and then leaving the field ask it once.
  const moving = useRef(false);
  const keepId = (): void => {
    if (onRename === undefined || id === draft.id || idTrouble !== undefined) return;
    if (moving.current) return;
    moving.current = true;
    const asked = id;
    void onRename(asked)
      .then((moved) => {
        if (moved === 'unkept' || moved === 'taken') setUnmoved({ id: asked, why: moved });
      })
      .finally(() => {
        moving.current = false;
      });
  };
  // A plan and a deploy send the draft under the id the browser keeps it
  // under. While the Id field shows another, one being typed, one that
  // is refused or one the browser did not keep the draft under, a press
  // would send it under an id the reader does not see: they wait until
  // the field shows the draft's own.
  const idApart = onRename !== undefined && id !== draft.id;
  // A deploy of several drafts reads the same: it sends none whose
  // field shows another id.
  useEffect(() => {
    setIdTyped(draft.id, idApart ? id : undefined);
    return () => {
      setIdTyped(draft.id, undefined);
    };
  }, [draft.id, id, idApart]);
  // A source that says nothing of what its agent does has nothing to
  // compile: a new draft begins as its title alone, and a plan and a
  // deploy wait until it says something. The question is asked of the
  // page's reading of Markdown, which comes with the editor: until it
  // is here a plan and a deploy wait, and nothing is said of the source.
  const { says, unread, readAgain } = useSaysWhatItDoes(text);
  const silent = says === false;
  const blocked =
    compiling ||
    unchecked ||
    idApart ||
    (isNew && idTrouble !== undefined) ||
    behind ||
    filesWait !== undefined ||
    says !== true;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The strip says where the source comes from and, where the
          namespace has a repository, how the agent that runs stands
          against it, never whether the text was changed here: a first
          change moves nothing in it, and the line under the page says a
          draft is held. What is copied and saved from it is the text as
          it stands here. */}
      {!simple && (
        <SourceStrip
          agentId={draft.id}
          view={view}
          onView={setView}
          text={text}
          actions={!isNew && installed === undefined && <DeployLine agentId={draft.id} />}
        >
          {installed !== undefined && <InstalledWords installed={installed} />}
          {!isNew && <GitWords agentId={draft.id} after={installed !== undefined} />}
        </SourceStrip>
      )}
      <SourceFields
        agentId={draft.id}
        text={text}
        digest={deployed?.digest}
        isNew={isNew}
        planeAgents={planeAgents}
        onChange={onChange}
        raw={view === 'raw' && !simple}
        simple={simple}
        part={part}
        writing={writing}
        line={line}
        showLine={showLine}
        draftIds={draftIds}
        filesOf={filesOf}
        write={write}
        addEntry={addEntry}
      >
        {/* An id is a field while it can still be given: for the draft of a
                new agent. An agent that exists is named in the screen's head
                and in the file's name over this page, and its id is a path. */}
        {onRename !== undefined && ownText && (
          <Row
            name="Id"
            // The line under the field says what keeps the id typed from
            // the draft, and nothing while nothing does.
            hint={
              idTrouble !== undefined ? (
                <span className="text-bad">{idTrouble}</span>
              ) : unmoved?.id === id ? (
                <span className="text-bad">
                  {unmoved.why === 'unkept'
                    ? "Browser storage is full. The draft couldn't be saved under this ID."
                    : 'Another window just saved a draft with this ID.'}{' '}
                  Your draft is still saved under <span className="mono">{draft.id}</span>.{' '}
                  <button
                    type="button"
                    className="underline underline-offset-2"
                    onClick={() => {
                      setId(draft.id);
                      setUnmoved(undefined);
                    }}
                  >
                    Keep the original ID
                  </button>
                </span>
              ) : undefined
            }
          >
            <Field
              value={id}
              aria-label="Id"
              className="mono"
              onChange={(event) => {
                setId(event.target.value);
                setUnmoved(undefined);
              }}
              onBlur={keepId}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !composing(event)) keepId();
              }}
            />
          </Row>
        )}
        {fileOnly !== undefined && (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] leading-snug text-ink-secondary">
              {fileLine === undefined
                ? 'This entry has no file in the source.'
                : standingWords(fileLine)}
            </p>
            {fileLine !== undefined && (
              <div>
                <Button
                  small
                  onClick={() => {
                    setOpened(fileOnly);
                  }}
                >
                  {fileLine.standing === 'missing' ? 'Choose a file' : 'Open the file'}
                </Button>
              </div>
            )}
          </div>
        )}
      </SourceFields>
      {behind && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-sunken px-5 py-2 text-[13px] text-ink">
          <span className="min-w-0 flex-1">
            {collides
              ? 'Someone deployed an agent with this ID after you started the draft. Deploying would overwrite its source. Choose another ID or compare the two versions first.'
              : 'This agent was redeployed after you opened the draft. Deploying now would overwrite those changes.'}
          </span>
          <Button
            small
            onClick={() => {
              setDiffing(true);
            }}
          >
            Compare versions
          </Button>
          <Button small look="quiet" onClick={onRebase}>
            Allow overwrite on deploy
          </Button>
        </div>
      )}
      {twin !== undefined && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-sunken px-5 py-2 text-[13px] text-ink"
        >
          <span className="min-w-0 flex-1">
            A copy of this draft still exists under its old ID <span className="mono">{twin}</span>.
            This page is not served securely, so the browser can't tell which window owns that copy.
            Open the old draft and discard it there if you no longer need it.
          </span>
          <PlaceLink agent={twin} className="shrink-0 underline underline-offset-2">
            Open {twin}
          </PlaceLink>
        </div>
      )}
      {held && !stored && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-sunken px-5 py-2 text-[13px] text-ink"
        >
          <span className="min-w-0 flex-1">
            Browser storage is full or unavailable. Copy your draft before closing this window or
            you'll lose it.
          </span>
          <Button
            small
            onClick={() => {
              void copyText(text);
            }}
          >
            Copy the source
          </Button>
        </div>
      )}
      {/* What a deploy of a change does to an installed package is said
          where the change is made, by the line that deploys it. */}
      {held && !isNew && installed !== undefined && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center gap-3 border-t bg-sunken px-5 py-2 text-[13px] text-ink"
        >
          <span className="min-w-0 flex-1">
            Deploying this draft replaces the registry installation with your own source. Future
            registry updates won't overwrite it.
          </span>
        </div>
      )}
      {/* Where the changes were discarded: the line that puts them back
          stands in the place of the draft's own, for as long as it is offered. */}
      {!held && onPutBack !== undefined && (
        <div
          role="status"
          className={cx(
            'flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-t bg-surface py-2',
            simple ? 'px-4' : 'px-5',
          )}
        >
          <span className="min-w-0 flex-1 text-xs leading-snug text-ink-muted">
            Draft discarded. You can restore it until you edit the source or leave this page.
          </span>
          <Button small onClick={onPutBack}>
            <Undo2 size={12} />
            Restore draft
          </Button>
        </div>
      )}
      {held && <AssistantMark agentId={draft.id} text={text} simple={simple} />}
      {/* The line of a draft: it comes with the first change and leaves with the last. */}
      {held && (
        <div
          className={cx(
            'flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-t bg-surface py-2',
            simple ? 'px-4' : 'px-5',
          )}
        >
          <Tag>Draft</Tag>
          {/* The words say why Deploy waits. In a column they are read
              whole, over the buttons, where the page's width cuts them. */}
          <span
            className={cx(
              'min-w-0 flex-1 text-xs text-ink-muted',
              simple ? 'leading-snug' : 'truncate',
            )}
          >
            {kept && !followed
              ? 'This agent is compiling. Wait for it to finish before deploying here.'
              : unchecked
                ? "Can't deploy until the agent list loads."
                : idApart
                  ? `The draft is still saved under ${draft.id}. Resolve the ID change before deploying.`
                  : taken
                    ? 'An agent already uses this ID. Choose another ID before deploying.'
                    : filesWait !== undefined
                      ? filesWait
                      : unread
                        ? "The source didn't load. Try again before deploying."
                        : silent
                          ? 'Describe what the agent does before deploying.'
                          : isNew
                            ? 'Draft saved in this browser. Before deployment, it reaches the platform only if you send it to the coding assistant.'
                            : collides
                              ? 'This draft was created for a new agent.'
                              : changed
                                ? 'Your edits are in the draft. The deployed version is still running.'
                                : waiting.length > 0
                                  ? 'The source is unchanged. Deploying will upload the files you selected.'
                                  : 'The draft matches the deployed source.'}
          </span>
          <div className={simple ? 'flex basis-full items-center justify-end gap-2' : 'contents'}>
            {unread && (
              <Button look="quiet" small onClick={readAgain}>
                Try again
              </Button>
            )}
            <Button look="quiet" small onClick={onDiscard}>
              {isNew || collides ? 'Discard the draft' : 'Discard changes'}
            </Button>
            {!isNew && (
              <Button
                small
                disabled={!changed}
                onClick={() => {
                  setDiffing(true);
                }}
              >
                Diff
              </Button>
            )}
            <div className="flex items-stretch">
              <button
                type="button"
                disabled={blocked}
                onClick={() => {
                  begin('deploy');
                }}
                className="flex h-7 items-center gap-1.5 rounded-l-md bg-accent px-3 text-xs font-semibold text-on-accent hover:brightness-105 disabled:opacity-50"
              >
                Deploy
                <PlaneMark />
              </button>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    disabled={blocked}
                    aria-label="More ways to deploy"
                    className="flex h-7 w-6 items-center justify-center rounded-r-md border-l border-on-accent/25 bg-accent text-on-accent hover:brightness-105 disabled:opacity-50"
                  >
                    <ChevronDown size={13} />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    side="top"
                    sideOffset={6}
                    className="sheet z-[60] w-80 p-1 text-[13px] text-ink"
                  >
                    {DEPLOY_WAYS.map((way) => (
                      <DropdownMenu.Item
                        key={way.word}
                        onSelect={() => {
                          begin(way.kind, way.switches);
                        }}
                        className="flex cursor-pointer flex-col rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-hover"
                      >
                        <span>{way.word}</span>
                        <span className="text-xs text-ink-muted">{way.hint}</span>
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>
        </div>
      )}
      {run !== undefined && <CompileArea run={run} onLine={showLine} />}
      {!isNew && (
        <DraftDiff open={diffing} onOpenChange={setDiffing} before={deployed.text} after={text} />
      )}
      <FileSheet
        line={openLine}
        digest={isNew ? undefined : deployed.digest}
        onClose={() => {
          setOpened(undefined);
        }}
        {...(openLine === undefined
          ? {}
          : {
              onReplace: (picked: Picked) => {
                replaceLine(openLine, picked);
              },
              onRemove: () => {
                removeLine(openLine);
              },
              onMove: (written: string) => moveLine(openLine, written),
            })}
      />
    </div>
  );
}

/** Empty sections start closed. When a command or Raw edit adds or removes a
 * section, follow its content. Keep a field open while the writer clears it
 * to type a replacement. */
function useOptionalPart(present: boolean, editing: boolean): [boolean, () => void] {
  const [previous, setPrevious] = useState(present);
  const [open, setOpen] = useState(present);
  if (previous !== present) {
    setPrevious(present);
    if (present || !editing) setOpen(present);
  }
  return [
    open,
    () => {
      setOpen(!open);
    },
  ];
}

const NO_DRAFTS = new Set<string>();

/** The editable Markdown and its fields are shared by the Source tab and
 * notebook cells. Each parent owns its text, files and run controls. */
export function SourceFields({
  agentId,
  text,
  planeAgents,
  onChange,
  raw,
  showLine,
  line,
  part,
  children,
  digest,
  writing,
  isNew = false,
  simple = true,
  compact = false,
  filesOf,
  draftIds = NO_DRAFTS,
  write = (scope, name, entries) => {
    onChange(setLabel(text, scope, name, entries));
  },
  addEntry,
}: {
  agentId: string;
  text: string;
  planeAgents: PlaneAgents;
  onChange: (text: string) => void;
  raw: boolean;
  showLine: (at: number | undefined) => void;
  line?: number | undefined;
  part?: SourcePart | undefined;
  children?: ReactNode;
  digest?: string | undefined;
  writing?: number | undefined;
  isNew?: boolean;
  simple?: boolean;
  /** In compact views omit empty declarations and setup hints. */
  compact?: boolean;
  draftIds?: ReadonlySet<string>;
  filesOf?: (scope: Scope, label: 'Uses' | 'Implements') => Parameters<typeof Entries>[0]['files'];
  write?: (scope: Scope, name: LabelName, entries: string[]) => void;
  addEntry: (scope: Scope, name: LabelName, entry: string) => void;
}): ReactNode {
  const licensesId = useId();
  const whole = part === undefined;
  const testsOnly = part === 'tests';
  const ownText = whole || part === 'text';
  // An entry that would close a circle among the sources is refused
  // where it is made, since the compile refuses such sources.
  const circle = useCircleRefusal(agentId);
  const labels = useMemo(() => scanSource(text), [text]);
  const agentText = useMemo(() => sectionText(text, 'source'), [text]);
  const testsText = useMemo(() => sectionText(text, 'tests'), [text]);
  const type = typeOf(labels);
  const headUses = labels.head.uses.filter((entry) => !/^(npm|mcp|openapi|file):/.test(entry));
  const absent = (entries: string[]): string[] =>
    entries
      .filter((entry) => partyKind(entry) === 'agent')
      .map((entry) => parsePackageRef(entry)?.name ?? entry)
      .filter((dependency) => dependency !== agentId && !planeAgents.byId.has(dependency));
  const testsHeld =
    (labels.tests?.uses.length ?? 0) + (labels.tests?.mocks.length ?? 0) > 0 ||
    testsText.trim() !== '';
  const copyright = [...labels.head.copyright, ...(labels.tests?.copyright ?? [])].join(', ');
  const license = [...labels.head.license, ...(labels.tests?.license ?? [])].join(', ');
  const [editing, setEditing] = useState(false);
  const [testsOpen, toggleTests] = useOptionalPart(testsHeld, editing);
  const [noticeOpen, toggleNotice] = useOptionalPart(copyright !== '' || license !== '', editing);

  const problems = labels.issues.length > 0 && (
    <ul className="flex flex-col gap-1 rounded-md border border-bad/50 p-2.5">
      {labels.issues.map((issue, index) => (
        <li key={index}>
          <button
            type="button"
            className="text-left text-[13px] text-bad hover:underline"
            onClick={() => {
              showLine(issue.line);
            }}
          >
            {issue.line !== undefined && (
              <span className="figures mr-2 text-xs">line {issue.line}</span>
            )}
            {issue.message}
          </button>
        </li>
      ))}
    </ul>
  );

  return raw ? (
    <div className="flex min-h-0 flex-1 flex-col">
      {problems !== false && <div className="shrink-0 border-b px-5 py-2.5">{problems}</div>}
      <div className="min-h-0 flex-1">
        <Code
          text={text}
          language="markdown"
          wrap
          labels
          line={line}
          label={`Source for ${agentId}`}
          onChange={onChange}
        />
      </div>
    </div>
  ) : (
    <div
      className="measured min-h-0 flex-1 overflow-y-auto"
      onFocus={() => {
        setEditing(true);
      }}
      onBlur={() => {
        setEditing(false);
      }}
    >
      <div
        className={cx('flex w-full flex-col gap-3', simple ? 'px-4 pt-4 pb-4' : 'px-6 pt-5 pb-5')}
      >
        {children}
        {ownText && (
          <Row name="Type">
            <TypeMenu
              type={type}
              onChoose={(chosen) => {
                onChange(setType(text, chosen));
              }}
            />
          </Row>
        )}
        {whole && (!compact || labels.head.uses.length > 0) && (
          <Row name="Uses">
            <Entries
              entries={labels.head.uses}
              kinds={['agent', 'registry', 'mcp', 'openapi', 'npm', 'file']}
              planeAgents={planeAgents}
              self={agentId}
              label="Add a dependency"
              refuses={circle}
              files={filesOf?.('source', 'Uses')}
              digest={digest}
              onChange={(entries) => {
                write('source', 'Uses', entries);
              }}
              onAdd={(entry) => {
                addEntry('source', 'Uses', entry);
              }}
            />
            {!compact && <Absent ids={absent(labels.head.uses)} drafts={draftIds} />}
          </Row>
        )}
        {whole && (!compact || labels.head.implements.length > 0) && (
          <Row name="Implements">
            <Entries
              entries={labels.head.implements}
              kinds={['agent', 'registry', 'openapi']}
              planeAgents={planeAgents}
              self={agentId}
              only={(_id, kind) => kind === 'interface'}
              takes="an interface"
              label="Add an interface or an OpenAPI document"
              refuses={circle}
              files={filesOf?.('source', 'Implements')}
              digest={digest}
              onChange={(entries) => {
                write('source', 'Implements', entries);
              }}
              onAdd={(entry) => {
                addEntry('source', 'Implements', entry);
              }}
            />
            {!compact && <Absent ids={absent(labels.head.implements)} drafts={draftIds} />}
          </Row>
        )}
        {ownText && (
          <>
            {problems}
            <div className="mt-1">
              <MarkdownBox
                text={agentText}
                label={`What ${agentId} does`}
                write={writing}
                // A text that is being written from nothing is given room to be.
                rows={isNew ? 8 : 4}
                onChange={(written) => {
                  onChange(setSectionText(text, 'source', written));
                }}
              />
            </div>
          </>
        )}
        {whole &&
          (!compact || testsHeld || testsOpen) &&
          (type === 'worker' ? (
            <PartHead word="Tests">Workers that run continuously have no packaged tests.</PartHead>
          ) : (
            <FoldHead word="Tests" open={testsOpen} onToggle={toggleTests} />
          ))}
        {whole && type !== 'worker' && testsOpen && (!compact || !!labels.tests?.uses.length) && (
          <Row name="Uses">
            <Entries
              entries={labels.tests?.uses ?? []}
              kinds={['agent', 'registry', 'mcp', 'openapi', 'npm', 'file']}
              planeAgents={planeAgents}
              self={agentId}
              label="Add a tool used only by tests"
              refuses={circle}
              files={filesOf?.('tests', 'Uses')}
              digest={digest}
              onChange={(entries) => {
                write('tests', 'Uses', entries);
              }}
              onAdd={(entry) => {
                addEntry('tests', 'Uses', entry);
              }}
            />
            {!compact && <Absent ids={absent(labels.tests?.uses ?? [])} drafts={draftIds} />}
          </Row>
        )}
        {whole && type !== 'worker' && testsOpen && (!compact || !!labels.tests?.mocks.length) && (
          <Row name="Mocks">
            <Entries
              entries={labels.tests?.mocks ?? []}
              kinds={['agent']}
              planeAgents={planeAgents}
              self={agentId}
              only={(agentId) => headUses.includes(agentId)}
              takes="an agent this source uses"
              label="Choose an agent to mock in tests"
              digest={digest}
              onChange={(entries) => {
                write('tests', 'Mocks', entries);
              }}
              onAdd={(entry) => {
                addEntry('tests', 'Mocks', entry);
              }}
            />
          </Row>
        )}
        {type !== 'worker' && ((whole && testsOpen) || testsOnly) && (
          <MarkdownBox
            text={testsText}
            label={`Test instructions for ${agentId}`}
            // Where the tests' text is the page's one part, it is given room to be written in.
            rows={testsOnly ? 6 : 3}
            onChange={(written) => {
              onChange(setSectionText(text, 'tests', written));
            }}
          />
        )}
        {whole && (!compact || noticeOpen || copyright || license) && (
          <FoldHead word="License" open={noticeOpen} onToggle={toggleNotice} />
        )}
        {noticeOpen && whole && (
          <>
            <Row name="Copyright">
              <Field
                value={copyright}
                aria-label="Copyright"
                onChange={(event) => {
                  write(
                    'source',
                    'Copyright',
                    event.target.value === '' ? [] : [event.target.value],
                  );
                }}
              />
            </Row>
            <Row name="License">
              <Field
                value={license}
                aria-label="License"
                list={licensesId}
                onChange={(event) => {
                  write('source', 'License', event.target.value === '' ? [] : [event.target.value]);
                }}
              />
              <datalist id={licensesId}>
                {LICENSES.map((offered) => (
                  <option key={offered} value={offered} />
                ))}
              </datalist>
            </Row>
          </>
        )}
      </div>
    </div>
  );
}
