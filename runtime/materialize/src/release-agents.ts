// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Only the child unpacks packages and checks their declarations.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import type { Installation } from '@cernanto/runtime-lib/host';
import { AGENT_BIN, MATERIALIZE_DIR } from './release-layout.js';

/** The agent trees of a release, in the order they are read: one, the
 * platform's. */
const PLATFORM_ROOTS: readonly string[] = ['cernanto'];

function* packageFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    // A dot folder is a tool's state; .cern/ alone holds packages.
    if (name.startsWith('.') && name !== '.cern') continue;
    if (statSync(path).isDirectory()) {
      yield* packageFiles(path);
    } else if (basename(dir) === '.cern' && name.endsWith('.cern')) {
      yield path;
    }
  }
}

/** Every platform package file a release carries, in a stable order. */
export function releasePackageFiles(releaseDir: string): string[] {
  const files: string[] = [];
  for (const root of PLATFORM_ROOTS) {
    const dir = join(releaseDir, root);
    if (!existsSync(dir)) continue;
    files.push(...packageFiles(dir));
  }
  return files;
}

const PACKAGE_FOLDER = '.cern';
const PACKAGE_EXTENSION = '.cern';

/** Where the release keeps the package of an id; nothing for an id that
 * names no place under the platform's own folders. */
export function placeOf(release: string, agentId: string): string | undefined {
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

/** The digest a plane knows a package by: the sha256 of its bytes as
 * the store holds them and an entry's `digest` names them (the manifest
 * digest inside the package identifies its content, not its bytes). */
export function blobDigestOf(held: { bytes: Buffer }): string {
  return `sha256:${createHash('sha256').update(held.bytes).digest('hex')}`;
}

/** The cernanto version a release runs as: its release.json, else 0.0.0. */
export function releaseVersionOf(releaseDir: string): string {
  const file = join(releaseDir, 'release.json');
  if (!existsSync(file)) return '0.0.0';
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version !== '' ? parsed.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

// The release supplies the only trusted program path. Only starting
// the host or checking a host digest needs its verified package type.
export function installation(folder: string): Installation {
  return {
    folder,
    program: join(folder, AGENT_BIN),
    version: releaseVersionOf(folder),
    hasAgent(id) {
      const file = placeOf(folder, id);
      return file !== undefined && statSync(file, { throwIfNoEntry: false })?.isFile() === true;
    },
    host: () => {
      const reader = join(folder, MATERIALIZE_DIR, 'release-facts.js');
      const text = execFileSync(process.execPath, [reader, '--host'], {
        encoding: 'utf8',
        timeout: 30_000,
      });
      return (JSON.parse(text) as { type: string; digest: string } | null) ?? undefined;
    },
  };
}
