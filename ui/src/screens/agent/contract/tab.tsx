// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQuery } from '@tanstack/react-query';
import { Terminal } from 'lucide-react';
import { useMemo } from 'react';
import type { ReactNode } from 'react';

import { usePlace } from '../../../app/place.js';
import { wordsOf } from '../../../api/plane.js';
import { contractQuery, usePackageFile } from '../../../api/queries.js';
import { Code } from '../../../components/code.js';
import { cx, IconButton, Quiet } from '../../../components/ui.js';
import { useFileView, ViewSwitch } from '../../../components/view-switch.js';
import { functionCards, typeWord } from '../../../model/contract.js';
import type { FunctionCard, PlainField } from '../../../model/contract.js';
import type { PlaneAgent } from '../../../model/plane-agents.js';
import {
  CONTRACT,
  packageOf,
  useVersionGone,
  useVersions,
  usePackage,
} from '../../../model/package.js';
import { cliCommand } from '../../../state/namespace.js';
import { copyText } from '../../../state/save.js';
import { FileBar } from '../code/file-bar.js';
import { VersionChoice, VersionGone } from '../code/version.js';
import { CopyButton } from '../trace/body.js';

/** The fields a function takes or answers, a line each. */
function FieldList({ fields, depth = 0 }: { fields: PlainField[]; depth?: number }): ReactNode {
  return (
    <ul className={cx('flex flex-col gap-1', depth > 0 && 'mt-1 border-l border-line pl-3')}>
      {fields.map((field) => {
        const nested =
          field.type.kind === 'fields'
            ? field.type.fields
            : field.type.kind === 'list' && field.type.of.kind === 'fields'
              ? field.type.of.fields
              : undefined;
        return (
          <li key={field.name} className="text-[13px]">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="mono text-ink">{field.name}</span>
              <span className="text-ink-secondary">
                {field.type.kind === 'list' && nested !== undefined
                  ? 'list of:'
                  : typeWord(field.type)}
              </span>
              {field.optional && <span className="text-xs text-ink-muted">optional</span>}
              {field.doc.length > 0 && (
                <span className="text-ink-muted">{field.doc.join(' ')}</span>
              )}
            </span>
            {nested !== undefined && <FieldList fields={nested} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

/** One function in plain words: what it does, what it takes and what
 * it answers, and the line that calls it. */
export function FunctionReading({
  card,
  agentId,
}: {
  card: FunctionCard;
  agentId: string;
}): ReactNode {
  const answers =
    card.answers.kind === 'fields'
      ? card.answers.fields
      : card.answers.kind === 'list' && card.answers.of.kind === 'fields'
        ? card.answers.of.fields
        : undefined;
  const line = cliCommand('call', `${agentId} ${card.name}`, agentId);
  return (
    // What it takes stands beside what it answers where the card has
    // room for both, by its own width.
    <section className="measured border-b py-5 last:border-b-0">
      <h3 className="text-[15px] font-semibold text-ink">
        {card.spoken}{' '}
        <span className="mono ml-1 text-xs font-normal text-ink-muted">{card.name}</span>
      </h3>
      {card.description.length > 0 && (
        <p className="mt-1 max-w-[70ch] text-[13px] whitespace-pre-wrap text-ink-secondary">
          {card.description.join('\n')}
        </p>
      )}
      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-3 @2xl:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Takes
          </div>
          {card.fields.length === 0 ? (
            <span className="text-[13px] text-ink-muted">Nothing.</span>
          ) : (
            <FieldList fields={card.fields} />
          )}
        </div>
        <div>
          <div className="mb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Answers
          </div>
          {answers === undefined ? (
            <span className="text-[13px] text-ink-secondary">{typeWord(card.answers)}</span>
          ) : (
            <FieldList fields={answers} />
          )}
          {card.returns.length > 0 && (
            <p className="mt-1 text-[13px] text-ink-muted">{card.returns.join(' ')}</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1">
        <code className="mono min-w-0 rounded-md bg-sunken px-2 py-1 text-xs break-words text-ink-secondary">
          {line}
          {card.fields.length > 0 && ` ${card.fields.map((field) => `${field.name}=…`).join(' ')}`}
        </code>
        <CopyButton text={line} label="Copy the command" />
      </div>
    </section>
  );
}

/** The Contract tab: what the agent offers to whoever calls it. Rendered,
 * it is each of its functions in plain words with what it takes and
 * what it answers, which is what `cernanto contract` answers and what
 * the send box is made from. Raw, it is the contract's own file, the
 * declarations a caller is compiled against, with the names of their
 * types and the examples of their comments, to copy or to save. A
 * switch the browser remembers chooses, as on the Source tab. */
export function ContractTab({ agent }: { agent: PlaneAgent }): ReactNode {
  const place = usePlace();
  const search = place.search;
  const [view, setView] = useFileView('contract.view');
  const versions = useVersions(agent.id);
  const gone = useVersionGone(agent.id, search.version);
  const digest = packageOf(agent, versions, search.version);
  const pack = usePackage(digest);
  const active = search.version === undefined;
  const current = useQuery({
    ...contractQuery(agent.id),
    enabled: active,
    select: (answer) => answer.contract ?? '',
  });
  const archived = usePackageFile(active ? undefined : digest, CONTRACT);
  const contract = active ? current : archived;
  const cards = useMemo(
    () =>
      contract.data === undefined ? [] : functionCards(contract.data, pack.manifest?.functions),
    [contract.data, pack.manifest],
  );
  const version =
    search.version === undefined
      ? (versions.find((entry) => entry.status === 'active') ?? versions[0])
      : versions.find((entry) => entry.version === search.version);

  if (gone && search.version !== undefined) {
    return (
      <VersionGone
        version={search.version}
        onCurrent={() => {
          place.patch({ version: undefined }, { replace: true });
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-5 py-2 text-xs text-ink-muted">
        {/* How a file is shown stands first in a tab's strip, the source's as the contract's: found in one place. */}
        <ViewSwitch view={view} onChoose={setView} label="Contract view" />
        <span className="min-w-0">
          See which functions you can call, the arguments they take and what they return.
        </span>
        <span className="flex-1" />
        {/* The cli's button stays beside the version, never on a line by itself. */}
        <div className="flex items-center gap-3">
          <VersionChoice
            versions={versions}
            chosen={version?.version}
            label="Choose which version's contract to view"
            onChoose={(version) => {
              place.patch({ version }, { replace: true });
            }}
          />
          <IconButton
            label={`Copy CLI command: ${cliCommand('contract', agent.id, agent.id)}`}
            onClick={() => {
              void copyText(cliCommand('contract', agent.id, agent.id));
            }}
          >
            <Terminal size={15} />
          </IconButton>
        </div>
      </div>
      {view === 'rendered' ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-6">
          <div className="w-full">
            {contract.isPending && <Quiet>Reading the contract…</Quiet>}
            {contract.isError && <Quiet>{wordsOf(contract.error)}</Quiet>}
            {contract.data !== undefined && cards.length === 0 && (
              <Quiet>This contract declares no functions.</Quiet>
            )}
            {cards.map((card) => (
              <FunctionReading key={card.name} card={card} agentId={agent.id} />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <FileBar name={CONTRACT} text={contract.data} />
          <div className="min-h-0 flex-1">
            {contract.isPending ? (
              <Quiet>Reading the contract…</Quiet>
            ) : contract.isError ? (
              <Quiet>{wordsOf(contract.error)}</Quiet>
            ) : (
              <Code key={digest} text={contract.data} language="typescript" label={CONTRACT} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
