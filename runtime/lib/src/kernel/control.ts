// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// The control folder: the one place under a working folder where the
// words of a process that cannot speak to the plane land: the pause's
// `prepared`, `resumed` and `failed` (pause.ts), written by a process
// whose connection is closed, and the error stream the launcher opens
// for a copy before it ever connects. Every other word rides the plane
// (plane.ts, fence.ts, copy-entry.ts).

import { join } from 'node:path';

/** The folder under a working folder where the words land. */
export const CONTROL_FOLDER = 'control';

export const ADDRESS_FILE = 'address';

/** Copies share a directory. Copy zero keeps the unsuffixed name. */
export function copyFile(name: string, copy: number | undefined): string {
  return copy === undefined || copy === 0 ? name : name + '-c' + String(copy);
}

export function errorFileOf(copy: number): string {
  return join(CONTROL_FOLDER, copyFile('stderr', copy));
}
export function addressFileOf(copy: number): string {
  return join(CONTROL_FOLDER, copyFile(ADDRESS_FILE, copy));
}
