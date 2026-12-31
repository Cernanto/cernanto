// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { ChevronDown, ChevronRight, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { WithAgents } from '../../components/agent-links.js';
import { Markdown } from '../../components/markdown.js';
import { Button, cx, Moment } from '../../components/ui.js';
import {
  aboutWords,
  modeWord,
  readTurn,
  shownSteps,
  workedFor,
  workingFor,
  workWord,
} from '../../model/vibe.js';
import type {
  CommandAct,
  FileAct,
  PlanItem,
  Refusal,
  TurnItem,
  WorkGroup,
  WorkStep,
} from '../../model/vibe.js';
import { leaveTurn, readTurnLines, stopTurn } from '../../state/vibe.js';
import type { VibeTurn } from '../../state/vibe.js';

// A turn, drawn: the reader's message, and under it what the coding
// assistant did. A turn is three kinds of thing and no fourth: the
// work, which folds under one line that counts it; the acts, which
// never fold; and the answer, which stands whole.

/** How many lines of a command, and of a response, show before the way to the rest. */
const CUT = 10;

/** The way to the rest of what was cut, and back. */
function More({ all, onAll }: { all: boolean; onAll: (all: boolean) => void }): ReactNode {
  return (
    <button
      type="button"
      className="mt-0.5 text-xs font-medium text-accent-text hover:underline"
      onClick={() => {
        onAll(!all);
      }}
    >
      {all ? 'Show less' : 'Show more'}
    </button>
  );
}

/** A line's stamp, the time since the turn began: shown where every step is. */
function Stamp({ at }: { at: string | undefined }): ReactNode {
  if (at === undefined) return null;
  return <span className="figures shrink-0 text-[11px] text-ink-muted select-none">{at}</span>;
}

/** What a command printed, in the form the command gave it. */
function Lines({ lines, agents }: { lines: string[]; agents: ReadonlySet<string> }): ReactNode {
  if (lines.length === 0) return null;
  return (
    <pre className="mono mt-0.5 overflow-x-auto text-[12px] leading-[1.5] break-words whitespace-pre-wrap text-ink-secondary">
      {lines.map((line, index) => (
        <div key={index}>{line === '' ? ' ' : <WithAgents text={line} agents={agents} />}</div>
      ))}
    </pre>
  );
}

/** What a command printed, cut after ten lines with the way to the rest. */
function Printed({
  lines,
  agents,
  whole,
}: {
  lines: string[];
  agents: ReadonlySet<string>;
  whole: boolean;
}): ReactNode {
  const [all, setAll] = useState(false);
  if (lines.length === 0) return null;
  return (
    <div className="min-w-0">
      <Lines lines={whole || all ? lines : lines.slice(0, CUT)} agents={agents} />
      {!whole && lines.length > CUT && <More all={all} onAll={setAll} />}
    </div>
  );
}

/** A command as it ran: the shell's sign and the command, in the cli's
 * own letters. */
function CommandLine({
  lines,
  agents,
  children,
}: {
  lines: string[];
  agents: ReadonlySet<string>;
  children?: ReactNode;
}): ReactNode {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <pre className="mono min-w-0 flex-1 text-[12.5px] leading-[1.5] break-words whitespace-pre-wrap text-ink">
        {lines.map((line, index) => (
          <div key={index}>
            {index === 0 && <span className="text-ink-muted select-none">$ </span>}
            {line === '' ? ' ' : <WithAgents text={line} agents={agents} />}
          </div>
        ))}
      </pre>
      {children}
    </div>
  );
}

/** An act of the shell: the command as it ran, and under it what it
 * printed. A long command and a long response are cut by one way to the
 * rest of both. */
function Command({
  act,
  agents,
  whole,
  working,
}: {
  act: CommandAct;
  agents: ReadonlySet<string>;
  whole: boolean;
  working: boolean;
}): ReactNode {
  const [all, setAll] = useState(false);
  const open = whole || all;
  const failed = act.exit !== undefined && act.exit !== '0';
  const command = act.command.split('\n');
  const cut = command.length > CUT || act.output.length > CUT;
  return (
    <div className="min-w-0 py-1">
      <CommandLine lines={open ? command : command.slice(0, CUT)} agents={agents}>
        {whole && <Stamp at={act.at} />}
        {whole && act.took !== undefined && (
          <span className="figures shrink-0 text-[11px] text-ink-muted">{act.took}</span>
        )}
        {act.exit === undefined &&
          (working ? (
            <span className="ring mt-1 shrink-0" aria-label="Running" />
          ) : (
            <span className="shrink-0 text-xs text-ink-muted">Did not end</span>
          ))}
        {failed && <span className="shrink-0 text-xs font-semibold text-bad">exit {act.exit}</span>}
      </CommandLine>
      {act.elsewhere && (
        <div className="text-xs text-bad">
          This command ran without a flag for this platform. It used the current CLI context.
        </div>
      )}
      <Lines lines={open ? act.output : act.output.slice(0, CUT)} agents={agents} />
      {!whole && cut && <More all={all} onAll={setAll} />}
    </div>
  );
}

function FileChange({ act, whole }: { act: FileAct; whole: boolean }): ReactNode {
  const [open, setOpen] = useState(false);
  const shown = whole || open;
  return (
    <div className="min-w-0 py-1">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="mono min-w-0 truncate text-[12.5px] text-ink" title={act.path}>
          {act.path}
        </span>
        {act.added !== undefined && act.removed !== undefined ? (
          <span className="figures shrink-0 text-xs">
            <span className="text-good">+{act.added}</span>{' '}
            <span className="text-bad">-{act.removed}</span>
          </span>
        ) : (
          <span className="shrink-0 text-xs text-ink-muted">{act.verb}</span>
        )}
        <span className="flex-1" />
        {whole && <Stamp at={act.at} />}
        {act.diff.length > 0 && !whole && (
          <button
            type="button"
            aria-expanded={open}
            className="shrink-0 text-xs font-medium text-accent-text hover:underline"
            onClick={() => {
              setOpen(!open);
            }}
          >
            Diff
          </button>
        )}
      </div>
      {shown && act.diff.length > 0 && (
        <pre className="mono mt-1 overflow-x-auto rounded-md border bg-sunken px-2 py-1.5 text-[12px] leading-[1.5]">
          {act.diff.map((line, index) => (
            <div
              key={index}
              className={cx(
                'break-words whitespace-pre-wrap',
                line.startsWith('+')
                  ? 'text-good'
                  : line.startsWith('-')
                    ? 'text-bad'
                    : line.startsWith('@@')
                      ? 'text-ink-muted'
                      : 'text-ink-secondary',
              )}
            >
              {line === '' ? ' ' : line}
            </div>
          ))}
        </pre>
      )}
    </div>
  );
}

function Refused({
  act,
  agents,
  whole,
}: {
  act: Refusal;
  agents: ReadonlySet<string>;
  whole: boolean;
}): ReactNode {
  const command = act.what.startsWith('$ ') ? act.what.slice(2) : undefined;
  const marks = (
    <>
      {whole && <Stamp at={act.at} />}
      <span className="shrink-0 text-xs font-semibold text-bad">Refused</span>
    </>
  );
  return (
    <div className="min-w-0 py-1">
      {command === undefined ? (
        <div className="flex min-w-0 items-start gap-2">
          <span className="mono min-w-0 flex-1 text-[12.5px] break-words text-ink">{act.what}</span>
          {marks}
        </div>
      ) : (
        <CommandLine lines={command.split('\n')} agents={agents}>
          {marks}
        </CommandLine>
      )}
      {act.reason !== '' && <div className="text-[13px] text-ink-secondary">{act.reason}</div>}
    </div>
  );
}

function Step({
  step,
  agents,
  whole,
}: {
  step: WorkStep;
  agents: ReadonlySet<string>;
  whole: boolean;
}): ReactNode {
  const stamp = whole ? <Stamp at={step.at} /> : null;
  if (step.kind === 'said' || step.kind === 'thought') {
    return (
      <div className="flex min-w-0 items-start gap-2 py-0.5">
        <div
          className={cx(
            'min-w-0 flex-1 text-[13px] whitespace-pre-wrap',
            step.kind === 'said' ? 'text-ink-secondary' : 'text-ink-muted',
          )}
        >
          {step.text}
        </div>
        {stamp}
      </div>
    );
  }
  return (
    <div className="min-w-0 py-0.5">
      <div className="flex min-w-0 items-start gap-2">
        <div
          className={cx(
            'mono min-w-0 flex-1 text-[12px] break-words whitespace-pre-wrap',
            step.kind === 'failed'
              ? 'text-bad'
              : step.quiet === true
                ? 'text-ink-muted'
                : 'text-ink-secondary',
          )}
        >
          <WithAgents text={step.text} agents={agents} />
        </div>
        {stamp}
      </div>
      {step.output !== undefined && <Printed lines={step.output} agents={agents} whole={whole} />}
    </div>
  );
}

/** The work between two acts, under one line that counts it. The line
 * of the group at work says the one thing it is doing now. */
function Work({
  work,
  agents,
  whole,
  now,
}: {
  work: WorkGroup;
  agents: ReadonlySet<string>;
  whole: boolean;
  /** What it is doing now, for the group at work. */
  now: string | undefined;
}): ReactNode {
  const [chosen, setChosen] = useState<boolean | undefined>(undefined);
  const steps = shownSteps(work, whole);
  // A group of nothing but how the turn fared shows where every step does.
  if (steps.length === 0 && now === undefined) return null;
  // A group that holds a failure stands open until the reader closes it.
  const open = whole || (chosen ?? work.attention);
  return (
    <div className="min-w-0 py-0.5">
      <button
        type="button"
        aria-expanded={open}
        disabled={whole}
        className="-ml-[3px] flex max-w-full min-w-0 items-center gap-1 text-left text-[13px] text-ink-muted hover:text-ink disabled:hover:text-ink-muted"
        onClick={() => {
          setChosen(!open);
        }}
      >
        {open ? (
          <ChevronDown size={13} className="shrink-0" />
        ) : (
          <ChevronRight size={13} className="shrink-0" />
        )}
        <span className={cx('min-w-0 truncate', now !== undefined && 'mono text-[12px]')}>
          {now ?? workWord(work)}
        </span>
      </button>
      {open && steps.length > 0 && (
        <div className="ml-[5px] border-l pl-3">
          {steps.map((step, index) => (
            <Step key={index} step={step} agents={agents} whole={whole} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The plan as the coding assistant last wrote it, ticking while it works. */
function Plan({ plan }: { plan: PlanItem[] }): ReactNode {
  return (
    <ul className="py-1 text-[13px]">
      {plan.map((item, index) => (
        <li key={index} className="flex items-baseline gap-2">
          <span className="mono shrink-0 text-[12px] text-ink-muted" aria-hidden="true">
            {item.state === 'done' ? '[x]' : item.state === 'active' ? '[-]' : '[ ]'}
          </span>
          <span
            className={cx(
              item.state === 'done' && 'text-ink-muted line-through',
              item.state === 'active' && 'font-semibold text-ink',
              item.state === 'pending' && 'text-ink-secondary',
            )}
          >
            {item.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Item({
  item,
  agents,
  whole,
  working,
  now,
}: {
  item: TurnItem;
  agents: ReadonlySet<string>;
  whole: boolean;
  working: boolean;
  now: string | undefined;
}): ReactNode {
  switch (item.kind) {
    case 'work':
      return <Work work={item} agents={agents} whole={whole} now={now} />;
    case 'command':
      return <Command act={item} agents={agents} whole={whole} working={working} />;
    case 'file':
      return <FileChange act={item} whole={whole} />;
    case 'refused':
      return <Refused act={item} agents={agents} whole={whole} />;
    case 'tool':
      return (
        <div className="flex min-w-0 items-start gap-2 py-1">
          <div className="mono min-w-0 flex-1 text-[12.5px] break-words text-ink">{item.text}</div>
          {whole && <Stamp at={item.at} />}
        </div>
      );
  }
}

/** The turn's own lines, as they were told: shown where every step is. */
function Own({ lines }: { lines: string[] }): ReactNode {
  if (lines.length === 0) return null;
  return (
    <pre className="mono py-0.5 text-[11.5px] leading-[1.5] break-words whitespace-pre-wrap text-ink-muted">
      {lines.join('\n')}
    </pre>
  );
}

/** A clock that turns once a second while something works. */
function useTick(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [active]);
  return now;
}

/** The words of how a draft was left out of the coding assistant's folder. */
function leftWords(left: string, why: string | undefined): string {
  if (left === 'behind') {
    return why ?? 'the agent was redeployed after you created the draft';
  }
  return why ?? 'the folder cannot hold it';
}

/**
 * What the turn's folder and its result tell the reader, under the
 * message: the drafts and the agents that were not in the folder, what
 * the turn left that no agent can be read from, the drafts that both
 * changed, and a stop that has not ended, with the offer to leave it.
 */
function Folder({ turn, working }: { turn: VibeTurn; working: boolean }): ReactNode {
  const fill = turn.fill;
  const result = turn.result;
  // A turn is left once its coding assistant may run: a stop before that ends it here.
  const stopping = working && turn.state === 'working' && turn.stop === true && turn.left !== true;
  const unresolvedAfter =
    result?.drafts.filter(
      (one) =>
        one.outcome === 'unresolved' &&
        !(fill?.drafts ?? []).some((left) => left.agentId === one.agentId),
    ) ?? [];
  const stranded = turn.stranded === true && turn.left !== true && !working;
  const lacking = result?.lacking ?? [];
  const shown =
    turn.waits === true ||
    stopping ||
    stranded ||
    turn.left === true ||
    fill !== undefined ||
    (result !== undefined &&
      (unresolvedAfter.length > 0 ||
        result.unresolved.length > 0 ||
        result.beside.length > 0 ||
        lacking.length > 0 ||
        !result.kept ||
        !result.whole));
  if (!shown) return null;
  return (
    <div className="flex flex-col gap-1 py-1 text-[13px] text-ink-secondary">
      {turn.waits === true && (
        <p>Choose whether to apply the changes above before sending this message.</p>
      )}
      {fill !== undefined && fill.drafts.length > 0 && (
        <div>
          <p>Drafts not in the coding assistant&apos;s folder:</p>
          <ul className="list-disc pl-5">
            {fill.drafts.map((one) => (
              <li key={one.agentId}>
                <span className="mono text-xs">{one.agentId}</span>: {leftWords(one.left, one.why)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {fill !== undefined && fill.agents.length > 0 && (
        <div>
          <p>Agents not in the coding assistant&apos;s folder:</p>
          <ul className="list-disc pl-5">
            {fill.agents.map((one) => (
              <li key={one.agentId}>
                <span className="mono text-xs">{one.agentId}</span>: {one.why}
              </li>
            ))}
          </ul>
        </div>
      )}
      {unresolvedAfter.map((one) => (
        <p key={one.agentId}>
          <span className="mono text-xs">{one.agentId}</span> stays as you left it:{' '}
          {one.why ?? "the assistant couldn't identify it as an agent in the folder"}
        </p>
      ))}
      {result?.unresolved.map((one) => (
        <p key={one.path}>
          <span className="mono text-xs">{one.path}</span> is no agent: {one.why}
        </p>
      ))}
      {result?.beside.map((agentId) => (
        <p key={agentId}>
          The coding assistant changed <span className="mono text-xs">{agentId}</span> while you
          were editing it. Compare both versions on the agent's Source tab.
        </p>
      ))}
      {result !== undefined && !result.kept && (
        <p>The browser couldn't save all these changes. Copy them before closing this window.</p>
      )}
      {result !== undefined && !result.whole && (
        <p>
          The platform didn't report what happened to some drafts in this message. All affected
          drafts were kept.
        </p>
      )}
      {stopping && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            Waiting for the coding assistant to stop. You can leave this turn if it gets stuck. Its
            folder stays as it is, and your next message starts a new conversation.
          </span>
          <Button
            small
            onClick={() => {
              void leaveTurn(turn);
            }}
          >
            Leave this turn
          </Button>
        </div>
      )}
      {lacking.length > 0 && (
        <p>
          Some files couldn't be read, so {lacking.join(', ')} stayed as{' '}
          {lacking.length === 1 ? 'it was' : 'they were'}. Try applying the changes above again.
        </p>
      )}
      {stranded && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">
            This turn ended without a response. The platform still has its folder. Leave this turn
            to continue with a new conversation and keep the folder as it is.
          </span>
          <Button
            small
            onClick={() => {
              void leaveTurn(turn);
            }}
          >
            Leave this turn
          </Button>
        </div>
      )}
      {turn.left === true && (
        <p>You left this turn. Your next message will start a new conversation.</p>
      )}
    </div>
  );
}

/** How a turn stands, in its own line: working with the time so far,
 * then how long it worked, or that it stopped or failed. */
function Standing({ turn, working }: { turn: VibeTurn; working: boolean }): ReactNode {
  const now = useTick(working);
  const began = Date.parse(turn.at);
  if (working) {
    return (
      <span className="figures flex items-center gap-1.5 whitespace-nowrap">
        {turn.stop === true ? 'Stopping' : 'Working'} · {workingFor(now - began)}{' '}
        <span className="ring" />
      </span>
    );
  }
  if (turn.state === 'stopped') return <span className="font-semibold text-ink">Stopped</span>;
  if (turn.state === 'failed') return <span className="font-semibold text-bad">Failed</span>;
  if (turn.state === 'lost') {
    return (
      <span className="font-semibold text-ink">Status unknown. This turn may have continued.</span>
    );
  }
  const ended = turn.endedAt === undefined ? began : Date.parse(turn.endedAt);
  return <span className="figures whitespace-nowrap">Worked for {workedFor(ended - began)}</span>;
}

/**
 * One turn of the conversation: the reader's own message on the right,
 * and on the left, under the line that says how the turn stands, what
 * the coding assistant did and what it answered.
 */
export function Turn({
  turn,
  first,
  agents,
  whole,
  utc,
}: {
  turn: VibeTurn;
  /** Whether it is the conversation's first turn. */
  first: boolean;
  /** The ids of the plane's agents. */
  agents: ReadonlySet<string>;
  /** The reader's preference: every group open and every response whole. */
  whole: boolean;
  utc: boolean;
}): ReactNode {
  useEffect(() => {
    void readTurnLines(turn, utc);
    // The lines of a turn are asked for once, when it is first shown.
  }, [turn.id, turn.read, utc]); // eslint-disable-line react-hooks/exhaustive-deps
  const reading = useMemo(() => readTurn(turn.lines), [turn.lines]);
  const working = turn.state === 'sending' || turn.state === 'working';
  const about = aboutWords(turn.about);
  const answer = turn.text ?? reading.answer;
  const lastAt = reading.items.length - 1;
  // A deploy that was under way when the turn stopped goes on in the plane.
  const deployLeft =
    turn.state === 'stopped' &&
    reading.items.some(
      (item) =>
        item.kind === 'command' &&
        item.exit === undefined &&
        /\bcernanto deploy\b/.test(item.command),
    );
  const otherMode =
    reading.mode !== undefined && turn.asked !== undefined && reading.mode !== turn.asked
      ? reading.mode
      : undefined;
  return (
    <div className="arrive px-3 pt-3">
      <div className="flex flex-col items-end pl-8">
        <div className="max-w-full min-w-0 rounded-lg border-r-2 border-ink-muted bg-message-own/55 px-3 py-2 text-[14px] leading-[1.45] break-words whitespace-pre-wrap text-ink">
          {turn.message}
        </div>
        <div className="mt-0.5 flex max-w-full flex-wrap justify-end gap-x-2 text-xs text-ink-muted">
          {about !== '' && <span className="truncate">{about}</span>}
          {turn.files.length > 0 && <span className="truncate">{turn.files.join(', ')}</span>}
          <Moment at={turn.at} seconds />
        </div>
      </div>
      <div className="min-w-0 pt-2">
        {/* The answer's own line says how the turn stands; the pane's head says whose it is. */}
        <div className="flex min-h-7 items-center gap-2 text-xs text-ink-muted">
          <Standing turn={turn} working={working} />
          <span className="flex-1" />
          {working && turn.stop !== true && (
            <Button
              small
              onClick={() => {
                void stopTurn(turn);
              }}
            >
              <Square size={11} fill="currentColor" />
              Stop
            </Button>
          )}
        </div>
        {working && reading.wait !== undefined && (
          <div className="mono pb-0.5 text-[12px] break-words text-ink">{reading.wait}</div>
        )}
        {otherMode !== undefined && (
          <div className="text-xs text-bad">
            Running in {modeWord(otherMode)}. The requested mode ({modeWord(turn.asked ?? '')})
            isn't available for this account or model.
          </div>
        )}
        {/* A later turn that found no session to go on with: on a plane of
            several servers another one took it, or the plane's data went. */}
        {turn.began === true && !first && (
          <div className="pb-0.5 text-xs text-ink">
            A new conversation started here. The assistant doesn't have the earlier messages.
          </div>
        )}
        {whole && <Own lines={reading.head} />}
        {working && reading.plan.length > 0 && <Plan plan={reading.plan} />}
        {reading.items.map((item, index) => (
          <Item
            key={index}
            item={item}
            agents={agents}
            whole={whole}
            working={working}
            now={working && index === lastAt && item.kind === 'work' ? reading.now : undefined}
          />
        ))}
        {working && reading.now !== undefined && reading.items.at(-1)?.kind !== 'work' && (
          <div className="mono truncate py-0.5 text-[12px] text-ink-muted">{reading.now}</div>
        )}
        {deployLeft && (
          <div className="py-1 text-[13px] text-ink-secondary">
            The compile for this deployment is still running on the platform. Ask the assistant to
            cancel it, or cancel the compile call in{' '}
            <span className="mono text-xs">cernanto/compile</span>.
          </div>
        )}
        {answer !== '' && (
          <div className="pt-1.5 pb-1">
            <Markdown text={answer} agents={agents} className="text-[14px] leading-[1.5]" />
          </div>
        )}
        {turn.error !== undefined && turn.error !== '' && (
          <div className="py-1 text-[13px] break-words whitespace-pre-wrap text-bad">
            {turn.error}
          </div>
        )}
        <Folder turn={turn} working={working} />
        {whole && <Own lines={reading.foot} />}
      </div>
    </div>
  );
}
