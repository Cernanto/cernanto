// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, ChevronRight, NotebookPen } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { useAgents, useGitChanged, useGitToPull } from '../../api/queries.js';
import { AgentName, cx, ErrorLine, Quiet } from '../../components/ui.js';
import type { GitStatus } from '../../gateway/types.gen.js';
import {
  calmWords,
  CHANGE_GROUPS,
  changeBlocks,
  changesCount,
  changesStamp,
  changesToRead,
  diffCounts,
  diffRows,
  GROUP_WORDS,
} from '../../model/git.js';
import type { ChangeBlock, ChangePart, DiffRow } from '../../model/git.js';
import { ChangeCounts, ChangeSign } from './foot.js';

// The main area of the Git screen: every change at once, a block for
// each agent, in the order the list column has them. Nothing is chosen
// to see anything: a press on a line of the list brings its block up.

/** Which block the list asked for, and when: asked again, it comes up again. */
export interface Chosen {
  key: string;
  at: number;
}

/** How a word of a change is toned: what comes is green, what goes red. */
export function changeTone(word: string | undefined): string {
  if (word === 'new') return 'text-good';
  if (word === 'removed') return 'text-bad';
  return 'text-ink-muted';
}

/** How many lines of one diff are drawn before the rest is asked for. */
const LONG = 240;

/** One line of a diff: its two numbers, its sign and its text. Where a
 * part begins further down the file than the one before ended, a quiet
 * rule stands for the lines between: the numbers say which. */
function DiffLine({ row, first }: { row: DiffRow; first: boolean }): ReactNode {
  if (row.kind === 'part') {
    if (first) return null;
    return <div aria-hidden="true" className="my-1 border-t border-dashed" />;
  }
  if (row.kind === 'note') {
    return <div className="px-3 text-ink-muted italic">{row.text}</div>;
  }
  return (
    <div
      className={cx(
        'flex',
        row.kind === 'added' && 'bg-good/10',
        row.kind === 'removed' && 'bg-bad/10',
      )}
    >
      <span className="figures w-10 shrink-0 pr-2 text-right text-ink-muted select-none">
        {row.before ?? ''}
      </span>
      <span className="figures w-10 shrink-0 pr-2 text-right text-ink-muted select-none">
        {row.after ?? ''}
      </span>
      <span className="w-4 shrink-0 text-center text-ink-muted select-none">
        {row.kind === 'added' ? '+' : row.kind === 'removed' ? '-' : ''}
      </span>
      <span className="min-w-0 flex-1 pr-3 break-words whitespace-pre-wrap text-ink">
        {row.text}
      </span>
    </div>
  );
}

/** A diff, a line at a time. A long one shows its first lines, and the
 * rest at a press. */
function DiffLines({ rows }: { rows: DiffRow[] }): ReactNode {
  const [all, setAll] = useState(false);
  const shown = all || rows.length <= LONG ? rows : rows.slice(0, LONG);
  return (
    <div className="mono text-xs leading-5">
      {shown.map((row, index) => (
        <DiffLine key={index} row={row} first={index === 0} />
      ))}
      {shown.length < rows.length && (
        <button
          type="button"
          onClick={() => {
            setAll(true);
          }}
          className="w-full border-t px-3 py-1.5 text-left font-sans text-xs text-accent-text hover:bg-hover"
        >
          Show the other {rows.length - shown.length} lines
        </button>
      )}
    </div>
  );
}

/** A changed workspace path or the files an agent names. */
function FilesNamed({
  files,
  notebook = false,
}: {
  files: ChangePart['files'];
  notebook?: boolean;
}): ReactNode {
  if (files.length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5 border-t px-3 py-2 text-xs">
      <h4 className="pb-0.5 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
        {notebook ? 'Workspace file' : 'Files it names'}
      </h4>
      {files.map((file) => (
        <div key={file.path} className="flex gap-3">
          <span className="mono min-w-0 flex-1 truncate text-ink">{file.path}</span>
          <span className={cx('shrink-0', changeTone(file.change))}>{file.change}</span>
        </div>
      ))}
    </div>
  );
}

/** One agent's block: its name, its word, how many lines came and went,
 * and under them its change. */
function Block({
  block,
  chosen,
  loading,
  runs,
  anchor,
}: {
  block: ChangeBlock;
  chosen: boolean;
  loading: boolean;
  /** Whether the agent runs in the namespace: its name then opens it. */
  runs: boolean;
  anchor: (element: HTMLElement | null) => void;
}): ReactNode {
  const navigate = useNavigate();
  const workspaceFile = block.notebook === true && block.agentId.startsWith('file:');
  const [folded, setFolded] = useState(false);
  const parts = useMemo(
    () => block.parts.map((part) => ({ part, rows: diffRows(part.diff) })),
    [block.parts],
  );
  const counts = useMemo(() => diffCounts(parts.flatMap((one) => one.rows)), [parts]);
  return (
    <section
      ref={anchor}
      aria-label={block.agentId}
      className="mx-4 mb-3 scroll-mt-2 overflow-clip rounded-md border bg-surface"
    >
      <header
        className={cx(
          'sticky top-0 z-[1] flex min-h-9 items-center gap-2 bg-sunken px-2',
          chosen && 'shadow-[inset_3px_0_0_var(--color-accent)]',
          !folded && 'border-b',
        )}
      >
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={folded ? `Show ${block.agentId}` : `Fold ${block.agentId}`}
          onClick={() => {
            setFolded(!folded);
          }}
          className="flex size-6 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-hover hover:text-ink"
        >
          {folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </button>
        <ChangeSign
          word={
            block.group === 'inBoth' ? 'in both' : block.group === 'notFit' ? 'not fit' : block.word
          }
        />
        {block.notebook === true ? (
          <span className="flex min-w-0 items-center gap-1.5 text-[13px]">
            <NotebookPen size={13} className="shrink-0 text-ink-muted" />
            <span
              className={cx(
                'mono truncate font-semibold',
                block.word === 'removed' && 'line-through decoration-ink-muted',
              )}
            >
              {workspaceFile ? block.agentId.slice(5) : block.agentId}
            </span>
            <span className="shrink-0 text-xs text-ink-muted">
              {workspaceFile ? 'file' : 'notebook'}
            </span>
          </span>
        ) : runs ? (
          <button
            type="button"
            onClick={() => {
              void navigate({ to: '/agents/$', params: { _splat: block.agentId } });
            }}
            className="flex min-w-0 text-left text-[13px] hover:underline"
          >
            <AgentName agentId={block.agentId} bold />
          </button>
        ) : (
          <span className="flex min-w-0 text-[13px]">
            <AgentName
              agentId={block.agentId}
              bold
              className={cx(block.word === 'removed' && 'line-through decoration-ink-muted')}
            />
          </span>
        )}
        {block.word !== undefined && (
          <span className={cx('shrink-0 text-xs', changeTone(block.word))}>{block.word}</span>
        )}
        <span className="flex-1" />
        <span className="pr-1">
          <ChangeCounts added={counts.added} removed={counts.removed} />
        </span>
      </header>
      {!folded && (
        <div>
          {block.why !== undefined && (
            <p className="px-3 py-2 text-[13px] text-ink-secondary">{block.why}</p>
          )}
          {parts.map(({ part, rows }, index) => (
            <div key={part.title ?? index} className={cx(index > 0 && 'border-t')}>
              {part.title !== undefined && (
                <h4 className="border-b px-3 py-1.5 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  {part.title}
                </h4>
              )}
              {rows.length > 0 ? (
                <DiffLines rows={rows} />
              ) : workspaceFile ? null : (
                <p className="px-3 py-2 text-[13px] text-ink-muted">
                  {block.notebook === true
                    ? 'The Markdown is unchanged.'
                    : 'Its source is the same: what changed is among the files it names.'}
                </p>
              )}
              <FilesNamed files={part.files} notebook={block.notebook === true} />
            </div>
          ))}
          {parts.length === 0 && block.why === undefined && (
            <p className="px-3 py-2 text-[13px] text-ink-muted">
              {loading
                ? '…'
                : block.notebook === true
                  ? 'Nothing to show of its text.'
                  : 'Its source is the same: another package of it is what changed.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** A run of blocks under one head: a group of the Changes view, or the
 * agents one commit changed. */
export interface BlockGroup {
  word: string;
  blocks: ChangeBlock[];
}

/**
 * The blocks, a group after the other, in one scroll. A block that the
 * list asked for is brought to the top.
 */
export function Blocks({
  groups,
  chosen,
  loading,
  lead,
}: {
  groups: BlockGroup[];
  chosen?: Chosen | undefined;
  loading: boolean;
  /** What stands above the first group, in the same scroll. */
  lead?: ReactNode;
}): ReactNode {
  const shipped = useAgents();
  const running = useMemo(
    () => new Set((shipped.data?.agents ?? []).map((entry) => entry.agentId)),
    [shipped.data],
  );
  const anchors = useRef(new Map<string, HTMLElement>());
  useEffect(() => {
    if (chosen === undefined) return;
    anchors.current.get(chosen.key)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [chosen]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-6">
      {lead}
      {groups
        .filter((group) => group.blocks.length > 0)
        .map((group) => (
          <div key={group.word}>
            <h3 className="flex items-center gap-2 px-4 pt-4 pb-2 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              {group.word}
              <span className="figures font-normal">{group.blocks.length}</span>
            </h3>
            {group.blocks.map((block) => (
              <Block
                key={block.key}
                block={block}
                chosen={chosen?.key === block.key}
                loading={loading}
                runs={running.has(block.agentId)}
                anchor={(element) => {
                  if (element === null) anchors.current.delete(block.key);
                  else anchors.current.set(block.key, element);
                }}
              />
            ))}
          </div>
        ))}
    </div>
  );
}

/**
 * The main area of the Changes view: what was changed here, what waits
 * to be pulled, what both changed and what is not fit to land, each
 * agent with its diff.
 */
export function ChangesShown({
  status,
  chosen,
}: {
  status: GitStatus;
  chosen: Chosen | undefined;
}): ReactNode {
  const stamp = changesStamp(status);
  const reads = changesToRead(status);
  const here = useGitChanged(stamp, reads.here);
  const toPull = useGitToPull(stamp, reads.there);
  const blocks = useMemo(
    () => changeBlocks(status, here.data, toPull.data),
    [status, here.data, toPull.data],
  );
  if (blocks.length === 0) {
    return <Quiet className="flex-1">{calmWords(status)}</Quiet>;
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-[52px] shrink-0 items-center gap-3 border-b px-4">
        <h2 className="text-[15px] font-semibold text-ink">Changes</h2>
        <span className="min-w-0 truncate text-xs text-ink-muted">{changesCount(status)}</span>
      </div>
      {here.isError && <ErrorLine className="px-4 pt-3">{wordsOf(here.error)}</ErrorLine>}
      {toPull.isError && <ErrorLine className="px-4 pt-3">{wordsOf(toPull.error)}</ErrorLine>}
      <Blocks
        groups={CHANGE_GROUPS.map((group) => ({
          word: GROUP_WORDS[group],
          blocks: blocks.filter((block) => block.group === group),
        }))}
        chosen={chosen}
        loading={here.isLoading || toPull.isLoading}
      />
    </div>
  );
}
