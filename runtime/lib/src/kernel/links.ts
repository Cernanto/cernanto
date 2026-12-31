// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// Ask Node to create the link and use the result to decide whether to fall back. For
// directories, `junction` uses a junction where required and a symbolic link elsewhere. For
// files, keep a copy up to date if the system refuses a link.

import {
  lstatSync,
  readFileSync,
  readlinkSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';

/**
 * Some systems normalize link targets. If the stored path differs, compare device and inode to
 * find out whether both paths reach the same entry.
 */
function leadsTo(link: string, target: string): boolean {
  if (readlinkSync(link) === target) return true;
  try {
    const there = statSync(link, { bigint: true });
    const wanted = statSync(target, { bigint: true });
    return there.dev === wanted.dev && there.ino === wanted.ino;
  } catch {
    // The link may be dangling or the target may not exist yet.
    return false;
  }
}

/**
 * Reuse a link to the right directory and replace stale links. Never overwrite a regular file
 * or directory.
 */
export function linkFolder(target: string, link: string): void {
  try {
    if (!lstatSync(link).isSymbolicLink())
      throw new Error(`${link} is not a link; remove it so the link can be made`);
    if (leadsTo(link, target)) return;
    unlinkSync(link);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  symlinkSync(target, link, 'junction');
}

/** Write the copy only if it's missing or its contents differ. */
export function copyWhenMoved(target: string, link: string): void {
  const wanted = readFileSync(target);
  try {
    if (readFileSync(link).equals(wanted)) return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  writeFileSync(link, wanted);
}

/** Errors that mean the system or account doesn't support creating this link. */
function refused(error: unknown): boolean {
  return ['EPERM', 'EACCES', 'ENOSYS', 'UNKNOWN'].includes(
    (error as NodeJS.ErrnoException).code ?? '',
  );
}

/** A link at a path to a file: a symbolic link, kept when it already
 * leads there and replaced when it leads elsewhere; where the system
 * refuses the link, a copy of the file, written again when the file
 * it copies moved. */
export function linkFile(target: string, link: string): void {
  try {
    if (lstatSync(link).isSymbolicLink()) {
      if (leadsTo(link, target)) return;
      unlinkSync(link);
    } else {
      // A copy from a system that refuses the link: kept current.
      copyWhenMoved(target, link);
      return;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  try {
    symlinkSync(target, link, 'file');
  } catch (error) {
    if (!refused(error)) throw error;
    copyWhenMoved(target, link);
  }
}
