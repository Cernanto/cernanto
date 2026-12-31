// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

import { currentServer, browserPlatform, liveRequest } from './connection.js';

// A compile-time guard here keeps Vite from bundling the simulator
// or its worker for the installed distribution.
declare const __CERNANTO_DEMO__: boolean;
const website = typeof __CERNANTO_DEMO__ !== 'undefined' && __CERNANTO_DEMO__;

// Catalog requests never inherit the operator credential.
export const request: typeof fetch = async (input, init) =>
  website && browserPlatform
    ? (await import('../demo/gateway.js')).dispatch(input, init)
    : globalThis.fetch(input, init);

export const planeRequest: typeof fetch = currentServer ? liveRequest : request;

export function apiDocument(plane: string): string {
  return browserPlatform ? import.meta.env.BASE_URL + 'openapi.yaml' : plane;
}
