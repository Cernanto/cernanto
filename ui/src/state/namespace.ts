// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { framed, serverQuery } from '../api/connection.js';
import {
  DEFAULT_NAMESPACE,
  isPlatformAgent,
  NAMESPACE_PATTERN,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';

// The namespace this page shows. THE WHOLE SCREEN IS OF ONE NAMESPACE,
// as a command of the cli acts in one: the list, the search, the
// counts, an agent's settings and logins, a draft, the coding
// assistant's pane. The namespace is a part of the page's own address,
// before the `#`, so a link opens the same place for a colleague, and a
// page stands in one namespace for as long as it is open: choosing
// another opens the page there, afresh, so nothing a reader held for
// one namespace is ever shown or sent for another. A page with none in
// its address stands in `default`, and reads as it always did.

/** The word of the page's address that names its namespace. */
const WORD = 'ns';
/** The word that asks for every namespace of the plane at once. */
const ALL_WORD = 'all';

/** Where a page stands, as its address says it. */
export interface PageNamespace {
  /** The namespace the page reads in; `default` when the address names none. */
  namespace: string;
  /** Whether the page shows every namespace of the plane at once. */
  all: boolean;
  /** What the address named for its namespace that is no namespace's
   * name. AN ADDRESS THAT NAMES A NAMESPACE WRONGLY NAMES NONE: it is
   * never read as `default`, where whatever the page then did would
   * land without its reader having chosen it. */
  refused?: string;
}

/** What an address says of the namespace: the one it names, `default`
 * when it names none, and whether it asks for every namespace. A name
 * that is no namespace's name is kept apart as refused. */
export function namespaceOfAddress(search: string): PageNamespace {
  const said = new URLSearchParams(search);
  const named = said.get(WORD);
  const refused = named !== null && !NAMESPACE_PATTERN.test(named) ? named : undefined;
  return {
    namespace: named !== null && refused === undefined ? named : DEFAULT_NAMESPACE,
    all: said.has(ALL_WORD),
    ...(refused === undefined ? {} : { refused }),
  };
}

/** The namespace a write of a page lands in: the one it stands in. THE
 * PAGE OF EVERY NAMESPACE STANDS IN NONE, and neither does a page whose
 * address names no namespace's name: each may read, and acts nowhere,
 * so nothing is ever sent to `default` that its reader did not choose.
 * @param page - Where the page stands.
 * @returns The namespace, or nothing where the page acts in none.
 * @example actsIn({ namespace: 'default', all: true }); // undefined
 */
export function actsIn(page: PageNamespace): string | undefined {
  return page.all || page.refused !== undefined ? undefined : page.namespace;
}

/** What the page's address says after its path; nothing outside a
 * browser, and nothing where a window has no address. */
function addressSearch(): string {
  if (typeof window === 'undefined') return '';
  return (window as { location?: { search?: string } }).location?.search ?? '';
}

const here = namespaceOfAddress(addressSearch());

/** Where this page stands. */
export const HERE: PageNamespace = here;

/** The namespace this page stands in. */
export const NAMESPACE: string = here.namespace;

/** The namespace a write of this page lands in, none on the page of
 * every namespace and on a page whose address names no namespace. */
export const ACTS_IN: string | undefined = actsIn(here);

/** Whether this page shows every namespace of the plane at once: the
 * list of the whole plane, each agent under its own namespace. An agent
 * chosen there opens in its own namespace. */
export const ALL_NAMESPACES: boolean = here.all;

/** The address of the page in a namespace, at a place after the `#`:
 * a query and a place, and nothing before them. THE PAGE NEVER READS
 * ITS OWN PATH TO MAKE AN ADDRESS, AND NEVER NAMES ONE: a reference
 * that begins with its query leaves everything before it as the
 * browser holds it, so the page opens where it is served, whatever
 * that is (the plane's root, a folder, a file of a development server,
 * a mount of somebody's proxy), and nothing read off the address bar
 * reaches a navigation. THE NAMESPACE IS ALWAYS SAID, `default` among
 * them: a reference can say a query and cannot take one away without
 * naming a path, so a page that leaves a namespace for `default` says
 * so. An address that names none still stands in `default`.
 * @param namespace - The namespace, or `all` for every namespace at once.
 * @param place - The place after the `#`, with its `#`; the agents when absent.
 * @returns The address, relative to the page: its query, whole, and its place.
 * @example addressIn('staging', '#/agents/desk/router'); // '?ns=staging#/agents/desk/router'
 */
export function addressIn(namespace: string | { all: true }, place = '#/agents'): string {
  if (typeof namespace !== 'string') return `?${ALL_WORD}=1${serverQuery}${place}`;
  return `?${WORD}=${encodeURIComponent(namespace)}${serverQuery}${place}`;
}

/** The address of an agent's page: in the namespace it stands in, a
 * platform agent's in the platform's own.
 * @param namespace - The namespace the agent is of.
 * @param agentId - Its id as that namespace writes it.
 * @param rest - What follows the agent's path: a search, a mark.
 * @returns The address, relative to the page.
 * @example agentAddress('staging', 'desk/router'); // '?ns=staging#/agents/desk/router'
 */
export function agentAddress(namespace: string, agentId: string, rest = ''): string {
  return addressIn(
    isPlatformAgent(agentId) ? PLATFORM_NAMESPACE : namespace,
    `#/agents/${agentId}${rest}`,
  );
}

/** What an address's place carries after its path, all of it: its
 * search, with its `?`, and its mark, with its `#`, and nothing where
 * it has neither. A place is the part of an address after the `#`: a
 * path, then after a `?` what the path's screen is asked (a tab, a
 * call), then after a `#` a mark (the function a search chose rides as
 * `#send:<function>`). An agent's id is a part of the path and holds
 * neither sign, so the path ends at the first of them, and the id is
 * looked for nowhere: looked for as a text, the id `agents/agent` is
 * found inside `/agents/agents/agent` one step too early, across the
 * path's own beginning.
 * @param place - The place, with or without its leading `#`.
 * @returns What follows the path, or the empty text.
 * @example restOfPlace('#/agents/desk/router?tab=calls'); // '?tab=calls'
 * @example restOfPlace('#/agents/desk/router#send:ask'); // '#send:ask'
 */
export function restOfPlace(place: string): string {
  const path = place.startsWith('#') ? place.slice(1) : place;
  const at = path.search(/[?#]/);
  return at < 0 ? '' : path.slice(at);
}

/** Opens the page in another namespace, afresh. */
export function goToNamespace(namespace: string | { all: true }, place?: string): void {
  const address = addressIn(namespace, place);
  if (framed) window.location.replace(address);
  else window.location.assign(address);
}

/** Whether an agent's id, as this page's namespace writes it, names an
 * agent of another namespace: a platform agent seen from a namespace
 * that is not the platform's. Its page stands in the platform's
 * namespace, and a way to it opens the page there. */
export function standsElsewhere(agentId: string): boolean {
  return NAMESPACE !== PLATFORM_NAMESPACE && isPlatformAgent(agentId);
}

/** A command of the cli as this page writes it for a terminal: with
 * `-n <namespace>` right after its verb where the page stands in
 * another namespace than `default`, so the command acts where the page
 * shows. A command about a platform agent names no namespace, since its
 * id is the platform's from every one; and in `default` a command reads
 * as it always did.
 * @param verb - The verb, with its own first word when it has two.
 * @param words - What follows the verb, the empty text for none.
 * @param about - The agent the command names, when it names one.
 * @param namespace - The namespace the command acts in; the page's own when absent.
 * @returns The whole command.
 * @example cliCommand('deploy', 'desk/router', 'desk/router'); // 'cernanto deploy -n staging desk/router'
 */
export function cliCommand(
  verb: string,
  words = '',
  about?: string,
  namespace: string = NAMESPACE,
): string {
  const named =
    namespace === DEFAULT_NAMESPACE || (about !== undefined && isPlatformAgent(about))
      ? ''
      : ` -n ${namespace}`;
  return `cernanto ${verb}${named}${words === '' ? '' : ` ${words}`}`;
}

/** What a page says holds its agents: the plane, for a reader who never
 * named a namespace, and the namespace by its name in any other. */
export function holderWords(namespace: string = NAMESPACE): string {
  return namespace === DEFAULT_NAMESPACE ? 'This platform' : `The namespace ${namespace}`;
}

/** The key a thing of a namespace is kept under in the browser: the
 * key itself in `default`, as it always was, and under the namespace's
 * name in any other, so two namespaces' agents of one id keep a draft,
 * a favorite and a conversation each.
 * @param key - The key as the page names it.
 * @param page - Where the page stands.
 * @returns The key the browser keeps it under.
 * @example keptOf('favorites', { namespace: 'staging', all: false }); // 'ns.staging.favorites'
 */
export function keptOf(key: string, page: PageNamespace): string {
  // A PAGE THAT STANDS IN NO ONE NAMESPACE KEEPS ITS OWN, AND NEVER
  // `default`'s: what the page of every namespace kept or cleared under
  // default's keys would be default's conversation, its favorites, the
  // agent it opened last.
  if (actsIn(page) === undefined) return `all.${key}`;
  return page.namespace === DEFAULT_NAMESPACE ? key : `ns.${page.namespace}.${key}`;
}

/** The key a thing of this page is kept under in the browser; of the
 * namespace named, when one is, as the reading of another namespace's
 * kept things names it.
 * @param key - The key as the page names it.
 * @param namespace - Another namespace than the page's own, when the key is read for one.
 * @returns The key the browser keeps it under.
 */
export function keptIn(key: string, namespace?: string): string {
  return namespace === undefined ? keptOf(key, HERE) : keptOf(key, { namespace, all: false });
}
