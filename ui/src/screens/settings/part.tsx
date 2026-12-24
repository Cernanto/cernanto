// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { ReactNode } from 'react';

import { Button, cx } from '../../components/ui.js';

// What every part of the Settings screen is laid out with.

/** A part's heading and its words. */
export function Part({
  title,
  words,
  children,
}: {
  title: string;
  words?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    <section className="max-w-[720px]">
      <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      {words !== undefined && <p className="mt-1 text-[13px] text-ink-muted">{words}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** A named line of a part; a tall one holds more than a line and keeps
 * its name at its top. */
export function Line({
  name,
  tall = false,
  children,
}: {
  name: string;
  tall?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <div
      className={cx(
        'flex min-h-10 flex-wrap gap-x-4 gap-y-1 border-b py-2 text-[13px] last:border-b-0',
        tall ? 'items-start' : 'items-center',
      )}
    >
      <span className={cx('w-40 shrink-0 text-ink-muted', tall && 'pt-1.5')}>{name}</span>
      <div className="min-w-0 flex-1 text-ink">{children}</div>
    </div>
  );
}

/** One of a few things chosen, each a button and the chosen one edged. */
export function Choice<T extends string>({
  options,
  chosen,
  onChoose,
}: {
  options: readonly (readonly [T, ReactNode])[];
  chosen: T;
  onChoose: (option: T) => void;
}): ReactNode {
  return (
    <span className="flex flex-wrap gap-1.5">
      {options.map(([option, word]) => (
        <Button
          key={option}
          small
          look={chosen === option ? 'plain' : 'quiet'}
          aria-pressed={chosen === option}
          className={chosen === option ? 'border-ink' : ''}
          onClick={() => {
            onChoose(option);
          }}
        >
          {word}
        </Button>
      ))}
    </span>
  );
}
