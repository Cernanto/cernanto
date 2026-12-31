// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Size } from '../../model/map/fit.js';

const NO_ROOM: Size = { width: 0, height: 0 };

/** The size of an element, heard as it changes; told once it stands still. */
export function useSize(): [(element: HTMLElement | null) => void, Size] {
  const [size, setSize] = useState<Size>(NO_ROOM);
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const watch = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (element === null) return;
    const read = (): void => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      setSize((held) => (held.width === next.width && held.height === next.height ? held : next));
    };
    read();
    observer.current = new ResizeObserver(() => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(read, 120);
    });
    observer.current.observe(element);
  }, []);
  useEffect(
    () => () => {
      observer.current?.disconnect();
      window.clearTimeout(timer.current);
    },
    [],
  );
  return [watch, size];
}
