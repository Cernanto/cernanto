// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { iconQuery } from '../api/queries.js';
import { asksPicture, drawnBox, laidToFill, pictureAsk, pictureSrc } from '../model/icon.js';
import type { Box } from '../model/icon.js';
import { KindMark, partyKind } from './party.js';

// THE PICTURE OF A THING AN AGENT USES, wherever the page shows the
// thing: on the Map, on a chip of the source's editor, and beside a
// result of a search. It is the same everywhere, since the plane keeps
// what it found: the picture of the thing's own site or publisher, and
// the mark of its kind where the plane found none and while it is
// asked.

/**
 * The address a thing's picture is drawn from, where the plane found
 * one; nothing where it found none, and while it is asked.
 *
 * @param entry - The entry as a source writes it.
 * @param options.digest - The package that names the entry, where one does.
 */
export function useThingPicture(
  entry: string,
  options: { digest?: string | undefined } = {},
): string | undefined {
  const asked = asksPicture(partyKind(entry));
  const ask = pictureAsk(entry, options.digest);
  const icon = useQuery({
    ...iconQuery(ask.entry, ask.digest),
    enabled: asked,
  });
  return asked ? pictureSrc(icon.data) : undefined;
}

/** An image as it was read: its own size, and where its drawing stands in it. */
interface Read {
  width: number;
  height: number;
  drawn: Box | undefined;
}

/** What was read of each picture, by its address: a picture stands in many places. */
const READ = new Map<string, Read>();

/** The largest side an image is read at: an icon is small, and a large one is read smaller. */
const READ_MOST = 96;

/** Reads where an image's drawing stands. An image that cannot be read is laid whole. */
function readPicture(image: HTMLImageElement): Read {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width === 0 || height === 0) return { width: 1, height: 1, drawn: undefined };
  const scale = Math.min(1, READ_MOST / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    if (pen === null) return { width, height, drawn: undefined };
    pen.drawImage(image, 0, 0, w, h);
    return { width: w, height: h, drawn: drawnBox(pen.getImageData(0, 0, w, h).data, w, h) };
  } catch {
    return { width, height, drawn: undefined };
  }
}

/**
 * A picture laid into a square place so that its own drawing fills it.
 * MANY AN ICON KEEPS AN EMPTY EDGE OF ITS OWN: laid whole, it reads as
 * a speck beside a mark that fills its place. A logo is drawn for a
 * light ground, so its plate is light in the dark look too.
 *
 * @param src - The address the picture is drawn from: its own bytes.
 * @param size - The side of its place.
 */
export function ThingImage({
  src,
  size,
  className = 'rounded-[4px]',
}: {
  src: string;
  size: number;
  className?: string;
}): ReactNode {
  const [read, setRead] = useState<Read | undefined>(() => READ.get(src));
  useEffect(() => {
    const known = READ.get(src);
    if (known !== undefined) {
      setRead(known);
      return undefined;
    }
    let left = false;
    const image = new Image();
    image.onload = () => {
      const now = readPicture(image);
      READ.set(src, now);
      if (!left) setRead(now);
    };
    image.src = src;
    return () => {
      left = true;
    };
  }, [src]);
  const laid =
    read?.drawn === undefined
      ? undefined
      : laidToFill({ width: read.width, height: read.height }, read.drawn, size);
  return (
    <span
      className={`thing-picture relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ${className}`}
      style={{ width: size, height: size }}
    >
      {laid === undefined ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className="object-contain"
          style={{ width: size, height: size }}
        />
      ) : (
        <img
          src={src}
          alt=""
          draggable={false}
          className="absolute max-w-none"
          style={{ width: laid.width, height: laid.height, left: laid.left, top: laid.top }}
        />
      )}
    </span>
  );
}

/**
 * A thing's picture in a line of text: a chip of what an agent uses, a
 * result of a search. Where the plane found no picture the mark of the
 * thing's kind stands in its place; a line that shows that mark already
 * asks for the picture alone, and shows nothing for none.
 */
export function ThingPicture({
  entry,
  digest,
  size = 20,
  alone = false,
}: {
  entry: string;
  digest?: string | undefined;
  size?: number;
  /** The picture by itself: nothing where the plane found none. */
  alone?: boolean;
}): ReactNode {
  const picture = useThingPicture(entry, { digest });
  const kind = partyKind(entry);
  if (picture !== undefined) return <ThingImage src={picture} size={size} />;
  return alone || kind === 'agent' ? null : <KindMark kind={kind} size={size} />;
}
