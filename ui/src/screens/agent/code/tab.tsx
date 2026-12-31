// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Terminal } from 'lucide-react';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { usePlace } from '../../../app/place.js';
import { TESTS_FOLDER } from '../../../app/search.js';
import type { AgentSearch, Patch } from '../../../app/search.js';
import { wordsOf } from '../../../api/plane.js';
import { usePackageFile } from '../../../api/queries.js';
import { AssistantWord } from '../../../components/assistant.js';
import { Code, languageOfFile } from '../../../components/code.js';
import { cx, IconButton, Moment, Quiet } from '../../../components/ui.js';
import type { PlaneAgent } from '../../../model/plane-agents.js';
import {
  codeWord,
  CONTRACT,
  fileAsked,
  filesUnder,
  isLoopPackage,
  MODIFIED_WORDS,
  packageOf,
  usePackage,
  useVersionGone,
  useVersions,
  weightWord,
} from '../../../model/package.js';
import { factMoment } from '../../../model/time.js';
import { useClock } from '../../../state/prefs.js';
import { copyText } from '../../../state/save.js';
import { FileBar } from './file-bar.js';
import { VersionChoice, VersionGone } from './version.js';

/** The folder of a package's code. */
const CODE_FOLDER = 'code/';

/** A file past this weight is shown to this point, and says so. */
const SHOWN_BYTES = 1024 * 1024;

/** A file's name as its part of the list writes it, without the part's folder. */
function shortName(name: string): string {
  for (const folder of [CODE_FOLDER, TESTS_FOLDER]) {
    if (name.startsWith(folder)) return name.slice(folder.length) || name;
  }
  return name;
}

/** The Compiled tab: what the compile wrote for the agent, to read, its
 * code and its tests in one list of files under a heading each. What a
 * person changes is the source, and the coding assistant writes the
 * code and the tests from it. The tab is named by what it holds beside
 * the source: a source is the code a person writes in this language,
 * and this is what was compiled from it. */
export function CodeTab({ agent }: { agent: PlaneAgent }): ReactNode {
  const place = usePlace();
  const search = place.search;
  const [clock] = useClock();
  const versions = useVersions(agent.id);
  const gone = useVersionGone(agent.id, search.version);
  const digest = packageOf(agent, versions, search.version);
  const pack = usePackage(digest);
  const parts = useMemo(() => {
    const code = filesUnder(pack.manifest, CODE_FOLDER);
    return [
      // An interface has no body: it shows its contract alone.
      { title: 'Code', files: code.length === 0 ? [CONTRACT] : code },
      { title: 'Tests', files: filesUnder(pack.manifest, TESTS_FOLDER) },
    ];
  }, [pack.manifest]);
  const files = useMemo(() => parts.flatMap((part) => part.files), [parts]);
  const chosen = fileAsked(files, search.file);
  const file = usePackageFile(digest, chosen);
  const version =
    search.version === undefined
      ? (versions.find((entry) => entry.status === 'active') ?? versions[0])
      : versions.find((entry) => entry.version === search.version);

  const go = (next: Patch<AgentSearch>): void => {
    place.patch(next, { replace: true });
  };
  const open = (name: string): void => {
    go({ file: name === files[0] ? undefined : name, line: undefined });
  };

  if (gone && search.version !== undefined) {
    return (
      <VersionGone
        version={search.version}
        onCurrent={() => {
          // The line an address names was a line of that version's file.
          go({ version: undefined, line: undefined });
        }}
      />
    );
  }
  if (digest === undefined)
    return <Quiet>The platform didn't report a package for this agent.</Quiet>;
  if (pack.error !== null && pack.error !== undefined && pack.manifest === undefined) {
    return (
      <Quiet>
        This package is no longer available on the platform.
        <span className="mt-1 block text-xs">{wordsOf(pack.error)}</span>
      </Quiet>
    );
  }

  const provenance = pack.manifest?.provenance;
  const modified = codeWord(agent.entry?.compiled?.amendDepth ?? provenance?.amendDepth ?? 0);
  const weight = chosen === undefined ? undefined : pack.manifest?.record?.[chosen]?.size;
  const text = file.data ?? '';
  const cut = text.length > SHOWN_BYTES;
  // The cli's line answers what is shown: the tests' verb for a file of the tests.
  const cliVerb = chosen?.startsWith(TESTS_FOLDER) === true ? 'tests' : 'compiled';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-5 py-2 text-xs text-ink-muted">
        {/* The line is read whole: where the column is narrow it takes a second line, between two
            of its facts, and cuts nothing. */}
        <span className="min-w-0">
          {provenance?.assistant === undefined ? (
            "The package doesn't say which coding assistant generated this code"
          ) : (
            <>
              Coding assistant <AssistantWord assistant={provenance.assistant.name} />
              {provenance.assistant.model !== undefined && ` (${provenance.assistant.model})`}
              {modified !== undefined && (
                <>
                  {' · '}
                  <span title={MODIFIED_WORDS}>{modified}</span>
                </>
              )}
            </>
          )}
          {provenance !== undefined && (
            <>
              {' · '}
              <span className="whitespace-nowrap">
                {isLoopPackage(pack.manifest) ? (
                  'loop agent · showing contract declarations only · tests are skipped'
                ) : provenance.verified === undefined ? (
                  'live tests not run on this package'
                ) : (
                  <>
                    live tests passed{' '}
                    <Moment at={provenance.verified.at}>
                      {factMoment(provenance.verified.at, clock)}
                    </Moment>
                  </>
                )}
              </span>
            </>
          )}
        </span>
        <span className="flex-1" />
        {/* The controls keep together: where the line leaves them no room, they go under it as
            one, and on a window narrower than the three they fold onto a line more. */}
        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1">
          <VersionChoice
            versions={versions}
            chosen={version?.version}
            label="Choose which version's code to view"
            onChoose={(version) => {
              go({ version, file: undefined, line: undefined });
            }}
          />
          {/* Where the window has no room for the list of files, they are chosen from a menu. */}
          {files.length > 1 && (
            <select
              aria-label="The file shown"
              value={chosen ?? ''}
              onChange={(event) => {
                open(event.target.value);
              }}
              className="h-7 max-w-44 rounded-md border border-line-strong bg-transparent px-2 text-xs text-ink-secondary sm:hidden"
            >
              {parts.map(
                (part) =>
                  part.files.length > 0 && (
                    <optgroup key={part.title} label={part.title}>
                      {part.files.map((name) => (
                        <option key={name} value={name}>
                          {shortName(name)}
                        </option>
                      ))}
                    </optgroup>
                  ),
              )}
            </select>
          )}
          <IconButton
            label={`Copy CLI command: cernanto ${cliVerb} ${agent.id}`}
            onClick={() => {
              void copyText(`cernanto ${cliVerb} ${agent.id}`);
            }}
          >
            <Terminal size={15} />
          </IconButton>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="The package's files"
          className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r bg-surface py-2 sm:flex"
        >
          {pack.loading ? (
            <span className="px-4 py-2 text-xs text-ink-muted">Loading package…</span>
          ) : (
            parts.map((part) => (
              <section key={part.title} aria-label={part.title} className="flex flex-col pb-2">
                <h3 className="px-4 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  {part.title}
                </h3>
                {part.files.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-current={name === chosen ? 'true' : undefined}
                    onClick={() => {
                      open(name);
                    }}
                    title={name}
                    className={cx(
                      'mono flex h-8 shrink-0 items-center px-4 text-left text-xs',
                      name === chosen ? 'bg-chosen text-ink' : 'text-ink-secondary hover:bg-hover',
                    )}
                  >
                    <span className="truncate">{shortName(name)}</span>
                  </button>
                ))}
                {part.files.length === 0 && (
                  <span className="px-4 py-1.5 text-xs text-ink-muted">
                    This package has no {part.title.toLowerCase()}.
                  </span>
                )}
              </section>
            ))
          )}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {chosen !== undefined && (
            <FileBar
              name={chosen}
              weight={weight === undefined ? undefined : weightWord(weight)}
              text={file.data}
            />
          )}
          <div className="min-h-0 flex-1">
            {chosen === undefined ? (
              <Quiet>Nothing to show.</Quiet>
            ) : file.isPending ? (
              <Quiet>Reading the file…</Quiet>
            ) : file.isError ? (
              <Quiet>{wordsOf(file.error)}</Quiet>
            ) : (
              <Code
                key={`${digest}:${chosen}`}
                text={cut ? text.slice(0, SHOWN_BYTES) : text}
                language={languageOfFile(chosen)}
                label={chosen}
                line={search.file === chosen ? search.line : undefined}
              />
            )}
          </div>
          {cut && (
            <div className="shrink-0 border-t px-4 py-1.5 text-xs text-ink-muted">
              Showing the first 1 MiB. Save the file to read the rest.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
