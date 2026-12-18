// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { TypeWord } from '../../../components/agent-type.js';
import { cx } from '../../../components/ui.js';
import { MarkdownBox } from '../../../components/markdown-box.js';
import type { FileStanding, WaitingFile } from '../../../model/files.js';
import type { PlaneAgents } from '../../../model/plane-agents.js';
import { entryLead, scanSource, sectionText, typeOf } from '../../../model/source.js';
import type { Scope } from '../../../model/source.js';
import { FileSheet, useFileStandings } from './files.js';
import { Chip } from './grants.js';

// A source is shown in the parts the scan splits it into, in the order
// its file holds them: the agent's labels, the agent's own text, the
// tests' labels and their text, and the notice. The source an agent
// runs is read and written on one page, the editor's, whose rows hold
// fields and whose boxes take typing. What is read alone, the source of
// a version the agent no longer runs, is the same page with nothing
// to type in, drawn here from the same rows, chips and boxes. The
// agent's own labels and text open the page under no head: they are the
// source's body, and a text stands in its box unnamed, the agent's and
// the tests' alike. A part that follows has its name for a head and no
// more, and a field shows nothing but what it holds.

/** A row of the page: a label's name, and what it holds. */
export function Row({
  name,
  hint,
  children,
}: {
  name: string;
  hint?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    // A row goes by its own width, whatever the window's: its name
    // stands beside what it holds where the row has room for both, in
    // a column beside a picture as on a page.
    <div className="measured">
      <div className="grid grid-cols-1 items-start gap-x-4 gap-y-1 @xs:grid-cols-[104px_minmax(0,1fr)]">
        <div className="pt-1.5 text-[13px] text-ink">{name}</div>
        <div className="min-w-0">
          {children}
          {hint !== undefined && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

/** The small head of a part of the page, with what the part says of
 * itself beside it where it holds nothing else. */
export function PartHead({ word, children }: { word: string; children?: ReactNode }): ReactNode {
  return (
    <div className="mt-1 border-t pt-3 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
      {word}
      {children !== undefined && (
        <span className="ml-2 font-normal tracking-normal normal-case">{children}</span>
      )}
    </div>
  );
}

/** No file waits for a source that is read alone. */
const NO_FILES: WaitingFile[] = [];

/** A label's entries, each as the chip a writer adds it as: a link
 * where it leads somewhere, and a file's opening its file. */
function Entries({
  entries,
  planeAgents,
  standingOf,
  onOpen,
  digest,
}: {
  entries: string[];
  planeAgents: PlaneAgents;
  standingOf: (entry: string) => FileStanding | undefined;
  onOpen: (entry: string) => void;
  /** The package the source was read from: a thing's picture is asked with it. */
  digest: string | undefined;
}): ReactNode {
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1.5">
      {entries.map((entry) => (
        <Chip
          key={entry}
          entry={entry}
          digest={digest}
          lead={entryLead(entry, (id) => planeAgents.byId.has(id))}
          onOpen={
            standingOf(entry) === undefined
              ? undefined
              : () => {
                  onOpen(entry);
                }
          }
        />
      ))}
    </div>
  );
}

/**
 * A source read alone, in its parts. It shows what the source states
 * and no more: a label the source lacks has no row, and a source with
 * no Tests section has no tests part.
 */
export function SourceParts({
  text,
  planeAgents,
  agentId,
  digest,
  within = false,
}: {
  text: string;
  planeAgents: PlaneAgents;
  agentId: string;
  /** The package the source is read from, which carries the files it names. */
  digest: string | undefined;
  /** The source stands inside another page's flow, a notebook's cell: it is as tall as it is, on that page's ground. */
  within?: boolean;
}): ReactNode {
  const labels = useMemo(() => scanSource(text), [text]);
  // The files the source names are the package's own: each is opened from its chip.
  const standings = useFileStandings(text, agentId, NO_FILES, digest);
  const [opened, setOpened] = useState<{ scope: Scope; entry: string } | undefined>(undefined);
  const entriesFor = (
    scope: Scope,
  ): Pick<Parameters<typeof Entries>[0], 'standingOf' | 'onOpen'> => ({
    standingOf: (entry) =>
      standings.find((one) => one.named.scope === scope && one.named.entry === entry),
    onOpen: (entry) => {
      setOpened({ scope, entry });
    },
  });
  const agent = useMemo(() => sectionText(text, 'source'), [text]);
  const tests = useMemo(() => sectionText(text, 'tests'), [text]);
  const type = typeOf(labels);
  const testsUses = labels.tests?.uses ?? [];
  const testsMocks = labels.tests?.mocks ?? [];
  const copyright = [...labels.head.copyright, ...(labels.tests?.copyright ?? [])].join(', ');
  const license = [...labels.head.license, ...(labels.tests?.license ?? [])].join(', ');
  const tested = testsUses.length > 0 || testsMocks.length > 0 || tests.trim() !== '';
  return (
    <div className={within ? undefined : 'h-full overflow-y-auto bg-surface'}>
      <div className={cx('flex w-full flex-col gap-3', !within && 'px-6 pt-5 pb-6')}>
        <Row name="Type">
          <div className="flex h-8 items-center text-[13px] text-ink">
            <TypeWord type={type} size={14} className="gap-2" />
          </div>
        </Row>
        {labels.head.uses.length > 0 && (
          <Row name="Uses">
            <Entries
              digest={digest}
              entries={labels.head.uses}
              planeAgents={planeAgents}
              {...entriesFor('source')}
            />
          </Row>
        )}
        {labels.head.implements.length > 0 && (
          <Row name="Implements">
            <Entries
              digest={digest}
              entries={labels.head.implements}
              planeAgents={planeAgents}
              {...entriesFor('source')}
            />
          </Row>
        )}
        {agent.trim() !== '' && (
          <div className="mt-1">
            <MarkdownBox text={agent} label={`What ${agentId} does`} />
          </div>
        )}
        {tested && (
          <>
            <PartHead word="Tests" />
            {testsUses.length > 0 && (
              <Row name="Uses">
                <Entries
                  entries={testsUses}
                  planeAgents={planeAgents}
                  digest={digest}
                  {...entriesFor('tests')}
                />
              </Row>
            )}
            {testsMocks.length > 0 && (
              <Row name="Mocks">
                <Entries
                  entries={testsMocks}
                  planeAgents={planeAgents}
                  digest={digest}
                  {...entriesFor('tests')}
                />
              </Row>
            )}
            {tests.trim() !== '' && (
              <MarkdownBox text={tests} label={`What the tests of ${agentId} cannot know`} />
            )}
          </>
        )}
        {(copyright !== '' || license !== '') && (
          <>
            <PartHead word="License" />
            <p className="text-[13px] text-ink-secondary">
              {copyright !== '' && <>Copyright {copyright}</>}
              {copyright !== '' && license !== '' && <span className="mx-2 text-ink-muted">·</span>}
              {license !== '' && <span className="mono text-xs">{license}</span>}
            </p>
          </>
        )}
      </div>
      {/* Read alone, a file is read and downloaded: nothing of it is changed from here. */}
      <FileSheet
        line={
          opened === undefined
            ? undefined
            : standings.find(
                (one) => one.named.scope === opened.scope && one.named.entry === opened.entry,
              )
        }
        digest={digest}
        onClose={() => {
          setOpened(undefined);
        }}
      />
    </div>
  );
}
