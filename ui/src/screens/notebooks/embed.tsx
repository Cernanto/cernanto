// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Tooltip } from 'radix-ui';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { embeddedNotebook } from '../../api/connection.js';
import { PlaceProvider } from '../../app/place.js';
import { Quiet } from '../../components/ui.js';
import type { NotebookEmbed } from '../../shared/notebook-embed.js';
import { NotebookView } from './notebook.js';

export interface EmbedDisplay {
  excerpt: NotebookEmbed;
  expanded: boolean;
  toggle: () => void;
}

// Measure the contents, never the frame's viewport. The latter would grow
// with each result but could not shrink when the reader cleared the output.
export function EmbeddedNotebook(): ReactNode {
  const box = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const frame = window.frameElement as HTMLIFrameElement | null;
  const priorPosition = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || !frame || expanded) return;
    const pin = () => {
      const bar = element.querySelector<HTMLElement>('[data-embed-toolbar]');
      if (!bar) return;
      const offset =
        Math.min(element.offsetHeight - bar.offsetHeight, -frame.getBoundingClientRect().top) -
        bar.offsetTop;
      bar.style.transform = offset > 0 ? 'translateY(' + String(offset) + 'px)' : '';
    };
    const resize = new ResizeObserver(() => {
      frame.style.height = String(Math.ceil(element.getBoundingClientRect().height)) + 'px';
      pin();
    });
    resize.observe(element);
    parent.addEventListener('scroll', pin, { passive: true });
    if (priorPosition.current !== undefined) {
      parent.scrollTo({ top: priorPosition.current, behavior: 'instant' });
      priorPosition.current = undefined;
    }
    return () => {
      resize.disconnect();
      parent.removeEventListener('scroll', pin);
      element.querySelector<HTMLElement>('[data-embed-toolbar]')?.style.removeProperty('transform');
    };
  }, [expanded, frame]);

  useLayoutEffect(() => {
    const host = frame?.parentElement;
    if (!host) return;
    const update = () => {
      const next = host.hasAttribute('data-expanded');
      if (next) priorPosition.current = parent.scrollY;
      setExpanded(next);
    };
    const observer = new MutationObserver(update);
    observer.observe(host, { attributes: true, attributeFilter: ['data-expanded'] });
    update();
    return () => {
      observer.disconnect();
    };
  }, [frame]);

  const toggle = () => {
    frame?.dispatchEvent(new Event('cernanto-expand', { bubbles: true }));
  };
  return (
    <Tooltip.Provider delayDuration={350} skipDelayDuration={200}>
      <PlaceProvider>
        <main ref={box} className={expanded || !frame ? 'h-full' : undefined}>
          {embeddedNotebook && !location.search ? (
            <NotebookView
              origin="release"
              name={embeddedNotebook.name}
              at={embeddedNotebook.at}
              embed={{ excerpt: embeddedNotebook, expanded, toggle }}
            />
          ) : (
            <Quiet>This notebook link is invalid.</Quiet>
          )}
        </main>
      </PlaceProvider>
    </Tooltip.Provider>
  );
}
