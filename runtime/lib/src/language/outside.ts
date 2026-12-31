// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1

// OpenAPI operations and MCP tools use HTTP. The runtime journals the fetches. The helpers in
// lanes/openapi/http.ts and lanes/mcp/protocol.ts return either the result or a terminal
// refusal. Throw retryable errors for transient failures so the caller can issue a fresh
// request.

/** One attempt returns either a result or a terminal refusal. */
export type OutsideOutcome<T> =
  | { ok: T }
  | {
      failed: {
        kind: 'terminal';
        message: string;
        /**
         * Preserve the HTTP status so the caller can recognize authentication failures (401 or
         * 403).
         */
        status?: number;
        /**
         * A sign-in challenge from an MCP server may include a resource metadata URL. Refresh
         * the credentials or sign in before retrying.
         */
        signIn?: { resourceMetadataUrl?: string };
      };
    };
