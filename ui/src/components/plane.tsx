// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { RadioGroup } from 'radix-ui';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { isPlayground, PLANE_KINDS } from '../model/plane.js';
import type { PlaneKind } from '../model/plane.js';
import { usePlane } from '../state/plane.js';
import { cx, Field } from './ui.js';

// The plane's kind and name wherever a reader chooses them or meets
// them: the four kinds, what they decide, the field of the name, and
// the kind as a button that acts carries it.

const MARK =
  'rounded-sm bg-on-accent px-1 py-px text-[10px] leading-none font-semibold tracking-wider text-accent';

/** The plane's kind on a button that acts, where the plane is one to
 * handle with care. On a plane to play on a button carries nothing. */
export function PlaneMark(): ReactNode {
  const [plane] = usePlane();
  if (isPlayground(plane)) return null;
  return (
    <span
      className={MARK}
      title={`Platform kind: ${plane.kind}. Change it next to the logo at the top left.`}
    >
      {plane.kind}
    </span>
  );
}

/** The four kinds, one of them always chosen. A press keeps it at once,
 * a press on the chosen one among them: it makes the kind the plane
 * started with the reader's own. The keyboard stands on the chosen
 * kind, and the arrows move the choice. */
export function PlaneKinds(): ReactNode {
  const [plane, say] = usePlane();
  return (
    <KindChoices
      selected={plane.kind}
      choose={(kind) => {
        say({ kind });
      }}
    />
  );
}
export function KindChoices({
  selected,
  choose,
}: {
  selected: PlaneKind;
  choose: (kind: PlaneKind) => void;
}): ReactNode {
  return (
    <RadioGroup.Root
      value={selected}
      orientation="horizontal"
      aria-label="The platform's kind"
      className="flex flex-wrap gap-1.5"
      onValueChange={(next) => {
        const kind = PLANE_KINDS.find((option) => option === next);
        if (kind !== undefined) choose(kind);
      }}
    >
      {PLANE_KINDS.map((option: PlaneKind) => (
        <RadioGroup.Item
          key={option}
          value={option}
          onClick={() => {
            choose(option);
          }}
          className={cx(
            'h-7 rounded-md border px-2 text-[11px] font-semibold tracking-wider',
            selected === option
              ? 'border-ink bg-ink text-ground'
              : 'border-line-strong text-ink-secondary hover:bg-hover',
          )}
        >
          {option}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

/** Highlight the selected plane kind and show how it affects calls and deletions. */
export function WhatAKindDecides(): ReactNode {
  const [plane] = usePlane();
  const playground = isPlayground(plane);
  const line = (forward: boolean): string =>
    cx(
      'border-l-2 pl-2.5',
      forward ? 'border-ink text-ink-secondary' : 'border-line text-ink-muted',
    );
  return (
    <dl className="flex flex-col gap-2.5 text-xs leading-snug">
      <div className={line(playground)}>
        <dt className="text-[10px] font-semibold tracking-wider">LOCAL · TEST</dt>
        <dd className="mt-0.5">
          Press Enter to send a call. You can delete an agent with one click.
        </dd>
      </div>
      <div className={line(!playground)}>
        <dt className="text-[10px] font-semibold tracking-wider">STAGING · PRODUCTION</dt>
        <dd className="mt-0.5">
          Use the Call button to send a call. To delete an agent, type its ID to confirm. Action
          buttons show the platform kind, like this{' '}
          <span
            aria-hidden
            className="ml-0.5 inline-flex h-5 items-center gap-1 rounded-sm bg-accent px-1.5 align-middle text-[11px] font-semibold text-on-accent"
          >
            Call
            <span className={MARK}>{playground ? 'PRODUCTION' : plane.kind}</span>
          </span>
        </dd>
      </div>
    </dl>
  );
}

/** Show the plane's address when the user clears the custom name. */
export function PlaneNameField({ className }: { className?: string }): ReactNode {
  const [plane, say] = usePlane();
  const [typed, setTyped] = useState(plane.name);
  // What another part of the screen, or another tab, kept since is shown over what was typed here.
  const shown = typed.trim() === plane.name ? typed : plane.name;
  return (
    <Field
      value={shown}
      placeholder="Such as my-laptop"
      aria-label="Your name for this platform"
      maxLength={40}
      {...(className === undefined ? {} : { className })}
      onChange={(event) => {
        setTyped(event.target.value);
        say({ name: event.target.value });
      }}
    />
  );
}
