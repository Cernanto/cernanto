// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import {
  REGISTRY_INDEX_DEFAULT,
  REGISTRY_SUMMARY_PATH,
  OPENAPI_DIRECTORY_LIST,
  MCP_REGISTRY,
} from '@cernanto/package-format/browser';
import type { Catalog } from './model.js';
import { Refusal } from './model.js';

const npm = [
  ['pdf-parse', '2.4.5', 'Read PDF documents and extract text'],
  ['zod', '4.6.7', 'TypeScript schema validation'],
  ['date-fns', '4.1.0', 'Date and time utilities'],
  ['lodash', '4.17.21', 'JavaScript utilities'],
  ['pg', '8.16.3', 'PostgreSQL database client for Node.js'],
  ['axios', '1.11.0', 'HTTP client'],
  ['papaparse', '5.5.3', 'CSV parser'],
  ['csv-parse', '7.0.0', 'Read CSV files'],
  ['csv-stringify', '6.6.0', 'Generate CSV tables from records'],
  ['pdf-lib', '1.17.1', 'Create PDF documents'],
  ['jimp', '1.6.0', 'Image manipulation'],
  ['stripe', '22.0.0', 'Payments and invoices'],
  ['googleapis', '182.0.0', 'Google APIs, Gmail and Drive'],
  ['@slack/web-api', '8.0.0', 'Slack API'],
  ['@modelcontextprotocol/sdk', '1.32.2', 'MCP client and server SDK'],
] as const;
const servers = [
  ['DeepWiki', 'https://mcp.deepwiki.com/mcp', 'Ask about public repo docs and code'],
  ['GitHub', 'https://api.githubcopilot.com/mcp/', 'Issues and pull requests'],
  ['Notion', 'https://mcp.notion.com/mcp', 'Notes and documents'],
  ['Linear', 'https://mcp.linear.app/mcp', 'Issues and teams'],
  ['Slack', 'https://mcp.slack.com/mcp', 'Messages and channels'],
] as const;
const apis = [
  ['open-meteo.com', 'Weather forecast', '1.0.0'],
  ['stripe.com', 'Payments', '2024-06-20'],
  ['github.com', 'GitHub repository API', '1.1.4'],
  ['frankfurter.app', 'Exchange rates', '1.0.0'],
  ['hubspot.com', 'HubSpot CRM', '3.0.0'],
] as const;
function matches(s: string, q: string) {
  const haystack = s.toLowerCase().replace(/[./_-]/g, ' ');
  const terms = q
    .toLowerCase()
    .trim()
    .replace(/[./_-]/g, ' ')
    .split(/\s+/);
  return terms.every((t) => {
    if (haystack.includes(t)) return true;
    if (t.length < 5) return false;
    // One omitted or transposed letter in the provider name.
    return haystack
      .split(' ')
      .some((name) =>
        Array.from({ length: name.length }).some(
          (_, i) =>
            name.slice(0, i) + name.slice(i + 1) === t ||
            name.slice(0, i) +
              name.slice(i + 1, i + 2) +
              name.slice(i, i + 1) +
              name.slice(i + 2) ===
              t,
        ),
      );
  });
}
const generatedAt = '2026-12-29T00:00:00Z';
export function catalogAnswer(cat: Catalog, url: URL): unknown {
  if (url.origin === REGISTRY_INDEX_DEFAULT) {
    const base = { indexFormat: 1, generatedAt };
    if (url.pathname === REGISTRY_SUMMARY_PATH)
      return {
        ...base,
        packages: Object.values(cat.packages)
          .filter((p) => !p.platform)
          .map((p) => ({
            name: p.id,
            latest: p.version,
            description: p.description,
            publishedAt: generatedAt,
          })),
      };
    const name = decodeURIComponent(url.pathname)
      .replace(/^\/index\/v1\//, '')
      .replace(/\.json$/, '');
    const pkg = cat.packages[name];
    if (!pkg?.digest || pkg.platform) throw new Refusal('No such sample package.', 404);
    return {
      ...base,
      name,
      latest: pkg.version,
      versions: [
        {
          version: pkg.version,
          type: pkg.type,
          uses: pkg.uses,
          url: 'demo:' + pkg.digest,
          packageDigest: pkg.digest,
          contractHash: pkg.contractHash,
          implements: pkg.implements,
          size: pkg.size,
          publishedAt: generatedAt,
        },
      ],
    };
  }
  if (url.origin === 'https://registry.npmjs.org' && url.pathname === '/-/v1/search')
    return {
      objects: npm
        .filter((row) => matches(row.join(' '), url.searchParams.get('text') ?? ''))
        .slice(0, 10)
        .map(([name, version, description]) => ({ package: { name, version, description } })),
    };
  if (url.href === OPENAPI_DIRECTORY_LIST)
    return {
      include: apis.map(([provider, title, version]) => ({
        name: title,
        url: OPENAPI_DIRECTORY_LIST.replace(
          /apis.json$/,
          provider + '/main/' + version + '/apis.json',
        ),
      })),
    };
  if (url.origin === MCP_REGISTRY && url.pathname === '/v0.1/servers')
    return {
      servers: servers
        .filter((row) => matches(row.join(' '), url.searchParams.get('search') ?? ''))
        .map(([name, address, description]) => ({
          server: { name, description, remotes: [{ type: 'streamable-http', url: address }] },
        })),
    };
  throw new Refusal('No remote lookups in demo mode.', 404);
}

// Only the packaged lookup can name a file. Do not treat user-supplied
// URLs as requests or infer a provider from a substring of an address.
export function picture(cat: Catalog, entry: string): string | undefined {
  // Skip the leading @ of a scoped npm name when removing its version.
  const at = entry.startsWith('npm:') ? entry.indexOf('@', 'npm:'.length + 1) : -1;
  const key = at < 0 ? entry : entry.slice(0, at);
  return Object.hasOwn(cat.icons, key) ? cat.icons[key] : undefined;
}
