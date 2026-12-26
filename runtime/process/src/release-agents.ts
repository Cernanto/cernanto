// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// THE RELEASE'S OWN AGENTS, as a start asks of them. A package lies in
// a release where its id says, `<folder>/.cern/<name>.cern` in the
// folder the id names, as in every workspace. So which agents the
// release carries is read off its folders with no package opened, and
// the one package a start needs (the host job's own, an agent that
// boots from the release) is opened at its id's place: a process that
// asks either reads nothing of the release's other packages.

import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { readPackage } from './materialize/manifest.js';
import { PLATFORM_ROOTS, releasePackageFiles } from './materialize/release-packages.js';
import type { ReleasePackage } from './materialize/release-packages.js';

const PACKAGE_FOLDER = '.cern';
const PACKAGE_EXTENSION = '.cern';

/** The id a package's place in the release names. */
function idOfPlace(release: string, file: string): string {
  const parts = relative(release, file).split(sep);
  const name = parts.pop() ?? '';
  // The folder that holds the packages of the folder above it.
  parts.pop();
  return [...parts, name.slice(0, -PACKAGE_EXTENSION.length)].join('/');
}

/** The ids of the agents a release carries, sorted: read off the places
 * of its packages, none of them opened. */
export function releaseAgentIds(release: string): string[] {
  return releasePackageFiles(release)
    .map((file) => idOfPlace(release, file))
    .sort();
}

/** Where the release keeps the package of an id; nothing for an id that
 * names no place under the platform's own folders. */
function placeOf(release: string, agentId: string): string | undefined {
  const parts = agentId.split('/');
  const name = parts.pop();
  const [root] = parts;
  if (name === undefined || root === undefined || !PLATFORM_ROOTS.includes(root)) return undefined;
  // An id names folders and a file by its own segments, and no segment
  // leads out of the release.
  const leadsOut = (part: string): boolean =>
    part === '' || part === '.' || part === '..' || part.includes('\\') || part.includes(sep);
  if ([...parts, name].some(leadsOut)) return undefined;
  return join(release, ...parts, PACKAGE_FOLDER, `${name}${PACKAGE_EXTENSION}`);
}

/** The release's own package of an agent, opened at its id's place;
 * nothing when the release carries none. A package that lies there
 * under another id's name is no package of this one, and is refused in
 * words that name both. */
export function releasePackageOf(release: string, agentId: string): ReleasePackage | undefined {
  const file = placeOf(release, agentId);
  if (file === undefined || !existsSync(file)) return undefined;
  const bytes = readFileSync(file);
  const pkg = readPackage(bytes);
  if (pkg.manifest.name !== agentId)
    throw new Error(
      `${file} holds the package of ${pkg.manifest.name}, not of ${agentId}: a package lies in the release where its id says`,
    );
  return { file, bytes, pkg };
}
