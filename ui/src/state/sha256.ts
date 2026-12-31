// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { sha256Hex } from '../shared/sha256.js';
export { sha256Hex };

/** A package's digest: `sha256:` and the hex of its bytes. */
export async function packageDigest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  // A browser gives its own hash to a secure page alone, whatever the types say.
  const subtle = (window.crypto as { subtle?: SubtleCrypto }).subtle;
  if (window.isSecureContext && subtle !== undefined) {
    const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
    return `sha256:${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }
  return `sha256:${sha256Hex(bytes)}`;
}
