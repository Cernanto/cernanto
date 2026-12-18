// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { importAddress, importKind } from '@cernanto/package-format/browser';
import type { ImportTarget } from '@cernanto/package-format/browser';

import { plane, unwrap } from '../api/plane.js';
import { readPackageFile } from '../api/queries.js';
import * as gateway from '../gateway/sdk.gen.js';
import { MANIFEST } from '../model/package.js';
import type { PackageManifest } from '../model/package.js';
import { packageDigest } from './sha256.js';

/** A draft can be edited, but an executable package must be reviewed and installed by digest. */
export type PreparedImport =
  | { kind: 'notebook' | 'source'; file: string; text: string; directory?: string }
  | { kind: 'package'; file: string; digest: string; manifest: PackageManifest };

function staged(
  file: string,
  digest: string,
  manifest: PackageManifest | undefined,
): PreparedImport {
  if (
    !/^sha256:[a-f0-9]{64}$/.test(digest) ||
    !manifest ||
    typeof manifest.name !== 'string' ||
    !manifest.name
  ) {
    throw new Error(`Could not read the package manifest in ${file}.`);
  }
  return { kind: 'package', file, digest, manifest };
}

/** Resolve an explicit public link through the plane, never with a cross-origin browser request. */
export async function importLink(
  target: ImportTarget,
  address: string,
  signal: AbortSignal,
): Promise<PreparedImport[]> {
  const input = importAddress(address, target);
  const result = unwrap(
    await gateway.importFile({ client: plane, body: { url: input.url, target }, signal }),
    'file import',
  );
  if (result.kind !== input.kind || result.file !== input.file)
    throw new Error('The platform returned a different import.');
  if (result.kind === 'package') return [staged(result.file, result.digest ?? '', result.manifest)];
  if (!result.text?.trim()) throw new Error('The link did not return Markdown.');
  // Keep only the directory for explicit relative links. Never carry a query into the next import.
  return [
    {
      kind: result.kind,
      file: result.file,
      text: result.text,
      ...(target === 'notebook' ? { directory: new URL('.', input.url).href } : {}),
    },
  ];
}

/** Read local Markdown or stage the local archive for the same review as a remote package. */
export async function importLocal(
  target: ImportTarget,
  files: readonly File[],
  signal: AbortSignal,
): Promise<PreparedImport[]> {
  const checked = files.map((file) => {
    const kind = importKind(file.name);
    if (!kind || (kind === 'notebook') !== (target === 'notebook')) {
      throw new Error(
        `Choose ${target === 'agent' ? '.cern.md sources or .cern packages' : '.md or .markdown notebooks'}. Check ${file.name}.`,
      );
    }
    return { file, kind };
  });
  const result: PreparedImport[] = [];
  for (const { file, kind } of checked) {
    signal.throwIfAborted();
    const bytes = await file.arrayBuffer();
    if (kind !== 'package') {
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        throw new Error(`${file.name} is not UTF-8 Markdown.`);
      }
      if (!text.trim() || text.includes('\0'))
        throw new Error(`Choose nonempty Markdown for ${file.name}.`);
      result.push({ kind, file: file.name, text });
      continue;
    }
    const digest = await packageDigest(new Uint8Array(bytes));
    const path = { digest };
    const known = unwrap(await gateway.packageExists({ client: plane, path, signal }), file.name);
    if (!known.exists) {
      unwrap(await gateway.packagePut({ client: plane, path, body: file, signal }), file.name);
    }
    signal.throwIfAborted();
    const manifest = JSON.parse(await readPackageFile(digest, MANIFEST)) as PackageManifest;
    result.push(staged(file.name, digest, manifest));
  }
  return result;
}
