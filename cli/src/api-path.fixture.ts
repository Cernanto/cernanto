// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { GATEWAY_API } from './gateway-client.js';

/**
 * The path a request asked of a stand-in plane, as the API's document
 * writes it. An operation of the plane's API comes at the API's own
 * address under the plane's, so a path of the document asked beside
 * that address is no operation, and is answered as nothing.
 * @param pathname - The path the request came at.
 * @returns The document's path, or the path as it came for anything else.
 * @example apiPath('/api/cernanto/api/v1/ls'); // => '/v1/ls'
 */
export function apiPath(pathname: string): string {
  if (pathname.startsWith(`${GATEWAY_API}/`)) return pathname.slice(GATEWAY_API.length);
  return pathname.startsWith('/v1/') ? `/outside-the-api${pathname}` : pathname;
}
