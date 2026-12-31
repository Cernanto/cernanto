// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useRouterState } from '@tanstack/react-router';
import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

interface Position {
  place: string;
  revision: string;
  selected: number;
  anchor: number;
  offset: number;
}

// Browser history entries may visit the same notebook at different places.
// Retain only coordinates, in this tab. A new lesson starts at the top.
const positions = new Map<string, Position>();
let last: Position | undefined;
function row(box: HTMLElement, index: number): HTMLElement | null {
  return box.querySelector<HTMLElement>('[data-sheet-cell="' + String(index) + '"]');
}

interface RunFollow {
  running: boolean;
  finish?: (() => void) | undefined;
}

// The command's reply or lazy Markdown may arrive after selection. Follow
// that layout change only until the reader takes control of scrolling.
export function followSheet(
  box: HTMLElement,
  align: () => void,
  start: 'now' | 'after-layout' = 'now',
  run?: RunFollow,
): () => void {
  const observer = new ResizeObserver(align);
  if (box.firstElementChild) observer.observe(box.firstElementChild);
  const controller = new AbortController();
  const stop = (): void => {
    observer.disconnect();
    controller.abort();
    window.clearTimeout(limit);
    if (run) run.finish = undefined;
  };
  const limit = window.setTimeout(() => {
    if (!run?.running) {
      stop();
      return;
    }
    // A slow command can still add output. Include its final reply before
    // disconnecting, even if React commits the reply and completion together.
    run.finish = () => {
      align();
      stop();
    };
  }, 5000);
  for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
    document.addEventListener(event, stop, {
      capture: true,
      passive: true,
      signal: controller.signal,
    });
  }
  if (start === 'now') align();
  return stop;
}

export function useSheetPosition(
  box: RefObject<HTMLDivElement | null>,
  place: string,
  revision: string | undefined,
  selected: number,
  choose: (index: number) => void,
  runningDirectly: boolean,
): (index: number, align?: 'nearest' | 'center') => void {
  const current = useRef(selected);
  const stop = useRef<(() => void) | undefined>(undefined);
  const run = useRef<RunFollow>({ running: false });
  const key = useRouterState({
    select: (s) =>
      s.location.pathname === '/notebooks/' + place ? s.location.state.__TSR_key : undefined,
  });
  useLayoutEffect(() => {
    current.current = selected;
  }, [selected]);
  useLayoutEffect(() => {
    run.current.running = runningDirectly;
    if (!runningDirectly) run.current.finish?.();
  }, [runningDirectly]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !key || !revision) return () => stop.current?.();
    const saved = positions.get(key) ?? last;
    if (saved?.place === place && saved.revision === revision) {
      choose(saved.selected);
      stop.current = followSheet(el, () => {
        const anchor = row(el, saved.anchor);
        if (anchor)
          el.scrollTop +=
            anchor.getBoundingClientRect().top - el.getBoundingClientRect().top - saved.offset;
      });
    }
    return () => {
      stop.current?.();
      const top = el.getBoundingClientRect().top;
      const anchor = Array.from(el.querySelectorAll<HTMLElement>('[data-sheet-cell]')).find(
        (c) => c.getBoundingClientRect().bottom > top,
      );
      if (!anchor) return;
      last = {
        place,
        revision,
        selected: current.current,
        anchor: Number(anchor.dataset.sheetCell),
        offset: anchor.getBoundingClientRect().top - top,
      };
      positions.set(key, last);
      if (positions.size > 40) positions.delete(positions.keys().next().value ?? '');
    };
  }, [box, key, place, revision, choose]);

  return (index, align = 'nearest') => {
    const el = box.current;
    if (!el) return;
    stop.current?.();
    let initial = true;
    const revealRow = (): void => {
      const cell = row(el, index);
      if (!cell) return;
      // Center once on advance. Later output only needs to bring the
      // selected cell back to the edge so the last messages stay visible.
      const center = initial && align === 'center';
      initial = false;
      const view = el.getBoundingClientRect();
      const rect = cell.getBoundingClientRect();
      if (rect.top >= view.top && rect.bottom <= view.bottom) return;
      // Keep the input of a tall cell visible above its output.
      if (rect.height >= view.height) el.scrollTop += rect.top - view.top;
      else if (center) el.scrollTop += (rect.top + rect.bottom - view.top - view.bottom) / 2;
      else el.scrollTop += rect.top < view.top ? rect.top - view.top : rect.bottom - view.bottom;
    };
    // The first ResizeObserver callback sees the newly inserted cell or
    // status line. Measuring before that can center the wrong row.
    stop.current =
      align === 'center'
        ? followSheet(el, revealRow, 'after-layout', run.current)
        : followSheet(el, revealRow);
  };
}
