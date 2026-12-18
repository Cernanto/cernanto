// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { BaseEdge, EdgeLabelRenderer } from '@xyflow/react';
import type { Edge, EdgeProps } from '@xyflow/react';
import { Undo2, X } from 'lucide-react';
import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { cx } from '../../components/ui.js';
import { humanMs } from '../../model/figures.js';
import type { DrawnLine } from '../../model/map/drawn.js';
import { beside, ownPlace, turned, upright } from '../../model/map/geometry.js';
import { useIsHot, useMapView } from './context.js';

/** A line of the Map, as the canvas knows it. */
export type MapEdge = Edge<{ line: DrawnLine }, 'line'>;

/** How round a turn of a line is. */
const TURN = 6;
/** The colour of a call at work. */
const FLOW = 'var(--accent)';
/** Round dots: a dash of no length with round ends, and the gap to the next. */
const DOTS = '0.1 5';

/** The three rows of fine dots that stream in a band: each with a
 * spacing and a pace of its own, so the eye sees a flow and no pattern. */
const STREAM = [
  { off: 0, size: 2, gap: 9, pace: 1000, strength: 0.95 },
  { off: 3, size: 1.5, gap: 13, pace: 1500, strength: 0.6 },
  { off: -3, size: 1.5, gap: 11, pace: 1250, strength: 0.6 },
];

/**
 * A line: straight, with right-angle turns. It leaves a point of its
 * own on what it leaves and arrives at an arrowhead of its own. A
 * line that carried a call at the reading shows a soft band, and where
 * its calls are followed as they happen, fine dots stream in the band
 * towards the agent called.
 */
export function Line({ id, data }: EdgeProps<MapEdge>): ReactNode {
  const view = useMapView();
  const line = data?.line;
  const under = useIsHot(id);
  const route = line?.route;
  // THE WORD "default" stands beside the line to the interface's
  // default. In the full form it is there always; in the compact form,
  // where it could not be read at the fitted size, while its line is
  // lit or the pointer rests on it.
  const worded =
    line !== undefined &&
    line.kind === 'serves' &&
    line.serving &&
    route === undefined &&
    (view.full ? !line.faded : under || (view.spotlit && !line.faded));
  // WHERE A LINE CARRIES A MARK is asked of the picture by a line that
  // carries one, the chosen line, a line of the chosen call's route and
  // the line to a default, and by no other: it is the one thing of a
  // line that is held against every other line.
  // THE WORD "mock" stands beside the line to an agent that the tests of
  // the agent that uses it replace: a mock is of that connection, and is
  // told on it, by the rule the word "default" stands by.
  const mocked =
    line !== undefined &&
    line.kind === 'uses' &&
    line.mock !== undefined &&
    route === undefined &&
    (view.full ? !line.faded : under || (view.spotlit && !line.faded));
  const marked =
    line !== undefined &&
    ((line.chosen && view.writes && line.kind !== 'tie') ||
      route?.labelled === true ||
      worded ||
      mocked);
  const { routes } = view.drawn;
  const own = useMemo(() => (marked ? ownPlace(id, routes) : undefined), [marked, id, routes]);
  if (line === undefined) return null;
  const corners = line.corners;
  const tip = corners.at(-1);
  if (corners.length < 2 || tip === undefined) return null;
  const path = turned(corners, TURN);
  const now = line.state === 'now';
  const gone = line.state === 'gone';
  // Under the pointer a line is dark from end to end: what a press
  // would choose. A line the chosen call ran on is dark, and red where
  // the call failed on it.
  const dark = line.chosen || under || (route !== undefined && !route.failed);
  const stroke =
    route?.failed === true
      ? 'var(--ui-red)'
      : dark
        ? 'var(--ink)'
        : now || line.state === 'draft'
          ? 'var(--accent)'
          : line.state === 'failed'
            ? 'var(--ui-red)'
            : line.state === 'lately' || gone
              ? 'var(--ink-muted)'
              : 'var(--border-strong)';
  // What an agent's tests use is drawn in round dots, the short line
  // that joins the tests to their agent and their lines to the agents
  // they use alike: an agent's own lines are whole, and a line to a
  // thing or to an implementor is of dashes.
  const dashes = gone
    ? '2 5'
    : line.kind === 'thing' && !line.serving
      ? line.state === 'draft'
        ? '6 4'
        : '4 4'
      : line.kind === 'tie'
        ? DOTS
        : line.state === 'draft'
          ? '6 4'
          : line.kind === 'tests'
            ? DOTS
            : line.kind === 'serves' && !line.serving
              ? '5 4'
              : undefined;
  const dotted = dashes === DOTS;
  const faded = line.faded && !under;
  const banded = now && !faded && route === undefined;
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={line.kind === 'tie' ? 0 : 20}
        style={{
          stroke: banded && !dark ? FLOW : stroke,
          // A dot is as wide as its line: a line of dots is drawn a little wider.
          strokeWidth:
            (line.chosen || route !== undefined ? 2.25 : under ? 1.8 : now ? 1 : 1.4) +
            (dotted ? 0.5 : 0),
          strokeOpacity: banded && !dark ? 0.45 : 1,
          opacity: faded ? 0.18 : 1,
          ...(dashes === undefined ? {} : { strokeDasharray: dashes }),
          ...(dotted ? { strokeLinecap: 'round' as const } : {}),
        }}
      />
      {(line.kind === 'uses' || line.kind === 'tests') && (
        // The arrowhead at the agent used, in the line's own colour.
        <path
          d={`M ${String(tip.x - 4)} ${String(tip.y - 7.5)} L ${String(tip.x + 4)} ${String(tip.y - 7.5)} L ${String(tip.x)} ${String(tip.y)} Z`}
          fill={stroke}
          opacity={faded ? 0.18 : 1}
          pointerEvents="none"
        />
      )}
      {banded && (
        <>
          {/* A soft band along the line, which stands still. */}
          <path
            d={path}
            fill="none"
            stroke={FLOW}
            strokeOpacity={0.13}
            strokeWidth={11}
            strokeLinecap="round"
            strokeLinejoin="round"
            pointerEvents="none"
          />
          {/* The dots move, so they are drawn only where the calls are followed as they happen. */}
          {line.live &&
            STREAM.map((row) => (
              <path
                key={row.off}
                d={turned(beside(corners, row.off), TURN)}
                className="map-flow"
                style={
                  {
                    '--period': `${String(row.gap)}px`,
                    animationDuration: `${String(row.pace)}ms`,
                  } as CSSProperties
                }
                fill="none"
                stroke={FLOW}
                strokeOpacity={row.strength}
                strokeWidth={row.size}
                strokeLinecap="round"
                strokeDasharray={`0.1 ${String(row.gap - 0.1)}`}
                pointerEvents="none"
              />
            ))}
        </>
      )}
      {own !== undefined && line.chosen && view.writes && line.kind !== 'tie' && (
        // The press that takes the use away, or puts it back: in the
        // middle of the line's longest stretch that no other line crosses.
        <EdgeLabelRenderer>
          <button
            type="button"
            title={gone ? 'Put back' : 'Remove'}
            aria-label={gone ? 'Put the connection back' : 'Remove the connection'}
            className="nodrag nopan sheet pointer-events-auto absolute z-[6] inline-flex size-6 items-center justify-center rounded-full text-ink-secondary hover:text-ink"
            style={{
              transform: `translate(-50%, -50%) translate(${String(own.x)}px, ${String(own.y)}px)`,
            }}
            onClick={(event) => {
              event.stopPropagation();
              if (gone) view.putBackLine(line);
              else view.removeLine(line);
            }}
          >
            {gone ? <Undo2 size={13} /> : <X size={13} />}
          </button>
        </EdgeLabelRenderer>
      )}
      {own !== undefined && route?.labelled === true && (
        // Where the call ran on this line: its place in the call's order, and its time.
        <EdgeLabelRenderer>
          <span
            className="absolute z-[5] inline-flex h-[18px] items-center gap-1 rounded-full border bg-surface pr-1.5 pl-0.5 text-[10px] leading-none text-ink"
            style={{
              transform: `translate(-50%, -50%) translate(${String(own.x)}px, ${String(own.y)}px)`,
              borderColor: route.failed ? 'var(--ui-red)' : 'var(--ink)',
            }}
          >
            {/* A filled place is the call's own record. A hollow one is worked out. */}
            <span
              className={cx(
                'inline-flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-0.5 text-[9px] font-semibold',
                route.worked ? 'border text-ink' : 'text-ground',
              )}
              style={
                route.worked
                  ? { borderColor: 'var(--ink)' }
                  : { background: route.failed ? 'var(--ui-red)' : 'var(--ink)' }
              }
            >
              {route.orders.join(', ')}
            </span>
            <span className="figures">{humanMs(route.ms)}</span>
          </span>
        </EdgeLabelRenderer>
      )}
      {own !== undefined && mocked && (
        <EdgeLabelRenderer>
          <span
            className={cx(
              'absolute rounded-sm bg-ground px-1 text-[10px] leading-[14px] font-medium',
              line.mock === 'draft' ? 'text-accent-text' : 'text-ink-muted',
            )}
            style={{
              // Beside the line where its own stretch runs down, clear of
              // the press that stands on a chosen line, and over it where
              // the stretch runs across.
              transform: upright(corners, own)
                ? `translate(-100%, -50%) translate(${String(own.x - (line.chosen ? 16 : 7))}px, ${String(own.y)}px)`
                : `translate(-50%, -50%) translate(${String(own.x)}px, ${String(own.y - (line.chosen ? 20 : 14))}px)`,
            }}
          >
            mock
          </span>
        </EdgeLabelRenderer>
      )}
      {own !== undefined && worded && (
        <EdgeLabelRenderer>
          <span
            className="absolute rounded-sm bg-ground px-1 text-[10px] leading-[14px] font-medium text-ink-muted"
            style={{
              // Beside the line where its own stretch runs down, and
              // over it where the stretch runs across: never on the diamonds.
              transform: upright(corners, own)
                ? `translate(-100%, -50%) translate(${String(own.x - 7)}px, ${String(own.y)}px)`
                : `translate(-50%, -50%) translate(${String(own.x)}px, ${String(own.y - 14)}px)`,
            }}
          >
            default
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
