// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { directoryProviderSite } from '@cernanto/package-format/browser';

// THE PICTURE OF A THING AN AGENT USES. The plane finds it, for an MCP
// server, an OpenAPI document and an npm package, as the thing's own
// site or its publisher shows it, and answers its bytes with their
// kind. The page draws it as a picture and as nothing else: a kind it
// does not know, and bytes that are no base64 text, are no picture.
// WHERE THE PLANE FOUND NONE, THE MARK OF THE THING'S KIND STANDS, as
// it does while the plane is asked: an npm package, an MCP server and
// an OpenAPI document each keep their own.

/** The kinds of picture the page draws. */
const KINDS = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/x-icon',
  'image/svg+xml',
]);

/** The most base64 text a picture holds: 128 kilobytes of bytes, and a margin. */
const MOST = 180_000;

/** Whether the plane is asked for a picture of an entry of this kind:
 * a file, a platform agent and an agent have the page's own. */
export function asksPicture(kind: string): boolean {
  return kind === 'mcp' || kind === 'openapi' || kind === 'npm';
}

/**
 * The address a picture is drawn from: its bytes themselves, written
 * as an address, which the page's content policy lets a picture have.
 *
 * @param icon - What the plane answered; nothing where it has no picture.
 * @returns The address, or nothing where the answer is no picture the page draws.
 * @example pictureSrc({ kind: 'image/png', data: 'iVBORw0KGgo=' }); // 'data:image/png;base64,iVBORw0KGgo='
 */
export function pictureSrc(
  icon: { kind?: unknown; data?: unknown } | null | undefined,
): string | undefined {
  if (icon === null || icon === undefined) return undefined;
  const { kind, data } = icon;
  if (typeof kind !== 'string' || !KINDS.has(kind)) return undefined;
  if (typeof data !== 'string' || data === '' || data.length > MOST) return undefined;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return undefined;
  return `data:${kind};base64,${data}`;
}

/**
 * What the plane is asked with for an entry's picture. A package that
 * names the entry is told with it, since an OpenAPI document's own
 * words are read from the package. A DOCUMENT OF THE PUBLIC DIRECTORY
 * IS ASKED BY ITS PROVIDER'S SITE, wherever it is shown: the directory
 * files each document under its provider's domain, and the host of the
 * document's address says only who keeps the directory, so a search's
 * result, a draft's new grant and a deployed agent's show one picture.
 *
 * @param entry - The entry as a source writes it.
 * @param digest - The package that names it, where one does.
 * @example
 * pictureAsk('npm:pg@^8', 'sha256:ab12'); // { entry: 'npm:pg@^8', digest: 'sha256:ab12' }
 */
export function pictureAsk(
  entry: string,
  digest: string | undefined,
): { entry: string; digest: string | undefined } {
  const site = directoryProviderSite(entry);
  return site === undefined ? { entry, digest } : { entry: `openapi:${site}`, digest: undefined };
}

/** A part of an image, in the image's own points. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How clear a point is before it counts as empty: an edge that fades
 * out is no part of the drawing. */
const CLEAR = 24;

/**
 * Where the drawing of a picture stands inside its image: the smallest
 * box that holds every point that is not clear. MANY AN ICON KEEPS AN
 * EMPTY EDGE OF ITS OWN, and one laid whole into a small place reads
 * as a speck beside a mark that fills its place.
 *
 * @param points - The image's points, four numbers each, the fourth how solid the point is.
 * @param width - How many points a row of the image holds.
 * @param height - How many rows it holds.
 * @returns The drawing's box; nothing for an image that is clear all over.
 */
export function drawnBox(
  points: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
): Box | undefined {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((points[(y * width + x) * 4 + 3] ?? 0) <= CLEAR) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < left || bottom < top) return undefined;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** The most a picture is enlarged to fill its place: a drawing that is
 * a speck in its image stays small, and is not blown into a blur. */
const MOST_ENLARGED = 2;

/**
 * How an image is laid so that its drawing fills a square place: the
 * image's size on the page, and where its corner stands against the
 * place's own, the drawing in the middle. An image whose drawing
 * reaches its edges is laid whole, as it would be with no reading.
 *
 * @param image - The image's own size.
 * @param drawn - Where its drawing stands in it.
 * @param place - The side of the square it is laid into.
 */
export function laidToFill(
  image: { width: number; height: number },
  drawn: Box,
  place: number,
): { width: number; height: number; left: number; top: number } {
  const whole = place / Math.max(image.width, image.height);
  const filled = place / Math.max(drawn.width, drawn.height);
  const scale = Math.min(filled, whole * MOST_ENLARGED);
  return {
    width: image.width * scale,
    height: image.height * scale,
    left: (place - drawn.width * scale) / 2 - drawn.x * scale,
    top: (place - drawn.height * scale) / 2 - drawn.y * scale,
  };
}
