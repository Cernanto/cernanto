// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../../api/plane.js';
import { Button, cx, Sheet } from '../../../components/ui.js';
import { lineDiff } from '../../../model/source.js';
import {
  dropDraftMark,
  takeVersion,
  useDraftMark,
  useWindowAlone,
  versionOf,
} from '../../../state/workspace.js';

// WHAT THE CODING ASSISTANT LEFT ON A DRAFT. A turn's result never
// writes over a draft the person changed since the message sent it:
// the coding assistant's version stands beside it, read from the
// result the plane keeps with the conversation, and the person takes it
// or keeps their own. A line the coding assistant left with no file is
// said, since a draft's line with no file of its own stands on the
// package. And where the browser did not keep what a result wrote into
// a draft, the window that holds it says so while it can be copied.

/** The two versions of a draft, line by line. */
function VersionDiff({
  open,
  onOpenChange,
  mine,
  theirs,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mine: string;
  theirs: string;
}): ReactNode {
  const lines = useMemo(() => (open ? lineDiff(mine, theirs) : []), [open, mine, theirs]);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Compare your draft with the coding assistant's version"
      description="Review the changes before replacing your draft."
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

/** The lines the coding assistant left on a draft, above the draft's own. */
export function AssistantMark({
  agentId,
  text,
  simple,
}: {
  agentId: string;
  /** The draft's text as the page shows it. */
  text: string;
  simple: boolean;
}): ReactNode {
  const mark = useDraftMark(agentId);
  const alone = useWindowAlone(agentId);
  const [theirs, setTheirs] = useState<string | undefined>(undefined);
  const [diffing, setDiffing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  if (mark === undefined && !alone) return null;
  const row = cx(
    'flex shrink-0 flex-wrap items-center gap-2 border-t bg-surface py-2 text-xs text-ink-muted',
    simple ? 'px-4' : 'px-5',
  );
  const showDiff = (): void => {
    if (mark === undefined) return;
    setBusy(true);
    setFailure(undefined);
    versionOf(mark, agentId)
      .then((version) => {
        if (version === undefined) {
          setFailure("The coding assistant's version is no longer available on the platform.");
          return;
        }
        setTheirs(version.text);
        setDiffing(true);
      })
      .catch((error: unknown) => {
        setFailure(wordsOf(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <>
      {mark?.beside === true && (
        <div className={row}>
          <span className="min-w-0 flex-1 leading-snug">
            The coding assistant also edited this agent. Compare both versions before choosing one.
          </span>
          <Button small look="quiet" disabled={busy} onClick={showDiff}>
            Diff
          </Button>
          <Button
            small
            look="quiet"
            disabled={busy}
            onClick={() => {
              dropDraftMark(agentId);
            }}
          >
            Keep mine
          </Button>
          <Button
            small
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setFailure(undefined);
              takeVersion(mark, agentId)
                .then((taken) => {
                  if (taken === 'gone') {
                    setFailure(
                      "The coding assistant's version is no longer available on the platform.",
                    );
                  } else if (taken === 'changed') {
                    setTheirs(undefined);
                    setFailure(
                      'Your draft changed during the comparison. No changes were applied. Review the diff again.',
                    );
                  }
                })
                .catch((error: unknown) => {
                  setFailure(wordsOf(error));
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            Use assistant's version
          </Button>
        </div>
      )}
      {mark?.emptied !== undefined && mark.emptied.length > 0 && (
        <div className={row}>
          <span className="min-w-0 flex-1 leading-snug">
            The coding assistant left {mark.emptied.join(', ')} empty. The package will keep its
            existing files there until you replace them.
          </span>
          <Button
            small
            look="quiet"
            onClick={() => {
              dropDraftMark(agentId);
            }}
          >
            Dismiss
          </Button>
        </div>
      )}
      {alone && (
        <div className={row}>
          <span className="min-w-0 flex-1 leading-snug">
            The browser couldn't save the assistant's edits. Copy them before closing this window.
          </span>
        </div>
      )}
      {failure !== undefined && (
        <div className={cx(row, 'text-bad')}>
          <span className="min-w-0 flex-1 leading-snug">{failure}</span>
        </div>
      )}
      {theirs !== undefined && (
        <VersionDiff open={diffing} onOpenChange={setDiffing} mine={text} theirs={theirs} />
      )}
    </>
  );
}
