// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { useCallback, useMemo } from 'react';

import { DEFAULT_NAMESPACE } from '@cernanto/package-format/browser';

import { PLANE_ADDRESS } from '../api/plane.js';
import { PLANE_KINDS, planeOf } from '../model/plane.js';
import type { Plane, PlaneSaid } from '../model/plane.js';
import { NAMESPACE } from './namespace.js';
import { usePref } from './prefs.js';

// What this browser keeps of the plane a screen stands on: the kind
// the reader chose and their own name for it, under the address the
// browser reached the plane at. THE KIND FOLLOWS THE NAMESPACE: where
// staging and production share a plane, how carefully a screen acts is
// the namespace's to say, so a kind chosen on a page of a namespace
// other than `default` is kept for that namespace, and until one is
// chosen there the plane's own stands. The name is the plane's.

const NOTHING_SAID: unknown = null;

/**
 * The plane this screen stands on, with the function that keeps what
 * the reader says of it: a kind, a name, or both. What they leave out
 * stays as it was, and an empty name forgets the name.
 */
export function usePlane(): [Plane, (next: PlaneSaid) => void] {
  const [kept, change] = usePref<unknown>('plane', NOTHING_SAID);
  const [ownKind, keepOwnKind] = usePref<unknown>('namespace.kind', NOTHING_SAID);
  const own = NAMESPACE !== DEFAULT_NAMESPACE;
  const plane = useMemo(() => {
    const whole = planeOf(kept, PLANE_ADDRESS);
    const kind = own ? PLANE_KINDS.find((option) => option === ownKind) : undefined;
    return kind === undefined ? whole : { ...whole, kind, chosen: true };
  }, [kept, ownKind, own]);
  const say = useCallback(
    (said: PlaneSaid) => {
      // A kind said on a namespace's page is that namespace's.
      if (own && said.kind !== undefined) keepOwnKind(said.kind);
      const next: PlaneSaid = own
        ? { ...(said.name === undefined ? {} : { name: said.name }) }
        : said;
      if (own && next.name === undefined) return;
      change((previous: unknown) => {
        const held = planeOf(previous, PLANE_ADDRESS);
        const kind = next.kind ?? (held.chosen ? held.kind : undefined);
        const name = (next.name ?? held.name).trim();
        const said: PlaneSaid = {
          ...(kind === undefined ? {} : { kind }),
          ...(name === '' ? {} : { name }),
        };
        return said;
      });
    },
    [change, keepOwnKind, own],
  );
  return [plane, say];
}

interface OtherPlane {
  name: string;
  address: string;
}
const NO_PLANES: OtherPlane[] = [];

/** The top bar and Other platforms share one list of platform links on this origin. */
export function useOtherPlanes() {
  return usePref<OtherPlane[]>('planes', NO_PLANES);
}
