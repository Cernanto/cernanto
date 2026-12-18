// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// A FILE DROPPED WHERE NOTHING TAKES IT IS NOT OPENED IN THE UI'S
// PLACE. A browser shows a file dropped on a page as a page of its
// own, and the reader's screen, with what stood in a box, is gone. The
// places that take a file (a field of the send box, the coding
// assistant's box, the Source tab's editor) say so on the drag before
// it reaches the window; the window refuses the rest.

/** Whether what is dragged is files. */
function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer !== null && [...event.dataTransfer.types].includes('Files');
}

/**
 * Keeps the browser from opening a file dropped where nothing takes it.
 *
 * @param target - The window the page stands in.
 */
export function guardDrops(target: Window): void {
  target.addEventListener('dragover', (event) => {
    // A place that takes the file has already said so.
    if (!carriesFiles(event) || event.defaultPrevented) return;
    event.preventDefault();
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'none';
  });
  target.addEventListener('drop', (event) => {
    if (carriesFiles(event)) event.preventDefault();
  });
}
