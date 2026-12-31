// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { listenForRefresh, queryClient } from './api/queries.js';
import { framed } from './api/connection.js';
import { guardDrops } from './app/drop-guard.js';
import { router } from './app/router.js';
import { followPageTheme } from './state/theme.js';
import './styles/app.css';

const root = document.getElementById('root');
if (root !== null) {
  // frameElement is null for a cross-origin parent. Only the dedicated
  // simulator document may appear in a first-party article.
  if (
    window.top !== window.self &&
    !(framed && window.parent === window.top && window.frameElement)
  ) {
    // No other site frames the UI: on the machine itself a request needs
    // no token, so a page that framed it could borrow the reader's clicks.
    root.textContent = 'The Cernanto UI does not open inside another page.';
  } else {
    if (window.frameElement) followPageTheme(window.frameElement.ownerDocument.documentElement);
    listenForRefresh();
    guardDrops(window);
    createRoot(root).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </StrictMode>,
    );
  }
}
