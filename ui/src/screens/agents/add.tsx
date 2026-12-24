// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { isPlatformAgent } from '@cernanto/package-format/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { usePlace } from '../../app/place.js';
import { plane, unwrap, wordsOf } from '../../api/plane.js';
import { standingHere } from '../../app/search.js';
import { useStanding } from '../../app/standing.js';
import { useAskAgain } from '../../api/queries.js';
import { TypeWord } from '../../components/agent-type.js';
import { AddFileMenu, ImportFiles } from '../../components/import-files.js';
import type { PreparedImport } from '../../state/imports.js';
import { Button, ErrorLine, Field, Sheet } from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type { PlaneAgents } from '../../model/plane-agents.js';
import { isLoopPackage } from '../../model/package.js';
import type { PackageManifest } from '../../model/package.js';
import { importStandings, newSource, scanSource, titleFromId, typeOf } from '../../model/source.js';
import { currentDrafts, draftHeld, freeId, useDrafts } from '../../state/drafts.js';
import { openVibeOn } from '../../state/vibe.js';
import { RegistrySheet } from './registry.js';

/** A source to review before opening a draft. */
interface ChosenSource {
  file: string;
  name: string;
  text: string;
  type: string;
  uses: string[];
  issues: number;
  ticked: boolean;
}

/** A staged package. Confirmation installs the reviewed digest. */
interface ChosenPackage {
  file: string;
  digest: string;
  manifest: PackageManifest;
  ticked: boolean;
}

/** What a line of the sheet says of a source that becomes no draft. */
const STANDING_WORDS: Record<NonNullable<ReturnType<typeof importStandings>[number]>, string> = {
  invalid: 'not an id an agent may take',
  agent: 'exists on this plane',
  draft: 'a draft holds this id',
  twice: 'the same id as a file above',
};

/** The sheet of sources: each becomes a new agent, listed before anything is done. */
function SourcesSheet({
  sources,
  setSources,
  onCancel,
  planeAgents,
  onDone,
}: {
  sources: ChosenSource[];
  setSources: (sources: ChosenSource[]) => void;
  onCancel: () => void;
  planeAgents: PlaneAgents;
  onDone: (first: string | undefined) => void;
}): ReactNode {
  // An id is held by every draft the browser keeps, one that was
  // discarded and can still be put back among them.
  const { every: drafts, create } = useDrafts();
  const [folder, setFolder] = useState('');
  const pressedAt = useStanding(sources.length > 0);
  const idOf = (source: ChosenSource): string => {
    const lead = folder.trim().replace(/^\/+|\/+$/g, '');
    return lead === '' ? source.name : `${lead}/${source.name}`;
  };
  // One reading of the import: what a line shows of its source is what
  // the button does with it, and no source is written over what stands.
  const standings = importStandings(
    sources.map((source) => ({ id: idOf(source), ticked: source.ticked })),
    { agent: (id) => planeAgents.occupied(id), draft: (id) => draftHeld(drafts, id) },
  );
  const taken = sources.filter((source, at) => source.ticked && standings[at] === undefined);
  return (
    <Sheet
      open={sources.length > 0}
      onOpenChange={onCancel}
      title="Review agent sources"
      description="Open the selected sources as editable drafts. Review their dependencies and files before deploying."
      width={760}
    >
      <label className="mb-3 flex items-center gap-3 text-[13px] text-ink-secondary">
        Put them under
        <Field
          value={folder}
          placeholder="a prefix, such as payments"
          aria-label="The prefix the agents are put under"
          className="mono max-w-64"
          onChange={(event) => {
            setFolder(event.target.value);
          }}
        />
      </label>
      <ul className="flex flex-col">
        {sources.map((source, index) => {
          const id = idOf(source);
          const standing = standings[index];
          return (
            <li
              key={source.file}
              className="flex min-h-10 items-center gap-3 border-b py-1.5 text-[13px] last:border-b-0"
            >
              <input
                type="checkbox"
                checked={source.ticked && standing === undefined}
                disabled={standing !== undefined}
                aria-label={`Take ${source.file}`}
                onChange={(event) => {
                  setSources(
                    sources.map((held, at) =>
                      at === index ? { ...held, ticked: event.target.checked } : held,
                    ),
                  );
                }}
              />
              <span
                className="mono w-48 shrink-0 truncate text-xs text-ink-muted"
                title={source.file}
              >
                {source.file}
              </span>
              <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{id}</span>
              <TypeWord type={source.type} className="w-20 shrink-0 text-xs text-ink-secondary" />
              <span className="w-44 shrink-0 truncate text-right text-xs text-ink-muted">
                {standing !== undefined
                  ? STANDING_WORDS[standing]
                  : source.issues > 0
                    ? `${String(source.issues)} to look at`
                    : source.uses.length > 0
                      ? `uses ${String(source.uses.length)}`
                      : ''}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button look="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          look="main"
          disabled={taken.length === 0}
          onClick={() => {
            // A draft another window made meanwhile under one of the ids,
            // or makes at this moment, stays as it is. The drafts are
            // made a moment later: a sheet closed by then leads nowhere.
            const still = pressedAt();
            void (async () => {
              const made: string[] = [];
              for (const source of taken) {
                const id = idOf(source);
                if (await create({ id, text: source.text, updatedAt: new Date().toISOString() })) {
                  made.push(id);
                }
              }
              if (!still()) return;
              setSources([]);
              onDone(made[0]);
            })();
          }}
        >
          {taken.length === 1 ? 'Open as draft' : 'Open as drafts'}
        </Button>
      </div>
    </Sheet>
  );
}

/** The sheet of packages: each was stored on the plane and read there;
 * "add" lands the ticked ones in one landing. Nothing is compiled: the
 * bytes that were verified elsewhere run here as they are. */
function PackagesSheet({
  packages,
  setPackages,
  onDone,
}: {
  packages: ChosenPackage[];
  setPackages: (packages: ChosenPackage[]) => void;
  onDone: (first: string | undefined) => void;
}): ReactNode {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | undefined>(undefined);
  const pressedAt = useStanding(packages.length > 0);
  const ticked = packages.filter((entry) => entry.ticked);
  return (
    <Sheet
      open={packages.length > 0}
      onOpenChange={() => {
        setPackages([]);
      }}
      title="Review compiled agents"
      description="Installing runs the selected packages in this namespace. Only install packages you trust. Missing dependencies may be installed from the registry."
      width={760}
    >
      <ul className="flex flex-col">
        {packages.map((entry, index) => (
          <li
            key={entry.digest}
            className="flex min-h-10 items-center gap-3 border-b py-1.5 text-[13px] last:border-b-0"
          >
            <input
              type="checkbox"
              checked={entry.ticked}
              aria-label={`Take ${entry.file}`}
              onChange={(event) => {
                setPackages(
                  packages.map((held, at) =>
                    at === index ? { ...held, ticked: event.target.checked } : held,
                  ),
                );
              }}
            />
            <span
              className="mono w-44 shrink-0 truncate text-xs text-ink-muted"
              title={entry.file + ' · ' + entry.digest}
            >
              {entry.file}
            </span>
            <span className="mono min-w-0 flex-1 truncate text-xs text-ink">
              {entry.manifest.name}
            </span>
            <TypeWord
              type={isLoopPackage(entry.manifest) ? 'loop' : (entry.manifest.type ?? 'task')}
              className="w-20 shrink-0 text-xs text-ink-secondary"
            />
            <span className="figures w-16 shrink-0 text-xs text-ink-muted">
              {entry.manifest.version ?? ''}
            </span>
            <span className="w-28 shrink-0 text-right text-xs text-ink-muted">
              {isLoopPackage(entry.manifest)
                ? 'tests not run'
                : entry.manifest.provenance?.verified === undefined
                  ? 'not verified'
                  : 'tests recorded'}
            </span>
          </li>
        ))}
      </ul>
      {trouble !== undefined && <ErrorLine className="mt-3">{trouble}</ErrorLine>}
      <div className="mt-4 flex justify-end gap-2">
        <Button
          look="quiet"
          onClick={() => {
            setPackages([]);
          }}
        >
          Cancel
        </Button>
        <Button
          look="main"
          disabled={ticked.length === 0 || busy}
          onClick={() => {
            setBusy(true);
            setTrouble(undefined);
            const still = pressedAt();
            void gateway
              .land({
                client: plane,
                body: { targets: ticked.map((entry) => entry.digest), installed: true },
              })
              .then((result) => {
                unwrap(result, 'the landing');
                // A reader who closed the sheet or went elsewhere while the
                // plane took them is led to none of them, and a sheet that
                // shows other packages since is left as it is: the agents
                // are asked again all the same.
                if (!still()) {
                  onDone(undefined);
                  return;
                }
                const first = ticked[0]?.manifest.name;
                setPackages([]);
                onDone(first);
              })
              .catch((error: unknown) => {
                // What failed of a sheet that was closed is not said in the one opened after it.
                if (still()) setTrouble(wordsOf(error));
              })
              .finally(() => {
                setBusy(false);
              });
          }}
        >
          {busy
            ? 'Installing…'
            : ticked.length === 1
              ? 'Install agent'
              : `Install ${String(ticked.length)} agents`}
        </Button>
      </div>
    </Sheet>
  );
}

/** The agent list and map share a single import flow. */
export function AddMenu({
  planeAgents,
  framed = false,
}: {
  planeAgents: PlaneAgents;
  /** Whether the button stands in a frame of its own: over a picture, where no bar holds it. */
  framed?: boolean;
}): ReactNode {
  const place = usePlace();
  const askAgain = useAskAgain();
  const { create } = useDrafts();
  const [importing, setImporting] = useState(false);
  const [sources, setSources] = useState<ChosenSource[]>([]);
  const [packages, setPackages] = useState<ChosenPackage[]>([]);
  const [registry, setRegistry] = useState(false);

  // The agent is opened where the reader is: its page on the agents'
  // screen, its block on the Map.
  const open = (agentId: string | undefined, tab?: 'source'): void => {
    if (agentId === undefined) return;
    place.open(agentId, tab === undefined ? undefined : { tab });
  };

  const newAgent = (): void => {
    void (async () => {
      // An id another window takes for a draft at the same moment is left
      // to it, and the next free one is tried: two windows that each make
      // a new agent at once get two. The draft is made a moment later: a
      // reader who went elsewhere by then finds it in the list.
      const here = standingHere();
      const left = new Set<string>();
      for (let tries = 0; tries < 8; tries += 1) {
        const held = currentDrafts();
        const id = freeId(
          (candidate) =>
            left.has(candidate) || planeAgents.occupied(candidate) || draftHeld(held, candidate),
        );
        const draft = { id, text: newSource(titleFromId(id)), updatedAt: new Date().toISOString() };
        if (await create(draft)) {
          if (here()) open(id);
          return;
        }
        left.add(id);
      }
    })();
  };

  const review = (items: PreparedImport[]): void => {
    const chosen: ChosenSource[] = [];
    const staged: ChosenPackage[] = [];
    const names = new Set<string>();
    for (const item of items) {
      if (item.kind === 'notebook') throw new Error('Choose an agent file.');
      if (item.kind === 'package') {
        const id = item.manifest.name;
        if (!id || isPlatformAgent(id) || id === 'cernanto')
          throw new Error('Choose a package for a namespace agent.');
        if (names.has(id)) throw new Error(`More than one file supplies "${id}". Choose one.`);
        names.add(id);
        staged.push({
          file: item.file,
          digest: item.digest,
          manifest: item.manifest,
          ticked: true,
        });
      } else {
        const labels = scanSource(item.text);
        const name = item.file.replace(/\.cern\.md$/i, '');
        if (names.has(name)) throw new Error(`More than one file supplies "${name}". Choose one.`);
        names.add(name);
        chosen.push({
          file: item.file,
          name,
          text: item.text,
          type: typeOf(labels),
          uses: labels.head.uses,
          issues: labels.issues.length,
          ticked: true,
        });
      }
    }
    setImporting(false);
    setSources(chosen);
    setPackages(staged);
  };
  return (
    <>
      <AddFileMenu
        target="agent"
        framed={framed}
        onNew={newAgent}
        onRegistry={() => {
          setRegistry(true);
        }}
        onImport={() => {
          setImporting(true);
        }}
        onAssistant={() => {
          openVibeOn({});
        }}
      />
      {importing && (
        <ImportFiles
          target="agent"
          onClose={() => {
            setImporting(false);
          }}
          onRead={review}
        />
      )}
      <SourcesSheet
        sources={sources}
        setSources={setSources}
        onCancel={() => {
          setSources([]);
          setPackages([]);
        }}
        planeAgents={planeAgents}
        onDone={(first) => {
          if (!packages.length) open(first);
        }}
      />
      <PackagesSheet
        key={packages.map((p) => p.digest).join(',')}
        packages={sources.length ? [] : packages}
        setPackages={setPackages}
        onDone={(first) => {
          askAgain();
          open(first);
        }}
      />
      <RegistrySheet
        open={registry}
        onOpenChange={setRegistry}
        planeAgents={planeAgents}
        onInstalled={(agentId, lead) => {
          askAgain();
          if (!lead) return;
          setRegistry(false);
          open(agentId);
        }}
      />
    </>
  );
}
