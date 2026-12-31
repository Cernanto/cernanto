// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The release's own packages as a release carries them: every `.cern`
// under the release's agent tree (`cernanto/`), each beside its source
// under `.cern/`. The materialize reads them for a seed dependency's
// facts (its type, its functions, its contract) and the host job boots the
// plane's first processes from them.

import { existsSync, readFileSync } from 'node:fs';
import { readPackage, type ReadPackage } from './manifest.js';
import { placeOf, releasePackageFiles } from '../release-agents.js';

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

export interface ReleasePackage {
  file: string;
  bytes: Buffer;
  pkg: ReadPackage;
}

/** The release's platform packages read and indexed by agent id. */
export function releasePackages(releaseDir: string): Map<string, ReleasePackage> {
  const index = new Map<string, ReleasePackage>();
  for (const file of releasePackageFiles(releaseDir)) {
    const bytes = readFileSync(file);
    const pkg = readPackage(bytes);
    const twin = index.get(pkg.manifest.name);
    if (twin !== undefined) {
      throw new Error(
        `${pkg.manifest.name} is placed twice in the release: ${twin.file} and ${file}`,
      );
    }
    index.set(pkg.manifest.name, { file, bytes, pkg });
  }
  return index;
}
