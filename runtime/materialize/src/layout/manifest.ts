// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The package kit owns the archive, paths, integrity, pins and locks.
// Supply defaults for the two optional lists the materializer iterates.
import { readCernPackage } from '@cernanto/package-format';
import type {
  CernPackage,
  PackageManifest as Manifest,
  PackageTests as Tests,
} from '@cernanto/package-format';

export type AgentType = Manifest['type'];
export type Onboarding = NonNullable<Manifest['openapi'][string]['onboarding']>;
export type PackageTests = Tests & { mocks: NonNullable<Tests['mocks']> };
export type PackageManifest = Manifest & {
  implements: NonNullable<Manifest['implements']>;
  tests?: PackageTests | undefined;
};
export type ReadPackage = CernPackage & { manifest: PackageManifest };

export function isLoopPackage(manifest: Pick<Manifest, 'target'>): boolean {
  return manifest.target.language === 'english' && manifest.target.runtime === 'loop';
}

export function readPackage(bytes: Buffer): ReadPackage {
  const pkg = readCernPackage(bytes, { keepLocks: true });
  const { manifest } = pkg;
  if (isLoopPackage(manifest) && manifest.type !== 'task')
    throw new Error("a loop agent's type is task");
  const tests = manifest.tests;
  return {
    ...pkg,
    manifest: {
      ...manifest,
      implements: manifest.implements ?? [],
      tests: tests === undefined ? undefined : { ...tests, mocks: tests.mocks ?? [] },
    },
  };
}
