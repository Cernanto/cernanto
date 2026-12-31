// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { NotebookCell } from '@cernanto/package-format/browser';
import { storyMismatch } from '@cernanto/package-format/browser';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { ReactNode } from 'react';

import { TESTS_FOLDER } from '../../app/search.js';
import { embedded } from '../../api/connection.js';
import { wordsOf } from '../../api/plane.js';
import { usePackageFile } from '../../api/queries.js';
import { AgentLink } from '../../components/agent-links.js';
import { Code, languageOfFile } from '../../components/code.js';
import { Avatar, Button, cx, Quiet } from '../../components/ui.js';
import { usePlaneAgents } from '../../model/plane-agents.js';
import { functionCards } from '../../model/contract.js';
import { cloneLeft } from '../../model/git.js';
import type { Attempt } from '../../model/notebook.js';
import { filesUnder, SOURCE, usePackage } from '../../model/package.js';
import { goToNamespace, NAMESPACE } from '../../state/namespace.js';
import type { CellView, CloneShown, DeployShown, ReadShown } from '../../state/notebook-run.js';
import { FunctionReading } from '../agent/contract/tab.js';
import { CompileArea } from '../agent/source/compile.js';
import { SourceParts } from '../agent/source/parts.js';
import { CopyButton } from '../agent/trace/body.js';
import { CallStory } from './story.js';

const NotebookListing = lazy(() => import('./listing.js'));
const NotebookMap = lazy(() => import('./map.js'));

// WHAT A CELL SHOWS UNDER ITS COMMAND, IN TWO VERSIONS. The drawn one is
// the view the UI has for that thing on the agent's own screen, the
// same code as that screen's: a call is its conversation as the Trace
// tab draws one, a source is the Source tab's parts, a contract is the
// Contract tab's functions. The raw one is the text behind the drawing,
// a call's answer as JSON or a source's own file, folded under it and
// opened at a press. A thing that is its own raw text, a package's
// code, is drawn once.

const CODE_FOLDER = 'code/';

/** The box an output stands in: the ground a package's code is read on, so that what a cell answered stands apart from the sheet. */
function Boxed({ children }: { children: ReactNode }): ReactNode {
  return <div className="rounded-[2px] border border-line bg-sunken px-3 py-2">{children}</div>;
}

/** A value as JSON on lines of its own; a text as it is. */
function rawOf(value: unknown): string {
  if (typeof value === 'string') return value;
  return value === undefined ? '' : JSON.stringify(value, null, 2);
}

/**
 * The raw version of an output, folded under the drawn one: the text
 * behind the drawing, shown at a press. It is written out only once it
 * is opened.
 */
export function Raw({ text }: { text: () => string }): ReactNode {
  const [open, setOpen] = useState(false);
  if (embedded) return null;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(!open);
        }}
        className="flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        Raw
      </button>
      {open && (
        <div className="relative">
          <pre className="mono mt-1 overflow-x-auto rounded-[2px] border border-line bg-sunken py-2 pl-3 pr-9 text-xs leading-[17px] break-words whitespace-pre-wrap text-ink">
            {text()}
          </pre>
          <CopyButton
            text={text}
            label="Copy raw output"
            className="absolute top-1 right-1 bg-sunken"
          />
        </div>
      )}
    </div>
  );
}

/** The raw version of a call's answer: the value as JSON. */
export function RawAnswer({ value }: { value: unknown }): ReactNode {
  return <Raw text={() => rawOf(value)} />;
}

/** A small heading over a part of a result. */
function Over({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="mb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
      {children}
    </div>
  );
}

function AgentWord({ id }: { id: string }): ReactNode {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 align-middle">
      <Avatar agentId={id} size={18} />
      <span className="mono text-xs">
        <AgentLink id={id} />
      </span>
    </span>
  );
}

/**
 * What a clone cell left: the namespace the repository was brought
 * into, each line the act told, a line for each agent and each
 * notebook, and the way into that namespace once the act ended. Where
 * the act did not end well, the way leads to that namespace's Git
 * screen, where a login is given and an act is made again.
 */
function CloneResult({ clone, ended }: { clone: CloneShown; ended: boolean }): ReactNode {
  const elsewhere = clone.namespace !== NAMESPACE;
  // What the clone did not bring, each told with its reason on a line above.
  const left = clone.result === undefined ? 0 : cloneLeft(clone.result);
  const where = elsewhere ? `the namespace ${clone.namespace}` : 'this namespace';
  return (
    <div className="flex flex-col gap-1 text-[13px] text-ink-secondary">
      <span>
        {clone.made
          ? `Created namespace ${clone.namespace}.`
          : `Namespace ${clone.namespace} already existed.`}
      </span>
      {clone.lines.map((line, index) => (
        <span key={`${String(index)} ${line}`} className="mono text-xs text-ink">
          {line}
        </span>
      ))}
      {clone.result !== undefined && (
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <span>
            {left === 0
              ? `Cloned the repository into ${where}, including its agents and notebooks.`
              : `Cloned the repository into ${where}. Skipped ${String(left)} ${left === 1 ? 'entry' : 'entries'}. See the details above or open Git in that namespace.`}
          </span>
          {elsewhere && (
            <Button
              small
              look="main"
              onClick={() => {
                goToNamespace(clone.namespace, '#/notebooks');
              }}
            >
              Open the namespace {clone.namespace}
            </Button>
          )}
        </span>
      )}
      {clone.result === undefined && ended && (
        <span className="mt-1">
          <Button
            small
            onClick={() => {
              goToNamespace(clone.namespace, '#/git');
            }}
          >
            Open the Git screen of {clone.namespace}
          </Button>
        </span>
      )}
    </div>
  );
}

/** What a deploy cell left: which agents ran already, which were landed and in which version, and the plane's warnings. */
function DeployResult({ deploy }: { deploy: DeployShown }): ReactNode {
  return (
    <ul className="flex flex-col gap-1 text-[13px] text-ink-secondary">
      {deploy.ran.map((one) => (
        <li key={`ran ${one.agentId}`} className="flex flex-wrap items-center gap-x-2">
          <AgentWord id={one.agentId} />
          <span>
            runs already{one.version === undefined ? '' : `, version ${String(one.version)}`}: left
            as it is
          </span>
        </li>
      ))}
      {deploy.landed.map((one) => (
        <li key={`landed ${one.agentId}`} className="flex flex-wrap items-center gap-x-2">
          <AgentWord id={one.agentId} />
          <span>installed from the registry, {one.version}</span>
        </li>
      ))}
      {deploy.resolved.map((one) => (
        <li key={`resolved ${one.agentId}`} className="flex flex-wrap items-center gap-x-2">
          <AgentWord id={one.agentId} />
          <span>
            came with it, {one.version}
            {one.neededBy === undefined ? '' : `: ${one.neededBy} uses it`}
          </span>
        </li>
      ))}
      {deploy.warnings.map((warning, index) => (
        <li key={`warning ${String(index)}`} className="text-ink">
          {warning}
        </li>
      ))}
    </ul>
  );
}

/** One file of a package, highlighted, among the files of its folder. */
function PackageFiles({ digest, files }: { digest: string; files: string[] }): ReactNode {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const name = chosen !== undefined && files.includes(chosen) ? chosen : files[0];
  const file = usePackageFile(digest, name);
  if (name === undefined) return <Quiet>This file isn't in the package.</Quiet>;
  return (
    <div className="flex flex-col gap-1.5">
      {files.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {files.map((one) => (
            <button
              key={one}
              type="button"
              aria-current={one === name}
              onClick={() => {
                setChosen(one);
              }}
              className={cx(
                'mono rounded-sm px-1.5 py-0.5 text-[11px]',
                one === name
                  ? 'bg-chosen text-ink'
                  : 'text-ink-muted hover:bg-hover hover:text-ink',
              )}
            >
              {one}
            </button>
          ))}
        </div>
      )}
      {file.isPending && <Quiet>Reading {name}…</Quiet>}
      {file.isError && <Quiet>{wordsOf(file.error)}</Quiet>}
      {file.data !== undefined && (
        <div className="nb-code relative overflow-hidden rounded-[2px] border">
          <CopyButton
            text={file.data}
            label="Copy file"
            className="absolute right-1 top-1 z-10 bg-surface"
          />
          <Code
            key={`${digest} ${name}`}
            text={file.data}
            language={languageOfFile(name)}
            label={name}
          />
        </div>
      )}
    </div>
  );
}

/** What a cell that shows an agent's package draws: its source, its contract, its code or its tests. */
export function ReadResult({
  kind,
  read,
}: {
  kind: 'source' | 'compiled' | 'tests';
  read: ReadShown;
}): ReactNode {
  const digest = read.entry.digest;
  const planeAgents = usePlaneAgents();
  const pack = usePackage(digest);
  const source = usePackageFile(digest, kind === 'source' ? SOURCE : undefined);
  if (kind === 'source') {
    if (source.isPending) return <Quiet>Reading the source…</Quiet>;
    if (source.isError) return <Quiet>{wordsOf(source.error)}</Quiet>;
    const text = source.data;
    return (
      <div className="flex flex-col gap-2">
        <SourceParts
          text={text}
          planeAgents={planeAgents}
          agentId={read.agent}
          digest={digest}
          within
        />
        <Raw text={() => text} />
      </div>
    );
  }
  if (pack.loading) return <Quiet>Reading the package…</Quiet>;
  const folder = kind === 'tests' ? TESTS_FOLDER : CODE_FOLDER;
  const files = filesUnder(pack.manifest, folder);
  if (files.length === 0) {
    return (
      <Quiet>
        {kind === 'tests' ? 'This package contains no tests.' : 'This package contains no code.'}
      </Quiet>
    );
  }
  return <PackageFiles digest={digest} files={files} />;
}

/** A value as one line of a setting's list writes it. */
function settingWords(value: unknown): string {
  if (value === null || value === undefined) return 'not set';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** What a call's answer is compared with: the text the file shows under its command. */
function ShouldShow({ shown, result }: { shown: string; result: unknown }): ReactNode {
  // A value that is nothing prints as no text.
  const printed =
    typeof result === 'string' ? result : result === undefined ? '' : JSON.stringify(result);
  // The kit's check words a difference for a walkthrough's own file.
  const differs = storyMismatch(printed, shown)?.replace('the README shows', 'the notebook shows');
  return (
    <div>
      <Over>Should show</Over>
      <pre className="mono overflow-x-auto text-xs leading-relaxed whitespace-pre-wrap text-ink-muted">
        {shown}
      </pre>
      {differs !== undefined && (
        <p className="mt-1 text-xs text-ink">The answer differs: {differs}.</p>
      )}
    </div>
  );
}

/**
 * What a cell shows under its command, by what its command asked for:
 * a call's conversation, what a deploy left, an agent's source,
 * contract, code or tests, its settings, a trace. Each is the drawn
 * version, with its raw text folded under it. Nothing where the cell
 * has none of them.
 */
export function CellRest({
  cell,
  planeAgents,
  addCall,
  attempt,
  view,
}: {
  cell: NotebookCell | undefined;
  planeAgents: ReturnType<typeof usePlaneAgents>;
  addCall?: ((agent: string, fn: string) => void) | undefined;
  attempt: Attempt | undefined;
  view: CellView | undefined;
}): ReactNode {
  const parts: ReactNode[] = [];
  if (view?.contract) {
    const { agentId, functions, contract, type } = view.contract;
    const cards = contract
      ? functionCards(contract, type === 'interface' ? undefined : functions)
      : [];
    parts.push(
      <div key="contract" className="flex flex-col gap-2">
        {cards.length ? (
          <Boxed>
            {cards.map((card) => (
              <FunctionReading key={card.name} card={card} agentId={agentId} />
            ))}
          </Boxed>
        ) : (
          <Quiet>This contract declares no functions.</Quiet>
        )}
        {contract !== undefined && <Raw text={() => contract} />}
      </div>,
    );
  }
  if (view?.ls)
    parts.push(
      <Suspense key={attempt?.id} fallback={<Quiet>Reading agents…</Quiet>}>
        <NotebookListing selection={view.ls} planeAgents={planeAgents} />
      </Suspense>,
    );
  if (view?.map)
    parts.push(
      <Suspense key={attempt?.id} fallback={<Quiet>Opening the Map…</Quiet>}>
        <NotebookMap selection={view.map} addCall={addCall} />
      </Suspense>,
    );
  if (view?.compile)
    parts.push(<CompileArea key={view.compile.compileId} run={view.compile} embedded />);
  const call = view?.call;
  if (call !== undefined) {
    // The call as the Trace tab draws one: who asked what, what it asked of others, and what it answered.
    if (call.conversation.messages.length > 0) {
      parts.push(
        <Boxed key="story">
          <CallStory conversation={call.conversation} ownCall={attempt?.callId} />
        </Boxed>,
      );
    }
    if (call.answered && cell?.shown !== undefined) {
      parts.push(<ShouldShow key="shown" shown={cell.shown} result={call.result} />);
    }
    if (call.answered) parts.push(<RawAnswer key="raw" value={call.result} />);
  }
  const clone = view?.clone;
  if (clone !== undefined) {
    const ended =
      attempt !== undefined &&
      (attempt.state === 'failed' || attempt.state === 'refused' || attempt.state === 'unknown');
    parts.push(
      <Boxed key="clone">
        <CloneResult clone={clone} ended={ended} />
      </Boxed>,
    );
    if (clone.result !== undefined) {
      parts.push(<Raw key="clone raw" text={() => rawOf(clone.result)} />);
    }
  }
  const crash = view?.crash;
  if (crash !== undefined) {
    parts.push(
      <Boxed key="crash">
        <p>
          <strong>{crash.agentId}</strong> crashed. A new process is ready on version{' '}
          {crash.version} (copy {crash.copy}, {crash.elapsedMs} ms).
        </p>
      </Boxed>,
    );
    parts.push(<Raw key="crash raw" text={() => rawOf(crash)} />);
  }
  const deploy = view?.deploy;
  if (deploy !== undefined) {
    parts.push(
      <Boxed key="deploy">
        <DeployResult deploy={deploy} />
      </Boxed>,
    );
    parts.push(<Raw key="deploy raw" text={() => rawOf(deploy)} />);
  }
  if (
    view?.read !== undefined &&
    (attempt?.kind === 'source' || attempt?.kind === 'compiled' || attempt?.kind === 'tests')
  ) {
    parts.push(<ReadResult key="read" kind={attempt.kind} read={view.read} />);
  }
  const config = view?.config;
  if (config !== undefined) {
    const settings =
      config.setting !== undefined
        ? [[config.setting, config.value] as const]
        : Object.entries(config.settings ?? {});
    parts.push(
      <Boxed key="config">
        <div className="text-[13px]">
          {settings.length === 0 ? (
            <span className="text-ink-muted">Nothing is set for {config.agent}.</span>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {settings.map(([name, value]) => (
                <li key={name} className="mono text-xs">
                  <span className="text-ink-secondary">{name}</span>
                  <span className="text-ink-muted"> = </span>
                  <span className="break-words text-ink">{settingWords(value)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Boxed>,
    );
    if (settings.length > 0) {
      parts.push(<Raw key="config raw" text={() => rawOf(Object.fromEntries(settings))} />);
    }
  }
  const trace = view?.trace;
  if (trace !== undefined && trace.conversation.messages.length > 0) {
    const conversation = trace.conversation;
    parts.push(
      <Boxed key="trace">
        <CallStory conversation={conversation} ownCall={undefined} />
      </Boxed>,
    );
    // The raw of a conversation is the records the plane keeps of it, one for each message.
    parts.push(
      <Raw
        key="trace raw"
        text={() => rawOf(conversation.messages.map((message) => message.record))}
      />,
    );
  }
  if (parts.length === 0) return null;
  return <div className="flex flex-col gap-2">{parts}</div>;
}
