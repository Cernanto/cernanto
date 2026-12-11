// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import type { Point } from './placing.js';

// What the Map asks of the picture itself: which line a point of it
// belongs to, where a chosen line can carry its mark, and how a line's
// corners are drawn. Lines run a few pixels apart, so the picture is
// asked, never the canvas, which of two lines a press is nearest to.

/** A point of a line: it is there. */
function held(point: Point | undefined): Point {
  if (point === undefined) throw new Error('a line with no corner');
  return point;
}

/** How far a point is off a line, the line taken as its stretches. */
export function offLine(point: Point, corners: readonly Point[]): number {
  let least = Infinity;
  for (let index = 1; index < corners.length; index += 1) {
    const a = held(corners[index - 1]);
    const b = held(corners[index]);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const along =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / (length * length),
            ),
          );
    least = Math.min(
      least,
      Math.hypot(point.x - (a.x + along * (b.x - a.x)), point.y - (a.y + along * (b.y - a.y))),
    );
  }
  return least;
}

/**
 * The line nearest to a point of the picture, within reach of it. The
 * canvas takes a press ten pixels to either side of a line, and two
 * lines run nine apart, so for a press between two the canvas names the
 * one it drew last: the Map asks the picture.
 *
 * @param point - A point of the picture.
 * @param routes - Each line's corners, by the line's id.
 * @param reach - How far off a line a point may be and still be the line's.
 * @returns The id of the nearest line, or nothing where none is within reach.
 */
export function nearestLine(
  point: Point,
  routes: ReadonlyMap<string, readonly Point[]>,
  reach = 7,
): string | undefined {
  let best: string | undefined;
  let least = reach;
  for (const [id, corners] of routes) {
    const off = offLine(point, corners);
    if (off < least) {
      least = off;
      best = id;
    }
  }
  return best;
}

/** The points of a line, a few pixels apart, from its first to its last. */
export function pointsAlong(corners: readonly Point[], step = 5): Point[] {
  const points: Point[] = [];
  for (let index = 1; index < corners.length; index += 1) {
    const a = held(corners[index - 1]);
    const b = held(corners[index]);
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let at = 0; at < count; at += 1) {
      points.push({ x: a.x + ((b.x - a.x) * at) / count, y: a.y + ((b.y - a.y) * at) / count });
    }
  }
  const last = corners.at(-1);
  if (last !== undefined) points.push(last);
  return points;
}

/** How near another line may come before a point of a line is not that line's alone. */
const BESIDE = 3;
/** The side of a square of the picture, in which the stretches that cross it are kept. */
const SQUARE = 32;

/** One stretch of a line, with the line it is of. */
interface Stretch {
  line: string;
  a: Point;
  b: Point;
}

/** The stretches of a picture's lines, kept by the squares they cross:
 * a point asks only the ones that can be near it. */
type Squares = Map<string, Stretch[]>;

/** The squares of a picture's lines, laid once for a picture. */
const SQUARES = new WeakMap<ReadonlyMap<string, readonly Point[]>, Squares>();

/** Lays the stretches of a picture's lines into the squares they cross,
 * each taken a little wider than it is, by how near counts as beside. */
function squaresOf(routes: ReadonlyMap<string, readonly Point[]>): Squares {
  const laid = SQUARES.get(routes);
  if (laid !== undefined) return laid;
  const squares: Squares = new Map();
  for (const [line, corners] of routes) {
    for (let index = 1; index < corners.length; index += 1) {
      const a = held(corners[index - 1]);
      const b = held(corners[index]);
      const stretch = { line, a, b };
      const left = Math.floor((Math.min(a.x, b.x) - BESIDE) / SQUARE);
      const right = Math.floor((Math.max(a.x, b.x) + BESIDE) / SQUARE);
      const top = Math.floor((Math.min(a.y, b.y) - BESIDE) / SQUARE);
      const bottom = Math.floor((Math.max(a.y, b.y) + BESIDE) / SQUARE);
      for (let x = left; x <= right; x += 1) {
        for (let y = top; y <= bottom; y += 1) {
          const key = `${String(x)},${String(y)}`;
          const there = squares.get(key);
          if (there === undefined) squares.set(key, [stretch]);
          else there.push(stretch);
        }
      }
    }
  }
  SQUARES.set(routes, squares);
  return squares;
}

/**
 * Where a line carries its mark: the middle of its longest stretch
 * that no other line crosses or runs beside, so a press on the mark is
 * a press on this line alone. Where it has no such stretch, the middle
 * of the line.
 *
 * It is asked for the few lines that carry a mark, and each point of a
 * line is held against the stretches of its own square alone: held
 * against every stretch of every line, a picture of two hundred lines
 * took seconds to draw.
 *
 * @param id - The line.
 * @param routes - Each line's corners, by the line's id.
 */
export function ownPlace(id: string, routes: ReadonlyMap<string, readonly Point[]>): Point {
  const corners = routes.get(id);
  if (corners === undefined || corners.length === 0) return { x: 0, y: 0 };
  const points = pointsAlong(corners);
  const squares = squaresOf(routes);
  const alone = (point: Point): boolean => {
    const near = squares.get(
      `${String(Math.floor(point.x / SQUARE))},${String(Math.floor(point.y / SQUARE))}`,
    );
    if (near === undefined) return true;
    for (const stretch of near) {
      if (stretch.line !== id && offLine(point, [stretch.a, stretch.b]) <= BESIDE) return false;
    }
    return true;
  };
  let best: [number, number] = [0, -1];
  let start = -1;
  points.forEach((point, index) => {
    const free = alone(point);
    if (free && start === -1) start = index;
    if ((!free || index === points.length - 1) && start !== -1) {
      const end = free ? index : index - 1;
      if (end - start > best[1] - best[0]) best = [start, end];
      start = -1;
    }
  });
  const at =
    best[1] < best[0] ? Math.floor(points.length / 2) : Math.floor((best[0] + best[1]) / 2);
  return held(points[at]);
}

/** Whether the stretch of a line that a point lies on runs down. */
export function upright(corners: readonly Point[], at: Point): boolean {
  for (let index = 1; index < corners.length; index += 1) {
    const a = held(corners[index - 1]);
    const b = held(corners[index]);
    if (
      Math.abs(a.x - b.x) < 0.5 &&
      Math.abs(at.x - a.x) < 1.5 &&
      at.y >= Math.min(a.y, b.y) - 1 &&
      at.y <= Math.max(a.y, b.y) + 1
    ) {
      return true;
    }
  }
  return false;
}

/**
 * A line's corners moved to one side of it by a few pixels, every
 * stretch by the same: what the outer rows of a stream run along.
 *
 * @param corners - The line's corners.
 * @param off - How far to the side: to the left of the way the line goes where it is negative.
 */
export function beside(corners: readonly Point[], off: number): Point[] {
  if (off === 0) return [...corners];
  const normal = (a: Point, b: Point): Point => {
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (-(b.y - a.y) / length) * off, y: ((b.x - a.x) / length) * off };
  };
  return corners.map((point, index) => {
    const before = corners[index - 1];
    const after = corners[index + 1];
    const first = before === undefined ? undefined : normal(before, point);
    const second = after === undefined ? undefined : normal(point, after);
    // At an end one stretch moves the point; at a right-angle turn both do.
    if (
      first !== undefined &&
      second !== undefined &&
      Math.abs(first.x * second.x + first.y * second.y) > off * off * 0.9
    ) {
      return { x: point.x + first.x, y: point.y + first.y };
    }
    return {
      x: point.x + (first?.x ?? 0) + (second?.x ?? 0),
      y: point.y + (first?.y ?? 0) + (second?.y ?? 0),
    };
  });
}

/**
 * The path a line is drawn by: through its corners, each turn rounded
 * by a small radius, never by more than half a stretch.
 *
 * @param points - The line's corners.
 * @param radius - How round a turn is.
 * @returns The path, in the form a vector drawing takes one.
 */
export function turned(points: readonly Point[], radius: number): string {
  const first = points[0];
  if (first === undefined) return '';
  let path = `M ${String(first.x)} ${String(first.y)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = held(points[index - 1]);
    const here = held(points[index]);
    const after = held(points[index + 1]);
    const into = Math.hypot(here.x - before.x, here.y - before.y);
    const out = Math.hypot(after.x - here.x, after.y - here.y);
    const r = Math.min(radius, into / 2, out / 2);
    if (r < 0.5 || into === 0 || out === 0) {
      path += ` L ${String(here.x)} ${String(here.y)}`;
      continue;
    }
    const a = {
      x: here.x - ((here.x - before.x) / into) * r,
      y: here.y - ((here.y - before.y) / into) * r,
    };
    const b = {
      x: here.x + ((after.x - here.x) / out) * r,
      y: here.y + ((after.y - here.y) / out) * r,
    };
    path += ` L ${String(a.x)} ${String(a.y)} Q ${String(here.x)} ${String(here.y)} ${String(b.x)} ${String(b.y)}`;
  }
  const last = points.at(-1);
  return last === undefined || points.length === 1
    ? path
    : `${path} L ${String(last.x)} ${String(last.y)}`;
}
