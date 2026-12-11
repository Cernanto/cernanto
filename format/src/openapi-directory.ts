// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// Jentic's directory of public OpenAPI documents as a source's grants
// are searched in it, by every client alike: a repository on GitHub
// that holds one document per provider, API and version, each in a
// folder of its own, and one list of them all. A client reads the list
// whole and searches it here, so nothing typed leaves it for the
// directory.

/** The repository's files, as GitHub serves them to a page. */
export const OPENAPI_DIRECTORY = 'https://raw.githubusercontent.com/jentic/jentic-public-apis/';

/** The folder that holds the documents, a provider's folder under it. */
const DOCUMENTS = `${OPENAPI_DIRECTORY}refs/heads/main/apis/openapi/`;

/** The list of every document the directory holds. */
export const OPENAPI_DIRECTORY_LIST = `${DOCUMENTS}apis.json`;

/** One document of the directory. */
export interface DirectoryDocument {
  /** Whose API it is, as the directory files it: usually the provider's domain. */
  provider: string;
  /** Which of the provider's APIs: `main` where the provider has one. */
  api: string;
  version: string;
  /** The document's own title, in one line. */
  title: string;
  /** The entry a source grants the document by. */
  entry: string;
  /** What a search reads of it, in small letters. */
  sought: string;
}

/** The longest title a line shows: a few documents carry a whole text as theirs. */
const TITLE = 120;

function parts(address: string): [string, string, string] | undefined {
  if (!address.startsWith(DOCUMENTS)) return undefined;
  const folders = address.slice(DOCUMENTS.length).split('/');
  if (folders.length !== 4) return undefined;
  try {
    const [provider, api, version] = folders
      .slice(0, 3)
      .map((folder) => decodeURIComponent(folder));
    if (provider === undefined || api === undefined || version === undefined) return undefined;
    return provider === '' || api === '' || version === '' ? undefined : [provider, api, version];
  } catch {
    return undefined;
  }
}

/**
 * The documents a read of the directory's list holds. An entry of the
 * list names a document's folder and carries its title; the document
 * itself is the file `openapi.json` of that folder. An entry that names
 * no such folder is left out.
 *
 * @param body - The list as the directory serves it.
 */
export function directoryDocuments(body: unknown): DirectoryDocument[] {
  const held =
    typeof body === 'object' && body !== null ? (body as { include?: unknown }).include : undefined;
  if (!Array.isArray(held)) return [];
  const documents: DirectoryDocument[] = [];
  for (const each of held as unknown[]) {
    if (typeof each !== 'object' || each === null) continue;
    const { name, url } = each as { name?: unknown; url?: unknown };
    if (typeof name !== 'string' || typeof url !== 'string') continue;
    const found = parts(url);
    if (found === undefined || !url.endsWith('/apis.json')) continue;
    const [provider, api, version] = found;
    // The list names an entry by its place and its title: the title is what follows the place.
    const place = `${provider}:${api}@${version} - `;
    const said = (name.startsWith(place) ? name.slice(place.length) : name).trim();
    const line = (said.split(/\r?\n/)[0] ?? '').trim();
    const title = line.length > TITLE ? `${line.slice(0, TITLE - 1).trimEnd()}…` : line;
    // A folder's name may hold a space or a comma, which an address does not.
    const folder = [provider, api, version].map((part) => encodeURIComponent(part)).join('/');
    documents.push({
      provider,
      api,
      version,
      title,
      entry: `openapi:${DOCUMENTS}${folder}/openapi.json`,
      sought: `${provider} ${api} ${title}`.toLowerCase(),
    });
  }
  return documents;
}

/**
 * The site of the provider a document of the directory is filed under.
 * The directory keeps each document in its provider's folder, which is
 * usually the provider's domain: so the entry says whose API it is,
 * where the host of its address says only who keeps the directory.
 *
 * @param entry - A source's entry.
 * @returns The provider's site, or nothing where the entry is no document of the directory or its provider's folder reads as no domain.
 * @example
 * directoryProviderSite('openapi:https://raw.githubusercontent.com/jentic/jentic-public-apis/refs/heads/main/apis/openapi/stripe.com/main/2024-06-20/openapi.json');
 * // 'https://stripe.com/'
 */
export function directoryProviderSite(entry: string): string | undefined {
  if (!entry.startsWith('openapi:')) return undefined;
  const found = parts(entry.slice('openapi:'.length));
  if (found === undefined) return undefined;
  const provider = found[0].toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(provider) ? `https://${provider}/` : undefined;
}

/** How close a document is to a searched word: its provider named by the
 * word, its provider holding the word, or the word elsewhere. */
function closeness(document: DirectoryDocument, word: string): number {
  const provider = document.provider.toLowerCase();
  if (provider.split('.').includes(word)) return 0;
  return provider.includes(word) ? 1 : 2;
}

/**
 * The documents a text finds, the closest first: every word of the
 * text stands in a document's provider, API or title, and a document
 * whose provider the first word names comes before the others. Among
 * equals a provider's `main` API leads. An API the directory holds in
 * several versions is answered once, by the latest of those found, so
 * a line needs no version to be told from another.
 *
 * @param shown - How many are answered at most.
 */
export function foundDocuments(
  documents: DirectoryDocument[],
  text: string,
  shown: number,
): DirectoryDocument[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (first === undefined) return [];
  const answered = new Set<string>();
  return documents
    .filter((document) => words.every((word) => document.sought.includes(word)))
    .sort(
      (a, b) =>
        closeness(a, first) - closeness(b, first) ||
        a.provider.localeCompare(b.provider) ||
        Number(b.api === 'main') - Number(a.api === 'main') ||
        a.api.localeCompare(b.api) ||
        b.version.localeCompare(a.version, undefined, { numeric: true }),
    )
    .filter((document) => {
      // An API's later version is laid before its earlier ones: the first met is its latest.
      const api = `${document.provider}\n${document.api}`;
      if (answered.has(api)) return false;
      answered.add(api);
      return true;
    })
    .slice(0, shown);
}

/** The short name of a document of the directory, by its address: its
 * provider, with the API where the provider has several. Undefined for an
 * address that is none of the directory's. */
export function directoryName(address: string): string | undefined {
  const found = parts(address);
  if (found === undefined || !address.endsWith('/openapi.json')) return undefined;
  const [provider, api] = found;
  return api === 'main' ? provider : `${provider}/${api}`;
}
