// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// HOW THE MAP IS FITTED INTO ITS CANVAS, as arithmetic alone: the edges
// a fit keeps free, and whether a picture fits at the smallest size the
// Map opens at. The canvas fits by it, and the screen decides by it
// whether a picture is drawn in full.

/** A width and a height. */
export interface Size {
  width: number;
  height: number;
}

/** The room a fit keeps free at each side of the canvas. */
export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The room the canvas's own corners take over the picture. */
export const EDGE: Edges = { top: 58, right: 24, bottom: 24, left: 68 };

/** The edges a fit that the reader asks for keeps. */
export const ASKED: Edges = { top: 24, right: 24, bottom: 24, left: 24 };

/** The size the Map never opens smaller than. */
export const HALF = 0.5;

/** The size a picture is shown at where it fills the room inside some edges. */
function scaleOf(size: Size, room: Size, edges: Edges): number {
  return Math.min(
    (room.width - edges.left - edges.right) / Math.max(1, size.width),
    (room.height - edges.top - edges.bottom) / Math.max(1, size.height),
  );
}

/**
 * The edges a fit of the whole picture keeps. WITH A CARD AT THE TOP
 * LEFT CORNER THE PICTURE IS LAID BESIDE IT OR UNDER IT, whichever
 * leaves the picture larger: a wide picture stands under the card and
 * keeps the canvas's whole width, a tall one stands beside it.
 *
 * @param size - The picture's own size.
 * @param room - The canvas's room.
 * @param corner - The room the card takes from the top left corner; none where there is no card.
 * @param edge - The edges kept where there is no card.
 */
export function edgesOf(size: Size, room: Size, corner: Size | undefined, edge: Edges): Edges {
  if (corner === undefined) return edge;
  const beside = { ...edge, left: Math.max(edge.left, corner.width) };
  const under = { ...edge, top: Math.max(edge.top, corner.height) };
  return scaleOf(size, room, beside) > scaleOf(size, room, under) ? beside : under;
}

/**
 * Whether a picture fits the canvas whole at the smallest size the Map
 * opens at, the card's corner left free.
 *
 * @param size - The picture's own size.
 * @param room - The canvas's room.
 * @param corner - The room the card takes from the top left corner; none where there is no card.
 */
export function fitsAtHalf(size: Size, room: Size, corner: Size | undefined): boolean {
  return scaleOf(size, room, edgesOf(size, room, corner, EDGE)) >= HALF;
}

/** A box on the canvas, in the canvas's own points from its top left corner. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What stands over the canvas's corners, each as the room it takes from its corner. */
export interface Corners {
  /** The card at the top left. */
  topLeft?: Size | undefined;
  /** The small map at the bottom right. */
  bottomRight?: Size | undefined;
}

/**
 * How far the Map is moved to keep a box in sight: inside the canvas's
 * edges and clear of what stands over its corners, a block under the
 * small map being as little seen as one past the edge.
 *
 * WHAT STANDS WHOLLY OUT OF SIGHT IS BROUGHT TO THE MIDDLE. Nobody
 * pressed it on the picture: it was chosen in a list, in the bar's
 * field or by a link, or it was just made, and it stands wherever the
 * picture places it. Brought to the nearest edge it would stand in a
 * corner, where what opens beside it has no room. WHAT IS PARTLY IN
 * SIGHT IS MOVED THE LEAST THAT SHOWS IT WHOLE, so what was pressed
 * stays near the pointer. A change of the room alone, as when the
 * column opens, moves the least too: what stood in sight a moment ago
 * is not sent across the canvas.
 *
 * A box wider or higher than the room is brought in by its left and its top.
 *
 * @param box - The box as it stands on the canvas now.
 * @param room - The canvas's room.
 * @param corners - What stands over the canvas's corners.
 * @param fresh - Whether the box is another than the one kept in sight before; false where the room alone changed.
 * @returns The move, in the canvas's points.
 */
export function intoSight(
  box: Rect,
  room: Size,
  corners: Corners,
  fresh: boolean,
): { dx: number; dy: number } {
  const free = {
    left: EDGE.left,
    top: EDGE.top,
    right: room.width - EDGE.right,
    bottom: room.height - EDGE.bottom,
  };
  const over: Rect[] = [];
  if (corners.topLeft !== undefined) over.push({ x: 0, y: 0, ...corners.topLeft });
  if (corners.bottomRight !== undefined) {
    over.push({
      x: room.width - corners.bottomRight.width,
      y: room.height - corners.bottomRight.height,
      ...corners.bottomRight,
    });
  }
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const past =
    right <= free.left || box.x >= free.right || bottom <= free.top || box.y >= free.bottom;
  const under = over.some(
    (one) =>
      box.x >= one.x &&
      right <= one.x + one.width &&
      box.y >= one.y &&
      bottom <= one.y + one.height,
  );
  if (fresh && (past || under)) {
    return {
      dx:
        box.width <= free.right - free.left
          ? (free.left + free.right) / 2 - (box.x + box.width / 2)
          : free.left - box.x,
      dy:
        box.height <= free.bottom - free.top
          ? (free.top + free.bottom) / 2 - (box.y + box.height / 2)
          : free.top - box.y,
    };
  }
  // The least move that brings it inside the edges.
  let dx =
    box.x < free.left
      ? free.left - box.x
      : right > free.right
        ? Math.max(free.left - box.x, free.right - right)
        : 0;
  let dy =
    box.y < free.top
      ? free.top - box.y
      : bottom > free.bottom
        ? Math.max(free.top - box.y, free.bottom - bottom)
        : 0;
  // And clear of each corner it would stand under: aside or up and
  // down, the shorter way that leaves it inside the edges.
  for (const one of over) {
    const x = box.x + dx;
    const y = box.y + dy;
    const meets =
      x < one.x + one.width &&
      x + box.width > one.x &&
      y < one.y + one.height &&
      y + box.height > one.y;
    if (!meets) continue;
    const atLeft = one.x === 0;
    const atTop = one.y === 0;
    const aside = atLeft ? one.x + one.width - x : one.x - (x + box.width);
    const along = atTop ? one.y + one.height - y : one.y - (y + box.height);
    const asideFits = atLeft ? x + aside + box.width <= free.right : x + aside >= free.left;
    const alongFits = atTop ? y + along + box.height <= free.bottom : y + along >= free.top;
    const takeAside =
      asideFits && alongFits ? Math.abs(aside) <= Math.abs(along) : asideFits || !alongFits;
    if (takeAside) dx += aside;
    else dy += along;
  }
  return { dx, dy };
}

/** Where a field that opens at a block is hung: under it or over it, from its left edge or to its right one. */
export interface Hung {
  side: 'under' | 'over';
  from: 'left' | 'right';
}

/**
 * Where the field that opens at a block is hung so that it shows
 * whole: under its block, from that block's left edge, where there is
 * room; over its block where the canvas ends under it and more room
 * stands over it; and ending at its block's right edge where the
 * canvas ends at its right.
 *
 * @param block - Its block as it stands on the canvas now.
 * @param room - The canvas's room.
 * @param field - The room the field needs.
 */
export function hungAt(block: Rect, room: Size, field: Size): Hung {
  const under = room.height - (block.y + block.height);
  const over = block.y;
  const toRight = room.width - block.x;
  const toLeft = block.x + block.width;
  return {
    side: under >= field.height || under >= over ? 'under' : 'over',
    from: toRight >= field.width || toRight >= toLeft ? 'left' : 'right',
  };
}
