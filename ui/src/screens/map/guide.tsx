// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Tooltip } from 'radix-ui';
import { useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { PlaceProvider } from '../../app/place.js';
import { usePlaneAgents } from '../../model/plane-agents.js';
import NotebookMap from '../notebooks/map.js';
import { NotebookMaps } from '../notebooks/map-activity.js';

// A standalone Map in an article uses the same read-only canvas, calls
// stream and inspector as a Map cell. Reset only the view, never the calls.
export default function GuideMap(): ReactNode {
  const planeAgents = usePlaneAgents();
  const [view, reset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const frame = window.frameElement;
  useLayoutEffect(() => {
    const host = frame?.parentElement;
    if (!host) return;
    const update = () => {
      setExpanded(host.hasAttribute('data-expanded'));
    };
    const observer = new MutationObserver(update);
    observer.observe(host, { attributes: true, attributeFilter: ['data-expanded'] });
    update();
    return () => {
      observer.disconnect();
    };
  }, [frame]);
  return (
    <Tooltip.Provider delayDuration={350} skipDelayDuration={200}>
      <PlaceProvider>
        <NotebookMaps planeAgents={planeAgents} enabled>
          <NotebookMap
            key={view}
            selection={{ prefixes: [] }}
            addCall={undefined}
            guide={{
              reset: () => {
                reset((n) => n + 1);
              },
              expanded,
              toggle: frame
                ? () => {
                    frame.dispatchEvent(new Event('cernanto-expand', { bubbles: true }));
                  }
                : undefined,
            }}
          />
        </NotebookMaps>
      </PlaceProvider>
    </Tooltip.Provider>
  );
}
