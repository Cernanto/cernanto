// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// What a trace no longer holds of a value. The runtime keeps a record
// of a call under a bound, and where it cut a value it leaves a note in
// its place: a value replaced whole, `[<n> bytes omitted]`; a text cut
// to its beginning, the note at its end; a whole field, `{ omitted:
// '<n> bytes' }`. A client that sends a recorded call again reads the
// notes here, so that nothing cut is ever sent as if it were whole.

/** A value replaced whole by the note. */
const NOTE = /^\[(\d+) bytes omitted\]$/;
/** A text cut to its beginning, the note at its end. */
const CUT = / \[(\d+) bytes omitted\]$/;
/** A whole field replaced by a record of one member. */
const FIELD = /^(\d+) bytes$/;

/**
 * The note the trace writes in place of a value it no longer holds.
 *
 * @param bytes - The bytes the note stands for.
 * @returns The note.
 * @example omittedNote(1712); // => '[1712 bytes omitted]'
 */
export function omittedNote(bytes: number): string {
  return `[${String(bytes)} bytes omitted]`;
}

/** Whether a value is a record of one member, `omitted`, saying bytes. */
function omittedField(value: object): boolean {
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'omitted') return false;
  const said = (value as { omitted?: unknown }).omitted;
  return typeof said === 'string' && FIELD.test(said);
}

/**
 * Whether a value is one the trace no longer holds: its note, a text
 * that ends with its note, or a field it replaced whole.
 *
 * @param value - A value read from a trace.
 * @returns Whether the value stands for one that was cut.
 * @example isOmitted('[1712 bytes omitted]'); // => true
 */
export function isOmitted(value: unknown): boolean {
  if (typeof value === 'string') return NOTE.test(value) || CUT.test(value);
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return omittedField(value);
  }
  return false;
}

/** One step into a value: a member's name or an item's number. */
export type PlaceStep = string | number;

/** Explicit paths belong to the outer trace record only. Older records
 * and standalone values still need the conservative notice check. */
export function traceOmissions(record: unknown): PlaceStep[][] | undefined {
  if (
    !record ||
    typeof record !== 'object' ||
    !('callId' in record) ||
    !('kind' in record) ||
    !('omittedPaths' in record)
  )
    return undefined;
  const paths = record.omittedPaths;
  if (
    !Array.isArray(paths) ||
    !paths.every(
      (path: unknown) =>
        Array.isArray(path) &&
        path.length > 0 &&
        path.every(
          (step: unknown) =>
            typeof step === 'string' ||
            (typeof step === 'number' && Number.isSafeInteger(step) && step >= 0),
        ),
    )
  )
    return undefined;
  return paths as PlaceStep[][];
}

/**
 * The places inside a value that the trace no longer holds, each by the
 * steps that reach it from the value; the value itself is the place of
 * no steps.
 *
 * @param value - A value read from a trace, a call's arguments.
 * @param source - Only a trace record can supply omission metadata. Treat
 * fields in a call's input as user data, even when they look like a record.
 * @returns The places, in the order a reader meets them.
 * @example omittedPlaces({ mail: { attachments: [{ bytes: '[1712 bytes omitted]' }] } }); // => [['mail', 'attachments', 0, 'bytes']]
 */
export function omittedPlaces(
  value: unknown,
  source: 'record' | 'input' = 'record',
): PlaceStep[][] {
  const explicit = source === 'record' ? traceOmissions(value) : undefined;
  if (explicit !== undefined) return explicit;
  const places: PlaceStep[][] = [];
  const walk = (inner: unknown, steps: PlaceStep[]): void => {
    if (isOmitted(inner)) {
      places.push(steps);
      return;
    }
    if (Array.isArray(inner)) {
      inner.forEach((item: unknown, index) => {
        walk(item, [...steps, index]);
      });
      return;
    }
    if (inner !== null && typeof inner === 'object') {
      for (const [key, item] of Object.entries(inner)) walk(item, [...steps, key]);
    }
  };
  walk(value, []);
  return places;
}

/**
 * A place as one dotted text, the way a reader names it: a member by
 * its name and an item by its number.
 *
 * @param steps - The steps that reach the place.
 * @param whole - What the place of no steps is called.
 * @returns The place's words.
 * @example placeWords(['mail', 'attachments', 0, 'bytes'], 'the arguments'); // => 'mail.attachments.0.bytes'
 */
export function placeWords(steps: readonly PlaceStep[], whole: string): string {
  return steps.length === 0 ? whole : steps.map(String).join('.');
}
