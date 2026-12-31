// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The plane's storage determines which implementations of the three store interfaces it needs.
// Use the same table to select the right packages at installation and to bind an interface when
// multiple implementations are linked.

import { processFacts } from './facts.js';
import { STORE_IMPLEMENTORS } from './seam.js';

/** A `dynamodb:` URL selects the cloud store. All other locations use files. */
type StoreKind = 'files' | 'dynamodb';

/** Identify the store from the plane's location. */
export function storeKindOfPlace(place: string | undefined): StoreKind {
  return place?.startsWith('dynamodb:') === true ? 'dynamodb' : 'files';
}

/** Map each interface the plane controls to its implementation for this store. */
export function planeFit(store: StoreKind): Readonly<Record<string, string>> {
  return STORE_IMPLEMENTORS[store];
}

/** List every implementation of a plane-controlled interface across both storage backends. */
export function planeImplementors(): string[] {
  return [
    ...new Set([
      ...Object.values(STORE_IMPLEMENTORS.files),
      ...Object.values(STORE_IMPLEMENTORS.dynamodb),
    ]),
  ].sort();
}

/**
 * Skip only the store implementations this machine doesn't use. All other packages apply to
 * both backends.
 */
export function leftOutOn(store: StoreKind): string[] {
  const fits = new Set(Object.values(planeFit(store)));
  return planeImplementors().filter((id) => !fits.has(id));
}

/**
 * Read the process's store settings, falling back to the URL. Test processes receive the same
 * information as other processes.
 */
export function processFit(): Readonly<Record<string, string>> {
  const facts = processFacts();
  const store: StoreKind =
    facts.store === 'dynamodb-s3'
      ? 'dynamodb'
      : facts.store === 'files-sqlite'
        ? 'files'
        : storeKindOfPlace(facts.storeUrl);
  return planeFit(store);
}

/**
 * Choose the implementation for the plane's store, even when all implementations are linked in
 * a development workspace. Return its ID even if none is linked so the caller can report what
 * is missing. Mark a lone incompatible implementation as `misinstalled` to avoid writing to the
 * wrong store. Leave other interfaces to the operator's default.
 */
export function planeBinding(
  interfaceId: string,
  linked: readonly string[] = [],
): { implementor: string; misinstalled?: string } | undefined {
  const fits = processFit()[interfaceId];
  if (fits === undefined) return undefined;
  const [only] = linked;
  if (linked.length === 1 && only !== undefined && only !== fits) {
    return { implementor: fits, misinstalled: only };
  }
  return { implementor: fits };
}
