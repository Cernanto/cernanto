// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { lazy, Suspense, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import { Quiet } from './ui.js';

// A Markdown text is drawn from the editor's own parser, and the editor
// is the heaviest thing the UI carries: the drawing is a file of its
// own beside the editor's, asked for when a text is first shown drawn.

type ViewModule = typeof import('./markdown-view.js');

/** The view's code, once the browser holds it. */
let held: ViewModule['default'] | undefined;

const load = async (): Promise<ViewModule> => {
  const module = await import('./markdown-view.js');
  held = module.default;
  return module;
};

const View = lazy(load);

/**
 * Asks for the view's own code ahead of the first text that is drawn
 * with it. A screen that opens on a text says so as its address is
 * read, so the code is at hand when the text arrives: asked for at the
 * first drawing, it would wait for a connection behind the reads every
 * page makes of the plane.
 */
export function loadMarkdownView(): void {
  void load().catch(() => undefined);
}

export type { Follow, Followed } from './markdown-view.js';

/**
 * A Markdown text, drawn: headings, lists, tables and blocks of code.
 * WHERE THE VIEW'S CODE IS LOADED, THE TEXT IS DRAWN AT ONCE. A text
 * that goes through the waiting place shows its "Opening…" first even
 * for code the browser already holds, and what follows a waiting place
 * is held back a moment so that it does not flicker: a third of a
 * second in which a text that was ready is not on the page.
 */
export function Markdown(props: ComponentProps<typeof View>): ReactNode {
  // Fixed for as long as this text stands, so the view under it is never exchanged for another.
  const [Now] = useState(() => held);
  if (Now !== undefined) return <Now {...props} />;
  return (
    <Suspense fallback={<Quiet>Opening…</Quiet>}>
      <View {...props} />
    </Suspense>
  );
}
