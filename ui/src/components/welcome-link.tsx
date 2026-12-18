// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { holdsWelcome, WELCOME } from '../model/notebook.js';
import { ALL_NAMESPACES, NAMESPACE } from '../state/namespace.js';
import { cx } from './ui.js';

/** The way to the notebook that leads a newcomer to a first reply, for a
 * screen that has nothing of theirs to show yet. It is there where the
 * page's namespace holds that notebook, and nowhere else. */
export function WelcomeLink({ className }: { className?: string }): ReactNode {
  if (ALL_NAMESPACES || !holdsWelcome(NAMESPACE)) return null;
  return (
    <Link
      to="/notebooks/$"
      params={{ _splat: `${WELCOME.origin}/${WELCOME.name}` }}
      className={cx('font-medium text-accent-text hover:underline', className)}
    >
      Start with the Welcome notebook
    </Link>
  );
}
