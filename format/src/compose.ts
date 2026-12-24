// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { PACKAGE_FORMAT, PACKAGE_TARGET, sha256Hex } from './package.js';
import type { PackageManifest, PackageManifestDraft } from './package.js';
import type { AgentType } from './package.js';
import { describeSource } from './describe.js';

// Composing a format 6 manifest from a compile's facts: what the author
// wrote on the source, what the compile chose, what it measured and who ran
// it. The record and the content digest are the writer's.

export interface ComposeInput {
  name: string;
  version: string;
  type: AgentType;
  /** What runs the package: a compiled agent's target when none is
   * given, and a loop's for a loop agent. */
  target?: { language: string; runtime: string };
  /** The source as compiled, verbatim. */
  source: string;
  /** The exported surface; absent for a worker. */
  contract?: string;
  functions?: string[];
  uses?: PackageManifest['uses'];
  implements?: PackageManifest['implements'];
  contractCompatibleWith?: string[];
  npm?: PackageManifest['npm'];
  openapi?: PackageManifest['openapi'];
  mcp?: PackageManifest['mcp'];
  /** The `file:` grants as written. */
  files?: string[];
  tests?: PackageManifest['tests'];
  license?: string;
  copyright?: string[];
  publisher?: string;
  provenance: PackageManifest['provenance'];
}

/** Composes the manifest a compile writes, before the writer adds the
 * record and the content digest. */
export function composePackageManifest(input: ComposeInput): PackageManifestDraft {
  const description = describeSource(input.source);
  const implementsSorted =
    input.implements === undefined || input.implements.length === 0
      ? undefined
      : [...input.implements].sort((a, b) => a.id.localeCompare(b.id));
  return {
    packageFormat: PACKAGE_FORMAT,
    name: input.name,
    version: input.version,
    type: input.type,
    target: { ...(input.target ?? PACKAGE_TARGET) },
    ...(description === undefined ? {} : { description }),
    ...(input.license === undefined ? {} : { license: input.license }),
    ...(input.copyright === undefined || input.copyright.length === 0
      ? {}
      : { copyright: [...input.copyright] }),
    ...(input.publisher === undefined ? {} : { publisher: input.publisher }),
    sourceHash: sha256Hex(input.source),
    ...(input.contract === undefined ? {} : { contractHash: sha256Hex(input.contract) }),
    ...(input.contractCompatibleWith === undefined || input.contractCompatibleWith.length === 0
      ? {}
      : { contractCompatibleWith: [...input.contractCompatibleWith] }),
    functions: [...(input.functions ?? [])],
    uses: Object.fromEntries(
      Object.entries(input.uses ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    ),
    ...(implementsSorted === undefined ? {} : { implements: implementsSorted }),
    npm: Object.fromEntries(Object.entries(input.npm ?? {}).sort(([a], [b]) => a.localeCompare(b))),
    openapi: { ...(input.openapi ?? {}) },
    mcp: { ...(input.mcp ?? {}) },
    files: [...(input.files ?? [])].sort(),
    ...(input.tests === undefined ? {} : { tests: input.tests }),
    provenance: input.provenance,
  };
}
