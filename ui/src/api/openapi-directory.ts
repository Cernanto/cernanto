// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { request as sendRequest } from './transport.js';
import { directoryDocuments, OPENAPI_DIRECTORY_LIST } from '@cernanto/package-format/browser';
import type { DirectoryDocument } from '@cernanto/package-format/browser';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

// Jentic's directory of public OpenAPI documents, read by the browser
// itself: one list of every document, a file on GitHub. Nothing of the
// plane goes with the read, and nothing typed either: the list is
// searched here, by the client kit's reader, as `cernanto search`
// searches it.

/** Every document of the directory. */
export async function readOpenApiDirectory(signal?: AbortSignal): Promise<DirectoryDocument[]> {
  const response = await sendRequest(OPENAPI_DIRECTORY_LIST, {
    ...(signal === undefined ? {} : { signal }),
    credentials: 'omit',
  });
  if (!response.ok) throw new Error(`The directory returned HTTP ${String(response.status)}.`);
  return directoryDocuments((await response.json()) as unknown);
}

/** The directory's documents, read when a field that searches them is
 * opened and kept as long as GitHub lets its own copy stand. */
export function useOpenApiDirectory(enabled: boolean): UseQueryResult<DirectoryDocument[]> {
  return useQuery({
    queryKey: ['openapi-directory'],
    queryFn: ({ signal }) => readOpenApiDirectory(signal),
    enabled,
    staleTime: 300_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
