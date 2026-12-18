// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowDown,
  ChevronDown,
  PackageX,
  RefreshCw,
  SquareDot,
  SquareMinus,
  SquarePlus,
  TriangleAlert,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';

import { plane, unwrap, wordsOf } from '../../api/plane.js';
import { keys, useGitRemote } from '../../api/queries.js';
import { Button, cx, Menu, MenuItem, MenuLine, Moment } from '../../components/ui.js';
import * as gateway from '../../gateway/sdk.gen.js';
import type { GitStatus } from '../../gateway/types.gen.js';
import {
  fetchedAt,
  notCommittedCount,
  providerPage,
  remoteAct,
  standingWords,
  threeAnswers,
  toPullCount,
} from '../../model/git.js';
import { usePref } from '../../state/prefs.js';
import type { GitAct } from './act.js';

// What stands at the foot of the Git screen's panel, under its list and
// always in sight: the branch, the button that fetches or pulls, and a
// last line with the commit the namespace is at. The Changes view has
// the commit's own box between them.

/** The sign of one change, before the agent's name: what comes, what
 * was changed, what goes, an agent that both sides changed, and one
 * whose commit holds no package for it. */
export function ChangeSign({ word }: { word: string | undefined }): ReactNode {
  const size = 14;
  if (word === 'new') {
    return <SquarePlus size={size} aria-label="new" className="shrink-0 text-good" />;
  }
  if (word === 'removed') {
    return <SquareMinus size={size} aria-label="removed" className="shrink-0 text-bad" />;
  }
  if (word === 'in both') {
    return (
      <TriangleAlert
        size={size}
        aria-label="changed here and in the repository"
        className="shrink-0 text-accent-text"
      />
    );
  }
  if (word === 'not fit') {
    return (
      <PackageX size={size} aria-label="not fit to land" className="shrink-0 text-ink-muted" />
    );
  }
  return <SquareDot size={size} aria-label="changed" className="shrink-0 text-changed" />;
}

/** How many lines a change adds and removes, as the two figures every
 * git tool writes them. */
export function ChangeCounts({ added, removed }: { added: number; removed: number }): ReactNode {
  if (added === 0 && removed === 0) return null;
  return (
    <span className="figures flex shrink-0 gap-1.5 text-[11px]">
      {added > 0 && <span className="text-good">+{added}</span>}
      {removed > 0 && <span className="text-bad">-{removed}</span>}
    </span>
  );
}

/** The fetch of the reader's own: it asks the repository what is new,
 * and deploys nothing. */
export function useFetch(act: GitAct): { fetching: boolean; fetch: () => void } {
  const client = useQueryClient();
  const [fetching, setFetching] = useState(false);
  const fetch = useCallback(() => {
    setFetching(true);
    act.clear();
    void gateway
      .gitFetch({ client: plane })
      .then((result) => {
        unwrap(result, 'the fetch');
      })
      .catch((error: unknown) => {
        act.refuse(wordsOf(error));
      })
      .finally(() => {
        setFetching(false);
        void client.invalidateQueries({ queryKey: keys.git });
      });
  }, [act, client]);
  return { fetching, fetch };
}

/**
 * The button beside the branch. It fetches; and where the namespace is
 * behind its branch, and the screen it stands on can pull, it pulls,
 * with the count of the agents that wait where any does. Its arrow has
 * both, and the two ways to the repository itself: its page at its
 * provider, and its settings.
 */
export function RemoteButton({
  status,
  busy,
  fetching,
  onFetch,
  onPull,
}: {
  status: GitStatus;
  busy: boolean;
  fetching: boolean;
  onFetch: () => void;
  /** The pull, where the screen can make it. */
  onPull?: (() => void) | undefined;
}): ReactNode {
  const navigate = useNavigate();
  const remote = useGitRemote();
  const [, setPart] = usePref<string>('settings.part', 'plane');
  const page = providerPage(remote.data);
  const does = remoteAct(status, onPull !== undefined);
  const waiting = toPullCount(status);
  // The pull is the screen's main act where nothing waits to be committed.
  const leads = does !== 'fetch' && notCommittedCount(status) === 0;
  const look = leads ? 'main' : 'plain';
  return (
    <span className="flex shrink-0 items-stretch">
      <Button
        small
        look={look}
        className="rounded-r-none"
        disabled={busy || fetching}
        onClick={does === 'fetch' ? onFetch : onPull}
      >
        {does === 'fetch' ? (
          <>
            <RefreshCw size={12} className={cx(fetching && 'animate-spin')} />
            {fetching ? 'Fetching' : 'Fetch'}
          </>
        ) : (
          <>
            <ArrowDown size={12} />
            {does === 'sync' ? 'Sync' : 'Pull'}
            {waiting > 0 && <span className="figures">{waiting}</span>}
          </>
        )}
      </Button>
      <Menu
        trigger={
          <Button
            small
            look={look}
            aria-label="More for the repository"
            className={cx(
              'rounded-l-none px-1',
              leads ? 'border-l border-l-on-accent/30' : 'border-l-0',
            )}
          >
            <ChevronDown size={13} />
          </Button>
        }
      >
        <MenuItem disabled={busy || fetching} onSelect={onFetch}>
          Fetch
        </MenuItem>
        {onPull !== undefined && (
          <MenuItem disabled={busy || fetching || does === 'fetch'} onSelect={onPull}>
            {status.sync?.policy === 'automated' ? 'Sync' : 'Pull'}
          </MenuItem>
        )}
        <MenuLine />
        {page !== undefined && (
          <MenuItem
            onSelect={() => {
              window.open(page, '_blank', 'noopener,noreferrer');
            }}
          >
            Open the repository's page
          </MenuItem>
        )}
        <MenuItem
          onSelect={() => {
            setPart('repository');
            void navigate({ to: '/settings' });
          }}
        >
          Repository settings
        </MenuItem>
      </Menu>
    </span>
  );
}

/** What is going on in the namespace beyond its changes, a line each
 * and only while it holds: agents that are starting, how a namespace
 * that is kept in sync stands, an act that is being made, and a commit
 * whose push was never answered. */
export function StateLines({ status }: { status: GitStatus }): ReactNode {
  const answers = threeAnswers(status);
  if (
    !answers.starting &&
    status.sync === undefined &&
    status.act === undefined &&
    status.undecided === undefined
  ) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1 px-3 pt-2 text-xs">
      {answers.starting && <p className="truncate text-accent-text">{answers.started}</p>}
      {status.sync !== undefined && (
        <p className="text-ink-secondary">
          auto-sync ·{' '}
          <span className={status.sync.status === 'Synced' ? 'text-good' : 'text-bad'}>
            {status.sync.status}
          </span>
          {status.sync.why !== undefined && `: ${status.sync.why}`}
          {status.sync.refused !== undefined && (
            <span className="block text-bad">{status.sync.refused.why}</span>
          )}
        </p>
      )}
      {status.act !== undefined && (
        <p className="text-ink-secondary" role="status">
          {status.act.what} is being made, since <Moment at={status.act.since} />
        </p>
      )}
      {status.undecided !== undefined && (
        <p className="text-ink-secondary">
          A commit of <Moment at={status.undecided.since} /> may still reach{' '}
          {status.undecided.branch}
        </p>
      )}
    </div>
  );
}

/** The panel's last line: the commit the namespace is at, with its
 * subject, and when the repository last answered. */
export function LevelLine({ status }: { status: GitStatus }): ReactNode {
  const answers = threeAnswers(status);
  const fetched = fetchedAt(status);
  return (
    <p className="flex items-baseline gap-2 px-3 pt-2 pb-2.5 text-xs text-ink-muted">
      <span className="min-w-0 flex-1 truncate">
        {status.writes === false || status.stands !== undefined
          ? `${standingWords(status)} · `
          : ''}
        {answers.commit}
        {status.level !== undefined && ` · ${status.level.subject}`}
      </span>
      {fetched !== undefined && (
        <span className="shrink-0">
          fetched <Moment at={fetched} />
        </span>
      )}
    </p>
  );
}
