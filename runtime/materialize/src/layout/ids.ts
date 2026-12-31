// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The two forms of an agent's id, where the materialize lays a package
// out. A package holds the ids its source wrote: its own name, its
// uses, its mocks, what it implements. The plane keeps every agent
// under its whole id, the namespace it stands in, a slash and the id
// its package carries; a platform agent's id is whole as it is, in
// every namespace. No text tells one form from the other, so one table
// is made for each package laid out, by that package's own namespace:
// what the package's code sees (a stub's file, an accessor's name, what
// the os module answers) is named from the id as written, and whatever
// is asked of the plane or handed to the runtime goes by the whole one.

import {
  agentOfWholeId,
  DEFAULT_NAMESPACE,
  PLATFORM_NAMESPACE,
  wholeIdOf,
} from '@cernanto/runtime-lib/serve';

/** How a platform agent's id begins. */
export const PLATFORM_PREFIX: string = `${PLATFORM_NAMESPACE}/`;

/** The namespace a whole id stands in: the platform's for a platform
 * agent's id, the id's first segment for any other.
 * @param wholeId - An agent's whole id, as a launch or a record names it.
 * @returns The namespace's name.
 * @example namespaceOfWholeId('staging/desk/router'); // 'staging'
 */
export function namespaceOfWholeId(wholeId: string): string {
  return agentOfWholeId(wholeId).namespace;
}

/** One package's ids, both ways. */
export interface PackageIds {
  /** The namespace the package's ids are read in. */
  readonly namespace: string;
  /** The whole id of an id the package wrote. */
  whole(written: string): string;
}

/** The table of one package's ids. EVERY PACKAGE IS LAID OUT IN A
 * NAMESPACE, BY THE SAME CODE, AND THERE IS NO LAYOUT WITH NONE: a
 * package named under the platform's prefix is the platform's wherever
 * it is laid out, a module of the platform linked into an agent of a
 * namespace among them, and its namespace is the platform's; any other
 * package is read in the namespace of the copy it is laid out for, and
 * in the namespace of whoever names none when none is named.
 * @param packageName - The name the package's manifest carries.
 * @param namespace - The namespace of the copy the package is laid out for.
 * @returns The package's ids.
 * @example idsOfPackage('desk/triage', 'staging').whole('desk/router'); // 'staging/desk/router'
 */
export function idsOfPackage(packageName: string, namespace: string | undefined): PackageIds {
  const stands = packageName.startsWith(PLATFORM_PREFIX)
    ? PLATFORM_NAMESPACE
    : (namespace ?? DEFAULT_NAMESPACE);
  return { namespace: stands, whole: (written) => wholeIdOf(stands, written) };
}

/** The ids of a package laid out by a caller that names no namespace. */
export const IN_THE_DEFAULT_NAMESPACE: PackageIds = idsOfPackage('', undefined);
