// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { z } from 'zod';

import { REGISTRY_NAME_PATTERN } from './naming.js';
import { RELEASE_VERSION_PATTERN } from './version.js';

// The registry protocol: the gate's request and response shapes and the
// public index file shapes, shared by the cli and the gate so both
// sides parse one truth. Reads are static files on the packages host;
// the gate serves identity and writes. Paths carry the protocol
// version; the hosts stay unversioned.

export const REGISTRY_GATE_DEFAULT = 'https://registry.cernanto.com';
export const REGISTRY_INDEX_DEFAULT = 'https://packages.cernanto.com';

/** Where a package's per-name index file lives on the packages host. */
export function registryIndexPath(name: string): string {
  return `/index/v1/${name}.json`;
}

/** Where a package blob lives: digest-named, names live in the index. */
export function registryBlobPath(packageDigest: string): string {
  return `/blobs/${packageDigest.replace(':', '-')}.cern`;
}

export function registryStatsPath(name: string): string {
  return `/stats/v1/${name}.json`;
}

export const REGISTRY_SUMMARY_PATH = '/index/v1/packages.json';
export const REGISTRY_META_PATH = '/meta/v1/registry.json';

// --- package references --------------------------------------------------

/** Splits `acme/fact-check@^1.2.0` into the id and the range; an id
 * with no range means `latest`. */
export function parsePackageRef(ref: string): { name: string; range: string } | undefined {
  const at = ref.lastIndexOf('@');
  const name = at === -1 ? ref : ref.slice(0, at);
  const range = at === -1 ? 'latest' : ref.slice(at + 1);
  if (!REGISTRY_NAME_PATTERN.test(name)) return undefined;
  if (range !== 'latest' && range !== '*') {
    const floor = range.startsWith('^') || range.startsWith('~') ? range.slice(1) : range;
    if (!RELEASE_VERSION_PATTERN.test(floor)) return undefined;
  }
  return { name, range };
}

// --- the gate's request and response shapes ------------------------------

export const registryErrorSchema = z.looseObject({
  error: z.looseObject({ code: z.string().min(1), message: z.string().min(1) }),
});

/** Public login configuration: the CLI builds the GitHub authorize url
 * from it (the client id is public by OAuth design). */
export const loginConfigSchema = z.looseObject({
  clientId: z.string().min(1),
  authorizeUrl: z.string().min(1),
});

export const loginRequestSchema = z.object({
  code: z.string().min(1),
  redirectUri: z.string().min(1),
});

export const publisherViewSchema = z.looseObject({
  publisherId: z.string().min(1),
  login: z.string().min(1),
  email: z.string().min(1).optional(),
});

export const loginResponseSchema = z.looseObject({
  token: z.string().min(1),
  publisher: publisherViewSchema,
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const tokenScopesSchema = z.looseObject({
  namespaces: z.array(z.string().min(1)).optional(),
  actions: z.array(z.enum(['publish', 'yank', 'org'])).optional(),
});
export type TokenScopes = z.infer<typeof tokenScopesSchema>;

export const tokenCreateRequestSchema = z.object({
  name: z.string().min(1),
  expiresInDays: z.number().int().positive().optional(),
  scopes: tokenScopesSchema.optional(),
});

export const tokenCreatedSchema = z.looseObject({
  tokenId: z.string().min(1),
  token: z.string().min(1),
});
export type TokenCreated = z.infer<typeof tokenCreatedSchema>;

export const listedTokenSchema = z.looseObject({
  tokenId: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string().min(1),
  expiresAt: z.string().min(1).optional(),
  scopes: tokenScopesSchema.optional(),
});
export type ListedToken = z.infer<typeof listedTokenSchema>;

export const memberRequestSchema = z.object({
  login: z.string().min(1),
  role: z.enum(['owner', 'publisher']),
});

export const publishBeginRequestSchema = z.object({
  name: z.string().regex(REGISTRY_NAME_PATTERN),
  version: z.string().regex(RELEASE_VERSION_PATTERN),
  size: z.number().int().positive(),
});

export const publishBeginResponseSchema = z.looseObject({
  publishId: z.string().min(1),
  uploadUrl: z.string().min(1),
});

export const publishCommitRequestSchema = z.object({
  publishId: z.string().min(1),
});

export const publishCommitResponseSchema = z.looseObject({
  name: z.string().min(1),
  version: z.string().min(1),
  packageDigest: z.string().min(1),
});
export type PublishCommitResponse = z.infer<typeof publishCommitResponseSchema>;

export const yankRequestSchema = z.object({ reason: z.string().min(1).optional() });
export const deprecateRequestSchema = z.object({ message: z.string().min(1) });

export const starResponseSchema = z.looseObject({
  starred: z.boolean(),
  stars: z.number().int().nonnegative(),
});

export const reportRequestSchema = z.object({
  package: z.string().min(1),
  reason: z.string().min(1),
});

// --- the public index file shapes ----------------------------------------

export const indexPlatformSchema = z.union([
  z.literal('any'),
  z.looseObject({
    os: z.string().min(1),
    cpu: z.string().min(1),
    libc: z.string().min(1).optional(),
  }),
]);

export const indexVersionSchema = z.looseObject({
  version: z.string().min(1),
  packageDigest: z.string().min(1),
  /** Path on the packages host (`/blobs/...`), joined to the index
   * base by the client, so mirrors relocate freely. */
  url: z.string().min(1),
  size: z.number().int().nonnegative(),
  publishedAt: z.string().min(1),
  platform: indexPlatformSchema.default('any'),
  contractHash: z.string().min(1).optional(),
  uses: z.array(z.string().min(1)).default([]),
  /** The agent type the package carries (service when absent). */
  type: z.string().min(1).optional(),
  /** The contract hash each dependency was built against, by id:
   * what an install's closure walk resolves a dependency by. */
  usesContracts: z.record(z.string(), z.string()).optional(),
  /** The interfaces the package implements, each with the contract
   * hash it was held to where the entry states one: an implementor's
   * interface is a dependency of its install too. */
  implements: z
    .array(z.looseObject({ id: z.string().min(1), contractHash: z.string().min(1).optional() }))
    .optional(),
  /** The previous contracts this version is additive over: a
   * consumer pinned to any of them installs it without a recompile. */
  contractCompatibleWith: z.array(z.string().min(1)).optional(),
  /** The SPDX license expression the package's manifest states. */
  license: z.string().min(1).optional(),
  yanked: z.boolean().optional(),
});

export const packageIndexSchema = z.looseObject({
  indexFormat: z.literal(1),
  name: z.string().min(1),
  latest: z.string().min(1).optional(),
  deprecated: z.string().min(1).optional(),
  versions: z.array(indexVersionSchema).default([]),
});
export type PackageIndex = z.infer<typeof packageIndexSchema>;

export const summaryEntrySchema = z.looseObject({
  name: z.string().min(1),
  description: z.string().min(1).optional(),
  keywords: z.array(z.string().min(1)).default([]),
  latest: z.string().min(1),
  /** The latest version's license, for the listing. */
  license: z.string().min(1).optional(),
  downloads: z.number().int().nonnegative().default(0),
  stars: z.number().int().nonnegative().default(0),
  publishedAt: z.string().min(1),
});
export type SummaryEntry = z.infer<typeof summaryEntrySchema>;

export const packagesSummarySchema = z.looseObject({
  indexFormat: z.literal(1),
  generatedAt: z.string().min(1),
  packages: z.array(summaryEntrySchema).default([]),
});
export type PackagesSummary = z.infer<typeof packagesSummarySchema>;

/** Ranks the summaries for a free-text query: token hits over name,
 * keywords and description, then popularity, then recency. Search is
 * client-side over the static summary by design; this matcher is the
 * one ranking every client shares. */
export function searchSummary(summary: PackagesSummary, query: string): SummaryEntry[] {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return [];
  const scored = summary.packages.flatMap((entry) => {
    const score = hitsOf(tokens, entry.name, entry.keywords, entry.description);
    return score > 0 ? [{ entry, score }] : [];
  });
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.entry.downloads - a.entry.downloads ||
      b.entry.stars - a.entry.stars ||
      b.entry.publishedAt.localeCompare(a.entry.publishedAt),
  );
  return scored.map((one) => one.entry);
}

/** The words of a query a search counts hits of. */
function tokensOf(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

/** How well a name, its keywords and its description answer a query's
 * words: a hit in the name counts most, one in the description least. */
function hitsOf(
  tokens: readonly string[],
  named: string,
  keyworded: readonly string[],
  described: string | undefined,
): number {
  const name = named.toLowerCase();
  const keywords = keyworded.map((keyword) => keyword.toLowerCase());
  const description = (described ?? '').toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (name === token || name.endsWith(`/${token}`)) score += 8;
    else if (name.includes(token)) score += 5;
    if (keywords.includes(token)) score += 3;
    else if (keywords.some((keyword) => keyword.includes(token))) score += 2;
    // A description hit needs a word, not a particle: "it" is in
    // every description.
    if (token.length >= 3 && description.includes(token)) score += 1;
  }
  return score;
}

/** An agent a plane runs, as a search reads it: its id and what its
 * package says it does. */
export interface SearchedAgent {
  id: string;
  description?: string | undefined;
}

/**
 * Ranks a plane's agents for a free-text query, as the registry's
 * packages are ranked: a hit in an agent's id before a hit in its
 * description, the agents that answer alike in the order given.
 *
 * @param agents - The agents to search, in the order a tie keeps.
 * @param query - What is searched for.
 * @returns The agents that answer the query, the best first; none for a query with no word.
 * @example
 * searchAgents([{ id: 'shop/counter', description: 'Hands out queue numbers.' }], 'queue');
 * // => [{ id: 'shop/counter', description: 'Hands out queue numbers.' }]
 */
export function searchAgents<Agent extends SearchedAgent>(
  agents: readonly Agent[],
  query: string,
): Agent[] {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return [];
  const scored = agents.flatMap((agent, place) => {
    const score = hitsOf(tokens, agent.id, [], agent.description);
    return score > 0 ? [{ agent, score, place }] : [];
  });
  scored.sort((a, b) => b.score - a.score || a.place - b.place);
  return scored.map((one) => one.agent);
}
