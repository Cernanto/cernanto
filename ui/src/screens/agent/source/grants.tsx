// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import {
  directoryName,
  foundDocuments,
  parsePackageRef,
  searchAgents,
} from '@cernanto/package-format/browser';
import type { DirectoryDocument, SearchedAgent } from '@cernanto/package-format/browser';

import { PlaceLink } from '../../../app/place.js';
import { useMcpSearch } from '../../../api/mcp-registry.js';
import { useOpenApiDirectory } from '../../../api/openapi-directory.js';
import { readRegistryPackage, useRegistry } from '../../../api/registry.js';
import { TypeWord } from '../../../components/agent-type.js';
import { KindMark, partyKind, PartyPicture } from '../../../components/party.js';
import { ThingPicture } from '../../../components/thing-picture.js';
import { asksPicture } from '../../../model/icon.js';
import type { PartyKind } from '../../../components/party.js';
import { cx } from '../../../components/ui.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { composing } from '../../../model/keys.js';
import { grantRefusal, listed, newestOf, typedGrantRefusal } from '../../../model/registry.js';
import type { EntryLead } from '../../../model/source.js';
import { useRested } from '../../../state/rested.js';
import { ChooseFiles } from './files.js';
import type { Picked } from './files.js';

/** The kinds of entry a grant field offers. An agent is granted by its
 * id wherever it stands: `agent` lists the ones on the plane, and
 * `registry` the ones published, which a deploy installs. */
export type GrantKind = 'agent' | 'registry' | 'npm' | 'mcp' | 'openapi' | 'file';

const KIND_WORDS: Record<GrantKind, string> = {
  agent: 'Agents',
  registry: 'Registry',
  npm: 'npm',
  mcp: 'MCP',
  openapi: 'OpenAPI',
  file: 'File',
};

/** How many of the registry's packages the dropdown lays at once. */
const REGISTRY_SHOWN = 40;

/** How long the typing rests before npm and the directory of documents are searched, in milliseconds. */
const REST = 200;

/** No document found: one list, so a field that finds none is not drawn again for it. */
const NONE_FOUND: DirectoryDocument[] = [];

/** How many servers or documents a search lays in the dropdown at once. */
const FOUND_SHOWN = 40;

/** The platform's agents a source grants by name, each with what it gives. */
const BUILT_IN: [string, string][] = [
  ['cernanto/llm', 'A language model, for a judgment in words'],
  ['cernanto/decision', 'A typed decision: a class, a number, a yes or no'],
  ['cernanto/search', 'A search of the web'],
  ['cernanto/auth', 'An account logged in to by a person'],
  ['cernanto/webhook', 'A delivery from a provider'],
  ['cernanto/config', 'A setting an operator writes'],
];

/** The kind an entry's spelling says. */
export function entryKind(entry: string): PartyKind {
  return partyKind(entry);
}

/** An entry's short name: an npm package without its range's prefix, a
 * server's host, a document's host or, for one of the directory's, the
 * provider it is filed under. */
function shortName(entry: string): string {
  if (entry.startsWith('npm:')) return entry.slice(4);
  if (entry.startsWith('mcp:') || entry.startsWith('openapi:')) {
    const rest = entry.slice(entry.indexOf(':') + 1);
    const filed = entry.startsWith('openapi:') ? directoryName(rest) : undefined;
    if (filed !== undefined) return filed;
    try {
      return /^https?:\/\//.test(rest) ? new URL(rest).host : rest;
    } catch {
      return rest;
    }
  }
  if (entry.startsWith('file:')) return entry.slice(5);
  return entry;
}

/**
 * One entry of a label: the picture of its kind and a short name, with
 * the button that removes it where it can be removed. Where the entry
 * leads somewhere, its picture and name are the link: an agent the
 * plane runs to its own page, on its source, since a reader who follows
 * what a source uses is reading sources; an npm package to its page at
 * npm, in a tab of its own.
 */
export function Chip({
  entry,
  onRemove,
  lead,
  onOpen,
  trouble,
  fresh = false,
  digest,
}: {
  entry: string;
  onRemove?: () => void;
  lead?: EntryLead | undefined;
  /** Opens what the entry names where it has no page to lead to: a file. */
  onOpen?: (() => void) | undefined;
  /** What is wrong with the entry, in words: it is marked, and says so under the pointer. */
  trouble?: string | undefined;
  /** The entry is one a draft added to the source its agent runs: it is framed in the accent. */
  fresh?: boolean;
  /** The package the agent runs, where it runs one: the picture of a
   * thing it names is asked with it. */
  digest?: string | undefined;
}): ReactNode {
  const kind = entryKind(entry);
  const shown = (
    <>
      {kind === 'agent' ? (
        <PartyPicture id={entry} size={20} />
      ) : (
        <>
          <KindMark kind={kind} size={20} />
          {/* The thing's own picture beside the mark of its kind, where the
              plane found one: the same picture the Map shows of it. */}
          {asksPicture(kind) && <ThingPicture entry={entry} digest={digest} size={22} alone />}
        </>
      )}
      <span className={cx('min-w-0 truncate', kind !== 'agent' && 'mono text-xs')}>
        {shortName(entry)}
      </span>
    </>
  );
  // A link is told by the pointer over it, and by nothing drawn under its name.
  const linked = 'flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full';
  return (
    <span
      className={cx(
        'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border bg-surface text-[13px] text-ink',
        trouble !== undefined ? 'border-bad' : fresh ? 'border-accent' : 'border-line-strong',
        // A circle sits against the chip's round end; a mark that is no circle keeps off it.
        kind === 'agent' ? 'pl-0.5' : 'pl-1.5',
        onRemove === undefined ? 'pr-2.5' : 'pr-1',
      )}
      // An entry that is marked still says which entry it is.
      title={
        trouble !== undefined
          ? `${entry}: ${trouble}`
          : fresh
            ? `${entry}: added by this draft`
            : entry
      }
    >
      {onOpen !== undefined ? (
        <button type="button" onClick={onOpen} className={linked}>
          {shown}
        </button>
      ) : lead === undefined ? (
        shown
      ) : 'agent' in lead ? (
        <PlaceLink agent={lead.agent} open={{ tab: 'source' }} className={linked}>
          {shown}
        </PlaceLink>
      ) : (
        <a href={lead.href} target="_blank" rel="noreferrer noopener" className={linked}>
          {shown}
        </a>
      )}
      {onRemove !== undefined && (
        <button
          type="button"
          aria-label={`Remove ${entry}`}
          onClick={onRemove}
          className="flex size-5 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-hover hover:text-ink"
        >
          <X size={12} />
        </button>
      )}
    </span>
  );
}

interface NpmPackage {
  name: string;
  version: string;
  description?: string;
}

/** A search of npm's registry, made by the browser itself: what
 * stands in the field under this kind goes to npm, as any search of
 * npm does, and nothing of the plane goes with it. */
function useNpmSearch(
  text: string,
  enabled: boolean,
): { packages: NpmPackage[]; searching: boolean } {
  // The search runs once the typing has rested.
  const settled = useRested(text, REST);
  const query = useQuery({
    queryKey: ['npm-search', settled],
    queryFn: async ({ signal }): Promise<NpmPackage[]> => {
      const response = await fetch(
        `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(settled)}&size=10`,
        { signal },
      );
      if (!response.ok) return [];
      const body = (await response.json()) as {
        objects?: { package?: { name?: string; version?: string; description?: string } }[];
      };
      const found: NpmPackage[] = [];
      for (const object of body.objects ?? []) {
        const pack = object.package;
        if (pack?.name === undefined || pack.version === undefined) continue;
        found.push({
          name: pack.name,
          version: pack.version,
          ...(pack.description === undefined ? {} : { description: pack.description }),
        });
      }
      // An exact name first; the registry orders the rest.
      return found.sort((a, b) => Number(b.name === settled) - Number(a.name === settled));
    },
    enabled: enabled && settled.trim().length >= 2,
    staleTime: 60_000,
    retry: false,
  });
  return { packages: query.data ?? [], searching: query.isFetching };
}

interface Option {
  key: string;
  entry: string;
  render: () => ReactNode;
  heading?: string;
  /** A package of the registry the plane does not run: its kind is read from the registry before it is granted. */
  published?: boolean;
  /** Why the label does not take this one, in words; it is listed, and says so when chosen. */
  refused?: string;
  /** The place in the entry where its writer still gives a value: chosen,
   * the entry is put in the field with the keyboard there, and is not added. */
  wants?: number;
}

/**
 * The grant field: one field whose dropdown changes with the kind. It
 * lists the agents that can be granted, searches the registry, npm, the
 * MCP Registry and a directory of OpenAPI documents from the browser,
 * and takes a server's or a document's address as typed.
 */
export function GrantField({
  kinds,
  entries,
  onAdd,
  planeAgents,
  self,
  only,
  takes = 'an agent',
  label,
  onFiles,
  takesDocument = false,
  refuses,
  autoFocus = false,
}: {
  kinds: GrantKind[];
  /** What the label already holds. */
  entries: string[];
  onAdd: (entry: string) => void;
  planeAgents: PlaneAgents;
  /** The agent being edited, which is not offered to itself. */
  self: string;
  /** The agents alone that may be offered, when the label takes a few. */
  only?: (agentId: string, type: string) => boolean;
  /** What the label takes, for the words that refuse another kind: "an interface". */
  takes?: string;
  /** The field's name, for a reader who does not see the row it stands
   * in. The field itself shows no words of its own: what is written in
   * a box reads as what the box holds. */
  label: string;
  /** Takes files chosen on the computer for the label, where it takes files. */
  onFiles?: ((picked: Picked) => void) | undefined;
  /** The label takes one document chosen on the computer, and no other file. */
  takesDocument?: boolean;
  /** Why an agent is not granted here beside the label's own rules, in
   * words: that it would close a circle among the sources, which the
   * compile refuses. Nothing where it may be granted. */
  refuses?: ((agentId: string) => string | undefined) | undefined;
  /** Whether the field takes the keyboard as it appears. */
  autoFocus?: boolean;
}): ReactNode {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<GrantKind>(kinds[0] ?? 'agent');
  const [at, setAt] = useState(0);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const [checking, setChecking] = useState<string | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const caret = useRef<number | undefined>(undefined);

  // Typing a kind's own word turns to it: `npm:`, `mcp:`, `openapi:`, `file:`.
  const prefixed = /^(npm|mcp|openapi|file):/.exec(text);
  const typedKind = prefixed === null ? undefined : (prefixed[1] as GrantKind);
  const active = typedKind !== undefined && kinds.includes(typedKind) ? typedKind : kind;
  const bare = typedKind === undefined ? text.trim() : text.slice(text.indexOf(':') + 1).trim();
  const npm = useNpmSearch(bare, open && active === 'npm');
  const registry = useRegistry(open && active === 'registry');
  const mcp = useMcpSearch(bare, open && active === 'mcp');
  // A label that takes a document of the workspace searches no public one.
  const searchesDocuments = active === 'openapi' && !takesDocument;
  const directory = useOpenApiDirectory(open && searchesDocuments);
  // THE DIRECTORY IS SEARCHED ONCE THE TYPING RESTS, as npm and the MCP
  // Registry are, though its list is already here: a line stands for
  // the text in the field alone, and no picture is asked for a result
  // that a key later is gone.
  const restedBare = useRested(bare, REST);
  const seeksDocuments = searchesDocuments && bare.length >= 2;
  const documents = useMemo(
    () =>
      seeksDocuments && restedBare === bare
        ? foundDocuments(directory.data ?? NONE_FOUND, bare, FOUND_SHOWN)
        : NONE_FOUND,
    [seeksDocuments, restedBare, bare, directory.data],
  );

  // An entry put in the field for a value takes the keyboard where the value goes.
  useLayoutEffect(() => {
    if (caret.current === undefined) return;
    field.current?.setSelectionRange(caret.current, caret.current);
    caret.current = undefined;
  }, [text]);

  const options = useMemo<Option[]>(() => {
    const out: Option[] = [];
    const held = new Set(entries);
    /** Why an entry typed whole is not granted here, as far as this plane knows what it is. */
    const typedRefusal = (entry: string): string | undefined =>
      typedGrantRefusal(entry, self, (id) => planeAgents.byId.get(id)?.ls.type, only, takes) ??
      refuses?.(parsePackageRef(entry)?.name ?? entry);
    if (active === 'agent') {
      const offered = (id: string, type: string): boolean =>
        id !== self && type !== 'worker' && (only === undefined || only(id, type));
      // What is typed is looked for in an agent's id and in the line
      // shown beside it, the id's hits first, as the registry's
      // packages are searched; with nothing typed the list stands as
      // the plane gives it.
      const found = <Agent extends SearchedAgent>(agents: Agent[]): Agent[] =>
        bare === '' ? agents : searchAgents(agents, bare);
      for (const { id, description: gives } of found(
        BUILT_IN.map(([id, description]) => ({ id, description })),
      )) {
        const planeAgent = planeAgents.byId.get(id);
        if (!offered(id, planeAgent?.ls.type ?? 'task')) continue;
        const refused = refuses?.(id);
        out.push({
          key: `agent:${id}`,
          entry: id,
          heading: 'Of the platform',
          ...(refused === undefined ? {} : { refused }),
          render: () => (
            <>
              <PartyPicture id={id} size={22} />
              <span className="min-w-0 shrink truncate text-ink">{id}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{gives}</span>
              {held.has(id) && <span className="text-xs text-ink-muted">granted</span>}
            </>
          ),
        });
      }
      const onThePlane = planeAgents.agents
        .filter(
          (agent) =>
            !agent.pair &&
            !BUILT_IN.some(([id]) => id === agent.id) &&
            !(agent.platform && bare === '') &&
            offered(agent.id, agent.ls.type),
        )
        // One of the platform's own is found by its id, as it always
        // was: their descriptions are long and would answer most words.
        .map((agent) => ({
          id: agent.id,
          description: agent.platform ? undefined : agent.entry?.description,
          agent,
        }));
      for (const { agent } of found(onThePlane)) {
        const description = agent.entry?.description;
        const refused = refuses?.(agent.id);
        out.push({
          key: `agent:${agent.id}`,
          entry: agent.id,
          heading: 'On this plane',
          ...(refused === undefined ? {} : { refused }),
          render: () => (
            <>
              <PartyPicture id={agent.id} size={22} />
              <span className="min-w-0 shrink truncate text-ink">{agent.id}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                {description ?? ''}
              </span>
              <TypeWord type={agent.ls.type} className="shrink-0 text-xs text-ink-muted" />
              {held.has(agent.id) && (
                <span className="shrink-0 text-xs text-ink-muted">granted</span>
              )}
            </>
          ),
        });
      }
      if (bare !== '' && !out.some((option) => option.entry === bare)) {
        // What is typed is held to the rules the list above keeps.
        const refused = typedRefusal(bare);
        out.push({
          key: `typed:${bare}`,
          entry: bare,
          heading: 'As typed',
          ...(refused === undefined ? {} : { refused }),
          render: () => (
            <>
              <PartyPicture id={bare} size={22} />
              <span className="min-w-0 flex-1 truncate text-ink">{bare}</span>
              <span className="text-xs text-ink-muted">an agent or a package of the registry</span>
            </>
          ),
        });
      }
      return out;
    }
    if (active === 'registry') {
      const entries = registry.data === undefined ? [] : listed(registry.data, bare);
      for (const entry of entries.slice(0, REGISTRY_SHOWN)) {
        if (entry.name === self) continue;
        const running = planeAgents.byId.get(entry.name);
        // One the plane runs is held to the plane's own word of its
        // kind, and says so on its line where the label does not take it.
        const refused =
          (running === undefined
            ? undefined
            : grantRefusal(entry.name, running.ls.type, only, takes)) ?? refuses?.(entry.name);
        out.push({
          key: `registry:${entry.name}`,
          entry: entry.name,
          heading: 'In the registry',
          published: running === undefined,
          ...(refused === undefined ? {} : { refused }),
          render: () => (
            <>
              <PartyPicture id={entry.name} size={22} />
              <span className="min-w-0 shrink truncate text-ink">{entry.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                {entry.description ?? ''}
              </span>
              {held.has(entry.name) ? (
                <span className="shrink-0 text-xs text-ink-muted">granted</span>
              ) : refused !== undefined ? (
                <span className="shrink-0 text-xs text-ink-muted">
                  a {running?.ls.type}, not granted here
                </span>
              ) : running !== undefined ? (
                <span className="shrink-0 text-xs text-ink-muted">on this plane</span>
              ) : null}
            </>
          ),
        });
      }
      // A name typed whole is granted as typed: one the list does not
      // hold, or one with the version wanted after an `@`.
      if (
        bare !== '' &&
        parsePackageRef(bare) !== undefined &&
        !out.some((option) => option.entry === bare)
      ) {
        const refused = typedRefusal(bare);
        out.push({
          key: `typed:registry:${bare}`,
          entry: bare,
          heading: 'As typed',
          published: !planeAgents.byId.has(parsePackageRef(bare)?.name ?? bare),
          ...(refused === undefined ? {} : { refused }),
          render: () => (
            <>
              <KindMark kind="registry" size={22} />
              <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{bare}</span>
              <span className="text-xs text-ink-muted">
                a name, or a name and the version wanted
              </span>
            </>
          ),
        });
      }
      return out;
    }
    if (active === 'npm') {
      for (const pack of npm.packages) {
        // The guide says to say the major: the range is taken from the newest version.
        const major = pack.version.split('.')[0] ?? '0';
        const entry = `npm:${pack.name}@^${major}`;
        out.push({
          key: entry,
          entry,
          heading: 'On npm',
          render: () => (
            <>
              <ThingPicture entry={entry} size={22} />
              <span className="mono min-w-0 shrink truncate text-xs text-ink">{pack.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                {pack.description ?? ''}
              </span>
            </>
          ),
        });
      }
      if (bare !== '') {
        out.push({
          key: `typed:npm:${bare}`,
          entry: `npm:${bare}`,
          heading: 'As typed',
          render: () => (
            <>
              <KindMark kind="npm" size={22} />
              <span className="mono min-w-0 flex-1 truncate text-xs text-ink">npm:{bare}</span>
              <span className="text-xs text-ink-muted">
                for a private registry, or a range of your own
              </span>
            </>
          ),
        });
      }
      return out;
    }
    if (active === 'mcp') {
      for (const offer of mcp.offers.slice(0, FOUND_SHOWN)) {
        out.push({
          key: `found:${offer.entry}`,
          entry: offer.entry,
          heading: 'On the MCP Registry',
          ...(offer.wants === undefined ? {} : { wants: offer.wants }),
          render: () => (
            <>
              <ThingPicture entry={offer.entry} size={22} />
              <span className="mono max-w-[50%] min-w-0 shrink-0 truncate text-xs text-ink">
                {offer.name}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                {offer.description}
              </span>
              {held.has(offer.entry) ? (
                <span className="shrink-0 text-xs text-ink-muted">granted</span>
              ) : offer.local ? (
                <span className="shrink-0 text-xs text-ink-muted">local</span>
              ) : null}
            </>
          ),
        });
      }
    }
    if (seeksDocuments) {
      for (const document of documents) {
        out.push({
          key: `found:${document.entry}`,
          entry: document.entry,
          heading: "In Jentic's directory",
          render: () => (
            <>
              <ThingPicture entry={document.entry} size={22} />
              <span className="mono max-w-[50%] min-w-0 shrink-0 truncate text-xs text-ink">
                {document.api === 'main'
                  ? document.provider
                  : `${document.provider}/${document.api}`}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">
                {document.title}
              </span>
              {held.has(document.entry) && (
                <span className="shrink-0 text-xs text-ink-muted">granted</span>
              )}
            </>
          ),
        });
      }
    }
    if (bare !== '' && !out.some((option) => option.entry === `${active}:${bare}`)) {
      const entry = `${active}:${bare}`;
      const address = active !== 'file' && !/^https?:\/\/\S+$/.test(bare);
      out.push({
        key: entry,
        entry,
        heading: 'As typed',
        render: () => (
          <>
            <KindMark kind={active} size={22} />
            <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{entry}</span>
            <span className="text-xs text-ink-muted">
              {active === 'mcp'
                ? address
                  ? 'a local server, by the command that runs it'
                  : "a server's address"
                : active === 'openapi'
                  ? address
                    ? 'a document of the workspace'
                    : "a document's address"
                  : 'a path from the agent’s own folder'}
            </span>
          </>
        ),
      });
    }
    return out;
  }, [
    active,
    bare,
    documents,
    entries,
    mcp.offers,
    npm.packages,
    only,
    planeAgents,
    refuses,
    registry.data,
    seeksDocuments,
    self,
    takes,
  ]);

  const chosen = Math.min(at, Math.max(0, options.length - 1));
  const add = (entry: string, late = false): void => {
    if (entry === '' || entries.includes(entry)) return;
    onAdd(entry);
    // A package confirmed after the reader went on to another field
    // leaves the keyboard, and this field, as they are.
    if (late && box.current?.contains(document.activeElement) !== true) return;
    setText('');
    setAt(0);
    field.current?.focus();
  };

  /** Grants an option. A package the plane does not run is asked of the
   * registry first, for its kind: a worker is never granted, and a
   * label that takes a few kinds takes those alone. */
  const grant = (option: Option): void => {
    setRefusal(option.refused);
    if (option.refused !== undefined) return;
    if (option.wants !== undefined) {
      caret.current = option.wants;
      setText(option.entry);
      setAt(0);
      field.current?.focus();
      return;
    }
    if (option.published !== true) {
      add(option.entry);
      return;
    }
    if (entries.includes(option.entry)) return;
    const reference = parsePackageRef(option.entry);
    const name = reference?.name ?? option.entry;
    const range = reference?.range ?? 'latest';
    setChecking(option.entry);
    void readRegistryPackage(name)
      .then((index) => {
        // The kind is read of the version the entry asks for.
        const newest = newestOf(index, range);
        const refused =
          newest === undefined
            ? `The registry holds no version of ${name} ${range === 'latest' || range === '*' ? 'to install' : `that fits ${range}`}.`
            : grantRefusal(name, newest.type, only, takes);
        if (refused === undefined) add(option.entry, true);
        else setRefusal(refused);
      })
      .catch((error: unknown) => {
        setRefusal(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        setChecking(undefined);
      });
  };

  // The kind under the keyboard is one whose entry is a file chosen on
  // the computer: the presses that choose it say what the kind takes.
  const chooses =
    onFiles !== undefined && (takesDocument ? active === 'openapi' : active === 'file');

  // What a kind that offers no list takes, said in the dropdown while
  // nothing is typed for it.
  const hints: Record<'mcp' | 'openapi' | 'file', string> = {
    mcp: 'A server to search the MCP Registry for, its address, or the command that runs a local one',
    openapi: searchesDocuments
      ? "An API to search Jentic's directory for, or the document's address"
      : "The document's address",
    file: 'A path in the agent’s own folder, such as prompts/judge.md',
  };

  return (
    <div
      ref={box}
      className="relative"
      onBlur={(event) => {
        if (box.current?.contains(event.relatedTarget) !== true) setOpen(false);
      }}
    >
      <input
        ref={field}
        value={text}
        aria-label={label}
        spellCheck={false}
        autoFocus={autoFocus}
        onFocus={() => {
          setOpen(true);
        }}
        onChange={(event) => {
          // What the reader types stands where they typed it.
          caret.current = undefined;
          setText(event.target.value);
          setAt(0);
          setRefusal(undefined);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          // A key an input method takes while it composes grants nothing.
          if (composing(event)) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setAt(Math.min(chosen + 1, options.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setAt(Math.max(chosen - 1, 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            const option = options[chosen];
            if (option !== undefined) grant(option);
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="h-8 w-full min-w-0 rounded-md border border-line-strong bg-sunken px-2.5 text-[13px] text-ink focus:border-ink focus:outline-none"
      />
      {open && (
        <div className="sheet absolute top-9 left-0 z-40 max-h-80 w-full min-w-80 overflow-y-auto p-1">
          {kinds.length > 1 && (
            <div className="flex flex-wrap gap-1 border-b px-1 pt-1 pb-2">
              {kinds.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active === name}
                  // A press leaves the keyboard in the field, so the reader goes on
                  // typing; the button acts at its click, a pointer's or a key's alike,
                  // and a key that reached it by the tab key is put back in the field.
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onClick={() => {
                    setKind(name);
                    // What is typed stays, and is searched under the kind
                    // chosen; a kind's own word typed before it goes, since
                    // the press now says the kind.
                    setText(bare);
                    setAt(0);
                    setRefusal(undefined);
                    field.current?.focus();
                  }}
                  className={cx(
                    'flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px]',
                    active === name
                      ? 'bg-chosen font-semibold text-ink'
                      : 'text-ink-secondary hover:bg-hover',
                  )}
                >
                  {name === 'agent' ? (
                    <PartyPicture id="agents" size={18} />
                  ) : (
                    <KindMark kind={name} size={18} />
                  )}
                  {KIND_WORDS[name]}
                </button>
              ))}
            </div>
          )}
          {/* A file is added by choosing it: a browser reads no path off a disk. */}
          {onFiles !== undefined && chooses && (
            <ChooseFiles
              takesDocument={takesDocument}
              onPicked={(picked) => {
                onFiles(picked);
                setText('');
                setOpen(false);
              }}
            />
          )}
          {active === 'registry' && (
            <div className="px-2 pt-2 text-xs text-ink-muted">
              An agent granted from here is installed from the registry when the source is deployed,
              or at a dry run of its deploy.
            </div>
          )}
          {active === 'mcp' && mcp.searching && (
            <div className="px-2 pt-2 text-xs text-ink-muted">Searching the MCP Registry…</div>
          )}
          {searchesDocuments && directory.isLoading && (
            <div className="px-2 pt-2 text-xs text-ink-muted">Reading Jentic's directory…</div>
          )}
          {seeksDocuments && directory.data !== undefined && restedBare !== bare && (
            <div className="px-2 pt-2 text-xs text-ink-muted">Searching Jentic's directory…</div>
          )}
          {refusal !== undefined && (
            <div role="alert" className="px-2 pt-2 text-xs text-bad">
              {refusal}
            </div>
          )}
          {options.length === 0 && !chooses && (
            <div className="px-3 py-4 text-center text-xs text-ink-muted">
              {active === 'npm'
                ? npm.searching
                  ? 'Searching npm…'
                  : bare.length < 2
                    ? 'Type a package to search npm for.'
                    : 'npm answered nothing.'
                : active === 'registry'
                  ? registry.isPending
                    ? 'Reading the registry…'
                    : registry.isError
                      ? `${registry.error.message} A name typed whole is granted all the same.`
                      : 'No published agent matches.'
                  : active === 'agent'
                    ? 'No agent to offer.'
                    : hints[active]}
            </div>
          )}
          {options.map((option, index) => (
            <div key={option.key}>
              {option.heading !== undefined && options[index - 1]?.heading !== option.heading && (
                <div className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  {option.heading}
                </div>
              )}
              <button
                type="button"
                disabled={checking !== undefined}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  grant(option);
                }}
                onMouseMove={() => {
                  setAt(index);
                }}
                className={cx(
                  'flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px]',
                  index === chosen && 'bg-hover',
                  (entries.includes(option.entry) ||
                    checking === option.entry ||
                    option.refused !== undefined) &&
                    'opacity-55',
                )}
              >
                {option.render()}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
