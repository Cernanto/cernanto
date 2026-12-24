// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// The naming rules several sides speak: the store's name for an
// agent and the shape of an agent path. The runtime keeps its own copy
// of the rule, since the plane runs without this kit.

/** The store's name for an agent: its id as it is, no sign of it
 * rewritten, so `cernanto/api` serves as `cernanto/api` and no
 * two ids are ever one name. */
export function serviceNameOf(agentId: string): string {
  return agentId;
}

/** Matches an agent path such as `payments/payment-retry`: kebab-case
 * segments joined by `/`, the source's folder path from the workspace
 * root, at any depth; a single segment is a source at the root. A last
 * segment `tests` is refused: `<agent id>/tests` is the place of an
 * agent's tester in the plane's configuration. */
export const AGENT_PATH_PATTERN =
  /^(?!(?:.*\/)?tests$)[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** Matches a registry package name such as `acme/fact-check`: a
 * publisher's scope, then the name, kebab-case segments joined by `/`,
 * at least two of them (a registry name always carries its scope). */
export const REGISTRY_NAME_PATTERN =
  /^(?!(?:.*\/)?tests$)[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/;

// The namespaces of a plane. Every agent stands in one, and the plane
// keeps it under its whole id: the namespace, a slash and the id its
// package carries. A person, a source and a client write the id alone,
// as its namespace writes it. The platform's agents stand in the
// namespace of the platform's own name, and their ids, which begin with
// that name, are whole as they are: they name the same agent from every
// namespace. The gateway turns one form into the other at its edge;
// what a client needs of the rule is here, the one copy the cli and
// the web UI share.

/** The namespace of the platform: its agents' on a plane, and its
 * packages' in the registry, the platform publisher's own. */
export const PLATFORM_NAMESPACE = 'cernanto';

/** The namespace a command acts in when none is named or kept. */
export const DEFAULT_NAMESPACE = 'default';

/** Matches a namespace's name: one segment of an id, lowercase letters
 * and digits with single hyphens inside (`staging`, `team-payments`),
 * 63 characters at most. A namespace's name is short by rule: a folder
 * and a file are named after it, and the plane refuses a longer one
 * where a namespace is made. */
export const NAMESPACE_PATTERN = /^(?=.{1,63}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** What a namespace's name is, in the words every refusal of one that
 * is none ends with. */
export const NAMESPACE_FORM =
  'lowercase letters and digits, with single hyphens inside, 63 characters at most';

/** An agent as an answer of the gateway names it: its namespace, and
 * its id as that namespace writes it. */
export interface AgentName {
  namespace: string;
  agentId: string;
}

const PLATFORM_PREFIX = `${PLATFORM_NAMESPACE}/`;

/** Whether an id is a platform agent's: one that begins with the
 * platform's name and a slash, whatever namespace it is written in.
 * @param agentId - An agent's id, written or whole.
 * @returns True for a platform agent's id.
 * @example isPlatformAgent('cernanto/llm'); // true
 */
export function isPlatformAgent(agentId: string): boolean {
  return agentId.startsWith(PLATFORM_PREFIX);
}

/** THE INTERFACES A PLANE BINDS BY ITSELF. The implementor of each
 * follows from the store the plane runs on and from nobody's choice,
 * so a default set for one of them binds nothing: a client offers no
 * choice of a default there, and says who decides. Every other
 * interface is bound by its default, the setting a person makes. The
 * rule is the runtime's own; this is the copy a client reads, held to
 * the runtime's table by a check of the tree. */
export const PLANE_BOUND_INTERFACES: readonly string[] = [
  'cernanto/documents',
  'cernanto/objects',
  'cernanto/trace/reader',
];

/** Whether the plane itself binds an interface's implementor, so that
 * no default chooses one.
 * @param interfaceId - An interface's id.
 * @returns True for an interface of the plane's own store.
 * @example boundByThePlane('cernanto/documents'); // true
 */
export function boundByThePlane(interfaceId: string): boolean {
  return PLANE_BOUND_INTERFACES.includes(interfaceId);
}

/** The namespace an id a person wrote stands in: the platform's for a
 * platform agent's id, whatever namespace the person works in, and
 * that namespace for any other.
 * @param namespace - The namespace the id is written in.
 * @param agentId - The id as written there.
 * @returns The agent, by its namespace and its id.
 * @example agentWrittenIn('staging', 'cernanto/llm'); // { namespace: 'cernanto', agentId: 'cernanto/llm' }
 */
export function agentWrittenIn(namespace: string, agentId: string): AgentName {
  return { namespace: isPlatformAgent(agentId) ? PLATFORM_NAMESPACE : namespace, agentId };
}

/** The whole id the plane keeps an agent under.
 * @param agent - The agent, by its namespace and its id there.
 * @returns The whole id.
 * @example wholeIdOf({ namespace: 'staging', agentId: 'desk/router' }); // 'staging/desk/router'
 */
export function wholeIdOf(agent: AgentName): string {
  return isPlatformAgent(agent.agentId) ? agent.agentId : `${agent.namespace}/${agent.agentId}`;
}

/** The agent a whole id names.
 * @param wholeId - A whole id, as the plane keeps it.
 * @returns The agent, by its namespace and its id there.
 * @example agentOfWholeId('staging/desk/router'); // { namespace: 'staging', agentId: 'desk/router' }
 */
export function agentOfWholeId(wholeId: string): AgentName {
  if (isPlatformAgent(wholeId)) return { namespace: PLATFORM_NAMESPACE, agentId: wholeId };
  const slash = wholeId.indexOf('/');
  return slash === -1
    ? { namespace: wholeId, agentId: '' }
    : { namespace: wholeId.slice(0, slash), agentId: wholeId.slice(slash + 1) };
}

/** What a reader of one namespace is shown for an agent: its id alone
 * for an agent of the namespace looked at, and its whole id for an
 * agent of another. A platform agent's id says the platform by itself,
 * so it reads the same from every namespace.
 * @param agent - The agent, by its namespace and its id there.
 * @param viewed - The namespace the reader looks at.
 * @returns The text shown.
 * @example printedAgent({ namespace: 'staging', agentId: 'desk/router' }, 'cernanto'); // 'staging/desk/router'
 */
export function printedAgent(agent: AgentName, viewed: string): string {
  return agent.namespace === viewed ? agent.agentId : wholeIdOf(agent);
}

/** The agent another id of an answer's item names. Beside its own
 * agent, an item carries other agents' ids (a caller, a use, a
 * consumer), each written as the item's namespace writes it: a
 * platform agent's id as it is, an agent of the item's own namespace
 * by its id there, and, in an item of the platform's namespace alone,
 * an agent of another namespace by its whole id.
 * @param namespace - The namespace of the item the id stands in.
 * @param agentId - The id as the item carries it.
 * @returns The agent, by its namespace and its id there.
 * @example agentNamedIn('cernanto', 'staging/desk/router'); // { namespace: 'staging', agentId: 'desk/router' }
 */
export function agentNamedIn(namespace: string, agentId: string): AgentName {
  if (isPlatformAgent(agentId)) return { namespace: PLATFORM_NAMESPACE, agentId };
  return namespace === PLATFORM_NAMESPACE ? agentOfWholeId(agentId) : { namespace, agentId };
}

/** The two addresses a thing of a plane answers at from outside it:
 * its API, where a `GET` answers its OpenAPI document, and the MCP
 * server over it. */
export interface OutsideAddresses {
  api: string;
  mcp: string;
}

/** A plane's address with no slash at its end. */
function originOf(plane: string): string {
  return plane.replace(/\/+$/, '');
}

/** An id as an address writes it: its segments, each spelled for a url. */
function addressPathOf(id: string): string {
  return id.split('/').map(encodeURIComponent).join('/');
}

/** The addresses of one agent: the plane's own address, `/api/` or
 * `/mcp/`, and the agent's whole id, so an agent of the platform is
 * written with its namespace once.
 * @param plane - The plane's address as a client reaches it.
 * @param agent - The agent, by its namespace and its id there.
 * @returns The agent's API address and its MCP address.
 * @example agentAddresses('http://127.0.0.1:7434', { namespace: 'staging', agentId: 'desk/router' }).mcp; // 'http://127.0.0.1:7434/mcp/staging/desk/router'
 */
export function agentAddresses(plane: string, agent: AgentName): OutsideAddresses {
  const path = addressPathOf(wholeIdOf(agent));
  return { api: `${originOf(plane)}/api/${path}`, mcp: `${originOf(plane)}/mcp/${path}` };
}

/** The addresses of a whole namespace, every agent of it at once: a
 * slash at an address's end means everything below.
 * @param plane - The plane's address as a client reaches it.
 * @param namespace - The namespace.
 * @returns The namespace's API address and its MCP address.
 * @example namespaceAddresses('http://127.0.0.1:7434', 'staging').mcp; // 'http://127.0.0.1:7434/mcp/staging/'
 */
export function namespaceAddresses(plane: string, namespace: string): OutsideAddresses {
  const path = `${encodeURIComponent(namespace)}/`;
  return { api: `${originOf(plane)}/api/${path}`, mcp: `${originOf(plane)}/mcp/${path}` };
}

/** Whether a resolved workspace path contains an entry omitted from uploads.
 * @param path A single name or a slash-separated path relative to the workspace.
 * @example excludedFromUpload('app/node_modules/pkg/index.js') // true
 */
export function excludedFromUpload(path: string): boolean {
  return path.split('/').some((part) => part === 'node_modules' || part.startsWith('.'));
}

/** The module that runs a loop: every loop agent's package pins it and
 * no other package does, so an entry of a plane, which carries what
 * its package uses and no target, is told as a loop agent's by it. */
export const LOOP_MODULE = 'cernanto/loop';

/** Whether what a package or an entry uses names the module that runs
 * a loop: the ids it uses, as a list or as the keys of its pins.
 * @param uses - The ids an agent uses, or its pins by id.
 * @example usesLoopModule(['shop/orders', 'cernanto/loop']) // true
 */
export function usesLoopModule(
  uses: readonly string[] | Readonly<Record<string, unknown>> | undefined,
): boolean {
  if (uses === undefined) return false;
  return (Array.isArray(uses) ? (uses as readonly string[]) : Object.keys(uses)).includes(
    LOOP_MODULE,
  );
}
