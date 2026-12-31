// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { QueryClient, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import {
  deleteNamespace,
  selectionParameters,
  PLATFORM_NAMESPACE,
} from '@cernanto/package-format/browser';
import type { AgentSelection, NamespaceDeletePlane } from '@cernanto/package-format/browser';

import * as gateway from '../gateway/sdk.gen.js';
import type {
  AgentAsk,
  AgentsResult,
  AssistantView,
  AuthListResult,
  CallResponse,
  CallSummary,
  GitBranchesResult,
  GitDiffResult,
  GitLogResult,
  GitPlanResult,
  GitRemote,
  GitStatus,
  HistoryEntry,
  Icon,
  LsResult,
  NamespaceLine,
  TokenSummary,
} from '../gateway/types.gen.js';
import {
  agentsBesidePlatform,
  lsBesidePlatform,
  readsPlatformBeside,
  wholeAgents,
  wholeAuth,
  wholeCalls,
  wholeHistory,
  wholeLs,
} from '../model/namespaces.js';
import { readCallStory, tellsInput } from '../model/call-story.js';
import { RecordedInput } from '../model/contract.js';
import type { CallStoryRead, StoryPage } from '../model/call-story.js';
import { ALL_NAMESPACES, HERE } from '../state/namespace.js';
import { fileDatabase } from './connection.js';
import { onPlaneReach, plane, planeReach, unwrap } from './plane.js';
import type { PlaneReach } from './plane.js';
import type { ViewOptions } from './streams.js';

// What the screens ask of the plane. Nothing here asks on a clock: an
// answer is as fresh as its last asking, which is when a screen opens,
// when the window is returned to, after an action of the reader's own
// and at the reader's word.

/** Whether the plane answered the last thing this page asked of it,
 * heard as it changes. */
export function usePlaneReach(): PlaneReach {
  return useSyncExternalStore(onPlaneReach, planeReach);
}

/** The one keeper of what was asked. */
export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
  },
});

export const notebookKeys = {
  list: ['notebooks'] as const,
  documents: ['notebook'] as const,
  one: (origin: 'release' | 'namespace', name: string) => ['notebook', origin, name] as const,
  files: ['workspace-files'] as const,
  contracts: ['notebook-contract'] as const,
  previews: ['input-preview', 'workspace'] as const,
};

/** Git can replace every document and input in the current namespace. */
export function refreshWorkspace(client: QueryClient): void {
  for (const queryKey of [
    notebookKeys.list,
    notebookKeys.documents,
    notebookKeys.files,
    notebookKeys.previews,
  ]) {
    void client.invalidateQueries({ queryKey });
  }
}

export const keys = {
  ls: ['ls'] as const,
  lsOf: (agentId: string) => ['ls', agentId] as const,
  agents: ['agents'] as const,
  auth: ['auth'] as const,
  history: (agentId?: string) => ['history', agentId ?? ''] as const,
  calls: (agentId: string | undefined, limit: number) => ['calls', agentId ?? '', limit] as const,
  call: (callId: string, details: boolean, utc: boolean) => ['call', callId, details, utc] as const,
  callStory: (callId: string, status: string) => ['call-story', callId, status] as const,
  assistant: ['assistant'] as const,
  tokens: ['tokens'] as const,
  packageFile: (digest: string, name: string) => ['package-file', digest, name] as const,
  config: (place: string) => ['config', place] as const,
  git: ['git'] as const,
  gitStatus: ['git', 'status'] as const,
  gitRemote: ['git', 'remote'] as const,
  gitBranches: ['git', 'branches'] as const,
  gitDiff: (of: string, stamp: string) => ['git', 'diff', of, stamp] as const,
  gitPlan: (act: string, to: string) => ['git', 'plan', act, to] as const,
  gitLog: (all: boolean, agentId: string) => ['git', 'log', all, agentId] as const,
  gitAsks: ['git', 'asks'] as const,
};

/** Whether this page reads the platform's agents beside its own. */
const BESIDE_PLATFORM = readsPlatformBeside(HERE);

/** The request that names the platform's namespace for itself. */
const OF_THE_PLATFORM = { namespace: PLATFORM_NAMESPACE };

/** The agents this page lays out, as `cernanto ls` lists them: its
 * namespace's, and on a page of a namespace the platform's beside
 * them, asked at the same moment. */
export function useLs(refreshOnMount = false): UseQueryResult<LsResult> {
  return useQuery({
    queryKey: keys.ls,
    refetchOnMount: refreshOnMount ? 'always' : true,
    queryFn: async () => {
      const [own, platform] = await Promise.all([
        gateway.ls({ client: plane }),
        BESIDE_PLATFORM ? gateway.ls({ client: plane, query: OF_THE_PLATFORM }) : undefined,
      ]);
      const listed = wholeLs(unwrap(own, 'the list of agents'), ALL_NAMESPACES);
      return platform === undefined
        ? listed
        : lsBesidePlatform(listed, unwrap(platform, 'the list of platform agents'));
    },
  });
}

/* A command's exact sample stays separate from the shell's listing,
 * which includes neighboring platform agents for navigation. */
export function lsQuery(selection: AgentSelection) {
  const query = selectionParameters(selection);
  return queryOptions({
    queryKey:
      selection.agent === undefined
        ? ([...keys.ls, 'selection', query] as const)
        : keys.lsOf(selection.agent),
    queryFn: async ({ signal }) =>
      unwrap(
        await gateway.ls({ client: plane, query, signal }),
        selection.agent ? `details for ${selection.agent}` : 'the list of agents',
      ),
    retry: false,
  });
}

/** One agent's line with its functions. */
export function useLsOf(agentId: string): UseQueryResult<LsResult> {
  return useQuery(lsQuery({ agent: agentId, prefixes: [] }));
}

/** The agents this page lays out as they were shipped, their versions
 * and the plane's judgments: its namespace's, and on a page of a
 * namespace the platform's beside them. */
export function useAgents(refreshOnMount = false): UseQueryResult<AgentsResult> {
  return useQuery({
    queryKey: keys.agents,
    refetchOnMount: refreshOnMount ? 'always' : true,
    queryFn: async () => {
      const [own, platform] = await Promise.all([
        gateway.agents({ client: plane }),
        BESIDE_PLATFORM ? gateway.agents({ client: plane, query: OF_THE_PLATFORM }) : undefined,
      ]);
      const shipped = wholeAgents(unwrap(own, 'the agents'), ALL_NAMESPACES);
      return platform === undefined
        ? shipped
        : agentsBesidePlatform(shipped, unwrap(platform, "the platform's agents"));
    },
    staleTime: 15_000,
  });
}

/** Map membership comes from the platform. The agent cache invalidates every
 * selection together after deployments, deletes and namespace changes. */
export function mapQuery(selection: AgentSelection) {
  const query = selectionParameters(selection);
  return queryOptions({
    queryKey: [...keys.agents, 'map', query] as const,
    queryFn: async ({ signal }) =>
      unwrap(await gateway.agentMap({ client: plane, query, signal }), 'the agent map'),
    staleTime: 15000,
    retry: false,
  });
}

export function contractQuery(agentId: string) {
  return queryOptions({
    queryKey: [...notebookKeys.contracts, agentId] as const,
    queryFn: async ({ signal }) =>
      unwrap(
        await gateway.agentContract({ client: plane, path: { agentId }, signal }),
        `the contract of ${agentId}`,
      ),
    staleTime: 60000,
    retry: false,
  });
}

/** The agents a text of the page may name, by what it reads for each:
 * every agent of every namespace, read once for the ways a text leads
 * by. An agent of the page's own namespace is named by its id there, a
 * platform agent by its id, and an agent of another namespace, which a
 * platform agent's page shows, by its whole id. */
export function useEveryAgent(enabled = true): UseQueryResult<AgentsResult> {
  return useQuery({
    queryKey: ['agents', 'every-namespace'] as const,
    queryFn: async () =>
      unwrap(
        await gateway.agents({ client: plane, query: { allNamespaces: 'true' } }),
        'agents in all namespaces',
      ),
    staleTime: 30_000,
    enabled,
  });
}

/** Every agent's accounts and the asks that wait for a person. */
export function useAuth(): UseQueryResult<AuthListResult> {
  return useQuery({
    queryKey: keys.auth,
    queryFn: async () =>
      wholeAuth(unwrap(await gateway.authList({ client: plane }), 'the accounts'), ALL_NAMESPACES),
    staleTime: 10_000,
  });
}

/** Which package ran when, newest first: the plane's, or one agent's. */
export function useHistory(agentId?: string, enabled = true): UseQueryResult<HistoryEntry[]> {
  return useQuery({
    enabled,
    queryKey: keys.history(agentId),
    queryFn: async () =>
      wholeHistory(
        unwrap(
          await gateway.history_({
            client: plane,
            query: { ...(agentId === undefined ? {} : { agent: agentId }) },
          }),
          'the history',
        ).entries,
        ALL_NAMESPACES && agentId === undefined,
      ),
    staleTime: 15_000,
  });
}

/** How recent calls are asked for, newest first: the plane's, or one
 * agent's. One asking is kept under one key, whoever reads it. */
export function callsQuery(
  agentId: string | undefined,
  limit: number,
): { queryKey: readonly unknown[]; queryFn: () => Promise<CallSummary[]> } {
  return {
    queryKey: keys.calls(agentId, limit),
    queryFn: async () =>
      wholeCalls(
        unwrap(
          await gateway.calls({
            client: plane,
            query: { ...(agentId === undefined ? {} : { agent: agentId }), limit },
          }),
          'the calls',
        ).calls,
        ALL_NAMESPACES && agentId === undefined,
      ),
  };
}

/** Recent calls, newest first: the plane's, or one agent's. */
export function useCalls(
  agentId: string | undefined,
  limit: number,
  enabled = true,
): UseQueryResult<CallSummary[]> {
  return useQuery({ ...callsQuery(agentId, limit), enabled });
}

/** How many calls' stories are read at once. A list in sight holds
 * dozens of calls, and one call's records may weigh megabytes. */
const STORIES_AT_ONCE = 4;
let storiesBeingRead = 0;
const storiesWaiting: (() => void)[] = [];

/** Queue requests when all read slots are busy. Remove cancelled requests from the queue. */
function storyTurn(signal: AbortSignal): Promise<void> {
  if (storiesBeingRead < STORIES_AT_ONCE) {
    storiesBeingRead += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const leave = (): void => {
      const at = storiesWaiting.indexOf(go);
      if (at >= 0) storiesWaiting.splice(at, 1);
      reject(new DOMException('The request was cancelled.', 'AbortError'));
    };
    const go = (): void => {
      signal.removeEventListener('abort', leave);
      storiesBeingRead += 1;
      resolve();
    };
    storiesWaiting.push(go);
    signal.addEventListener('abort', leave, { once: true });
  });
}

export type { CallStoryRead };

/** The reader of a call's records a page after the other, for its story:
 * the one reading of a call's pages that every part of the screen that
 * says what a call was asked or answered goes by. */
function storyPages(
  callId: string,
  signal?: AbortSignal,
): (after: number | undefined) => Promise<StoryPage> {
  return async (after) =>
    unwrap(
      await gateway.call({
        client: plane,
        path: { callId },
        ...(after === undefined ? {} : { query: { after } }),
        ...(signal === undefined ? {} : { signal }),
      }),
      'this call',
    );
}

/**
 * What a call was asked, read as the list of calls reads it: from the
 * call's own records, on to the page that says it, so what a list shows
 * of a call and what is loaded of it are one reading.
 */
export async function readCallInput(callId: string): Promise<RecordedInput> {
  const story = await readCallStory(storyPages(callId), tellsInput);
  return new RecordedInput(story.input, story.inputOmissions);
}

/**
 * What one call of a list was asked and what it answered, read from the
 * call's own records, which the list of calls does not hold. It is
 * asked once for a call as it stands, and again when the call ends; a
 * list asks it for the lines a reader reaches.
 */
export function useCallStory(call: CallSummary, enabled: boolean): UseQueryResult<CallStoryRead> {
  return useQuery({
    queryKey: keys.callStory(call.callId, call.status),
    queryFn: async ({ signal }) => {
      await storyTurn(signal);
      try {
        return await readCallStory(storyPages(call.callId, signal));
      } finally {
        storiesBeingRead -= 1;
        storiesWaiting.shift()?.();
      }
    },
    enabled,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
}

/** One call whole, its records read a page after the other, each with
 * the lines the trace view reads it as. The reading is the one the
 * screen it is read for shows: its clock and its debug lines are said
 * by every caller. */
export async function readCall(
  callId: string,
  options: ViewOptions,
): Promise<CallResponse & { lines: string[][] }> {
  let zone: string | undefined;
  try {
    zone = options.utc ? undefined : Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = undefined;
  }
  const records: CallResponse['records'] = [];
  const lines: string[][] = [];
  let after: number | undefined;
  for (;;) {
    const page = unwrap(
      await gateway.call({
        client: plane,
        path: { callId },
        query: {
          view: 'live',
          ...(after === undefined ? {} : { after }),
          ...(options.details === true ? { details: 'true' as const } : {}),
          ...(options.debug ? { debug: 'true' as const } : {}),
          ...(zone === undefined ? {} : { zone }),
        },
      }),
      'this call',
    );
    records.push(...page.records);
    lines.push(...(page.lines ?? page.records.map(() => [])));
    if (page.next === undefined || page.records.length === 0) {
      return { call: page.call, children: page.children, records, lines };
    }
    after = page.next;
  }
}

/** The plane's coding assistant, or none connected. */
export function useAssistant(): UseQueryResult<AssistantView | null> {
  return useQuery({
    queryKey: keys.assistant,
    queryFn: async () =>
      unwrap(await gateway.assistantView({ client: plane }), 'the coding assistant').assistant,
    staleTime: 60_000,
  });
}

/** The plane's operator tokens, never a value. */
export function useTokens(enabled = true): UseQueryResult<TokenSummary[]> {
  return useQuery({
    queryKey: keys.tokens,
    queryFn: async () => unwrap(await gateway.tokenList({ client: plane }), 'the tokens').tokens,
    enabled,
  });
}

/** The plane's namespaces, each with the count of its agents. */
export function useNamespaces(): UseQueryResult<NamespaceLine[]> {
  return useQuery({
    queryKey: ['namespaces'] as const,
    queryFn: async () =>
      unwrap(await gateway.namespaces({ client: plane }), 'the namespaces').namespaces,
    staleTime: 10_000,
  });
}

/** Makes a namespace on the plane. */
export async function makeNamespace(name: string): Promise<void> {
  unwrap(await gateway.namespaceCreate({ client: plane, body: { name } }), 'the new namespace');
  peers?.postMessage(null);
}

/** The plane a removal of a namespace speaks to: the gateway's own
 * operations, each asked in the namespace being removed. */
function removalPlane(): NamespaceDeletePlane {
  return {
    namespaces: async () =>
      unwrap(await gateway.namespaces({ client: plane }), 'the namespaces').namespaces,
    namespaceDelete: async (name) =>
      unwrap(await gateway.namespaceDelete({ client: plane, path: { name } }), 'the removal'),
    of: (namespace) => ({
      entries: async () =>
        unwrap(await gateway.agents({ client: plane, query: { namespace } }), 'the agents').agents,
      agentDelete: async (agentId, force, life) =>
        unwrap(
          await gateway.agentDelete({
            client: plane,
            path: { agentId },
            query: {
              namespace,
              ...(force ? { force: 'true' as const } : {}),
              ...(life === undefined ? {} : { life }),
            },
          }),
          `the removal of ${agentId}`,
        ),
      configList: async () =>
        unwrap(await gateway.configList({ client: plane, query: { namespace } }), 'the config'),
      configSet: async (key, value) =>
        unwrap(
          await gateway.configSet({ client: plane, query: { namespace }, body: { key, value } }),
          'the setting',
        ),
      auth: async () =>
        unwrap(await gateway.authList({ client: plane, query: { namespace } }), 'the accounts'),
      authLogout: async (agent, name) =>
        unwrap(
          await gateway.authLogout({ client: plane, query: { agent, name, namespace } }),
          'the login',
        ),
      workspaceFiles: async () =>
        unwrap(
          await gateway.workspaceFiles({ client: plane, query: { namespace } }),
          'workspace files',
        ),
      workspaceFileRemove: async (path, expected) =>
        unwrap(
          await gateway.workspaceFileRemove({
            client: plane,
            query: { namespace },
            body: { path, expected },
          }),
          'workspace file removal',
        ),
      notebooks: async () =>
        unwrap(await gateway.notebooks({ client: plane, query: { namespace } }), 'the notebooks'),
      notebookRemove: async (name, expected) =>
        unwrap(
          await gateway.notebookRemove({
            client: plane,
            query: { namespace },
            body: { name, expected },
          }),
          `the removal of the notebook ${name}`,
        ),
    }),
  };
}

/** Deletes a namespace with everything in it, by the steps the cli's own
 * delete makes: each of its agents, their settings and their logins, and
 * then its name.
 * @param name - The namespace.
 * @param onLine - Told each step as it is made.
 */
export async function removeNamespace(name: string, onLine: (line: string) => void): Promise<void> {
  await deleteNamespace(removalPlane(), name, onLine);
  peers?.postMessage(null);
}

/** One file of a package the plane holds, as text. */
export async function readPackageFile(digest: string, name: string): Promise<string> {
  const result = await gateway.packageFile({
    client: plane,
    path: { digest },
    query: { name },
    parseAs: 'text',
  });
  return unwrap(result, name) as unknown as string;
}

/**
 * The picture that stands for one thing a source uses, as the plane
 * finds it: asked once and kept, since the plane keeps it too. A thing
 * the plane has no picture of answers nothing, and so does a plane
 * that could not be asked: a picture is no reason to tell a failure.
 * THE ASK IS DROPPED WHEN NOTHING SHOWS THE THING ANY MORE: it takes
 * the query's signal, so the results of a search that a key later are
 * gone do not hold the picture of one that stands.
 *
 * @param entry - The entry as a source writes it.
 * @param digest - The package that names the entry, where one does: an OpenAPI document's own words are read from it.
 */
export function iconQuery(
  entry: string,
  digest: string | undefined,
): {
  queryKey: readonly unknown[];
  queryFn: (context: { signal: AbortSignal }) => Promise<Icon | null>;
  staleTime: number;
  retry: false;
} {
  return {
    queryKey: ['icon', entry, digest ?? ''] as const,
    queryFn: async ({ signal }) => {
      const result = await gateway.icon({
        client: plane,
        query: { entry, ...(digest === undefined ? {} : { digest }) },
        signal,
      });
      // An ask that was dropped has no answer: it is no word that the plane has no picture.
      signal.throwIfAborted();
      return result.response?.ok === true && result.data !== undefined ? result.data : null;
    },
    staleTime: Infinity,
    retry: false,
  };
}

/** One file of a package the plane holds, as its bytes: a file a source
 * names may be no text. */
export async function readPackageBytes(digest: string, name: string): Promise<Blob> {
  const result = await gateway.packageFile({
    client: plane,
    path: { digest },
    query: { name },
    parseAs: 'blob',
  });
  return unwrap(result, name);
}

/** One file of a package, kept for as long as the package is: a
 * package's bytes never change under its digest. */
export function usePackageFile(
  digest: string | undefined,
  name: string | undefined,
): UseQueryResult<string> {
  return useQuery({
    queryKey: keys.packageFile(digest ?? '', name ?? ''),
    queryFn: () => readPackageFile(digest ?? '', name ?? ''),
    enabled: digest !== undefined && name !== undefined,
    staleTime: Infinity,
    retry: false,
  });
}

/** Asks the plane for the listing again: when a conversation that is
 * followed shows that a call began or ended, so the list is as fresh as
 * the last thing the reader saw happen, and never on a clock. */
export function useAskListing(): () => void {
  const client = useQueryClient();
  return useCallback(() => {
    void client.invalidateQueries({ queryKey: keys.ls });
    void client.invalidateQueries({ queryKey: keys.auth });
  }, [client]);
}

/** Asks again for what a call changes, after the reader sent or
 * cancelled one: the listing, the calls and what waits for a person.
 * The plane's agents as shipped stay as they were read: the one call that ships
 * something, a module's first call by itself, asks the plane's agents again on
 * its own (`useAskAgain`), where it is sent. */
export function useAskAfterCall(): () => void {
  const client = useQueryClient();
  return useCallback(() => {
    void client.invalidateQueries({ queryKey: keys.ls });
    void client.invalidateQueries({ queryKey: keys.auth });
    void client.invalidateQueries({ queryKey: ['calls'] });
  }, [client]);
}

// Tabs that share a workspace can tell each other to re-read the platform.
// Never share results, credentials or a client cache across connections.
let peers: BroadcastChannel | undefined;
export function listenForRefresh() {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    peers = new BroadcastChannel('cernanto.refresh.' + fileDatabase);
    peers.onmessage = () => {
      refreshPlatform(queryClient);
    };
  } catch {
    // Storage restrictions can disable cross-tab notifications.
  }
}

function refreshPlatform(client: QueryClient) {
  for (const queryKey of [
    ['namespaces'],
    notebookKeys.contracts,
    keys.ls,
    keys.agents,
    keys.auth,
    ['history'],
    ['calls'],
    keys.git,
  ])
    void client.invalidateQueries({ queryKey });
}

/** Read fresh data here and in the other tabs after an action or a manual refresh. */
export function useAskAgain(): () => void {
  const client = useQueryClient();
  return useCallback(() => {
    refreshPlatform(client);
    peers?.postMessage(null);
  }, [client]);
}

// GIT. A namespace's repository is asked about by the document's own
// operations for git, each in the page's namespace. What they answer is
// as fresh as its last asking, like everything else here, and every act
// of the reader's on the repository asks again.

/** Whether this page asks about a repository at all. The platform's
 * own namespace takes none, and the plane refuses the question there;
 * a page whose address names no namespace of the plane asks nothing. */
export const ASKS_GIT: boolean =
  HERE.refused === undefined && (ALL_NAMESPACES || HERE.namespace !== PLATFORM_NAMESPACE);

/** Where the page's namespace stands against its repository; on the
 * page of every namespace, the status of each that has one, under
 * `statuses`. A namespace with no repository answers `connected` false. */
export function useGitStatus(enabled = true): UseQueryResult<GitStatus> {
  return useQuery({
    queryKey: keys.gitStatus,
    queryFn: async () =>
      unwrap(await gateway.gitStatus({ client: plane }), "the repository's status"),
    enabled: enabled && ASKS_GIT,
    staleTime: 10_000,
  });
}

/** Where every namespace of the plane that has a repository stands:
 * what the namespace chooser's list says beside each name. */
export function useGitStatuses(enabled: boolean): UseQueryResult<GitStatus[]> {
  return useQuery({
    queryKey: [...keys.git, 'statuses'] as const,
    queryFn: async () =>
      unwrap(
        await gateway.gitStatus({ client: plane, query: { allNamespaces: 'true' } }),
        "the repositories' status",
      ).statuses ?? [],
    enabled,
    staleTime: 10_000,
  });
}

/** The repository the page's namespace is connected to. */
export function useGitRemote(enabled = true): UseQueryResult<GitRemote> {
  return useQuery({
    queryKey: keys.gitRemote,
    queryFn: async () => unwrap(await gateway.gitRemote({ client: plane }), 'the repository'),
    enabled,
    staleTime: 10_000,
  });
}

/** The branches and the tags of the namespace's repository. */
export function useGitBranches(enabled = true): UseQueryResult<GitBranchesResult> {
  return useQuery({
    queryKey: keys.gitBranches,
    queryFn: async () => unwrap(await gateway.gitBranches({ client: plane }), 'the branches'),
    enabled,
    staleTime: 15_000,
  });
}

/** What was changed here, of every agent that is not committed, as git
 * prints a diff of each. It is asked again where `stamp` moved: the
 * commits the namespace stands between, and the agents its groups list. */
export function useGitChanged(stamp: string, enabled = true): UseQueryResult<GitDiffResult> {
  return useQuery({
    queryKey: keys.gitDiff('here', stamp),
    queryFn: async () => unwrap(await gateway.gitDiff({ client: plane }), 'the changes'),
    enabled,
    staleTime: 10_000,
  });
}

/** What waits to be pulled, of every agent that is to pull or in both:
 * the diff from the commit each is level with to the one the last
 * fetch found. It asks the repository nothing. */
export function useGitToPull(stamp: string, enabled = true): UseQueryResult<GitDiffResult> {
  return useQuery({
    queryKey: keys.gitDiff('toPull', stamp),
    queryFn: async () =>
      unwrap(
        await gateway.gitDiff({ client: plane, query: { toPull: 'true' } }),
        'incoming changes',
      ),
    enabled,
    staleTime: 10_000,
  });
}

/** What one commit changed: each agent it holds otherwise than the
 * commit it was made on. A commit never changes, so its answer is kept. */
export function useGitCommitDiff(commit: string | undefined): UseQueryResult<GitDiffResult> {
  return useQuery({
    queryKey: keys.gitDiff('commit', commit ?? ''),
    queryFn: async () =>
      unwrap(
        await gateway.gitDiff({ client: plane, query: { commit: commit ?? '' } }),
        'changes in the commit',
      ),
    enabled: commit !== undefined,
    staleTime: Infinity,
  });
}

/** What an act would do: it asks the repository first, so it is asked
 * only where a screen shows it. */
export function useGitPlan(
  act: 'pull' | 'switch' | 'sync' | 'merge',
  to: string | undefined,
  enabled: boolean,
): UseQueryResult<GitPlanResult> {
  return useQuery({
    queryKey: keys.gitPlan(act, to ?? ''),
    queryFn: async () =>
      unwrap(
        await gateway.gitPlan({
          client: plane,
          body: { act, ...(to === undefined ? {} : { to }) },
        }),
        'the plan',
      ),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/** One page of the history: a first page, or the page after the ones
 * that `from` and `skip` name. */
export async function readGitLog(page: {
  all: boolean;
  agentId?: string | undefined;
  from?: string[] | undefined;
  skip?: number | undefined;
}): Promise<GitLogResult> {
  return unwrap(
    await gateway.gitLog({
      client: plane,
      query: {
        ...(page.all ? { all: 'true' as const } : {}),
        ...(page.agentId === undefined ? {} : { agentId: page.agentId }),
        ...(page.from === undefined ? {} : { from: page.from }),
        ...(page.skip === undefined ? {} : { skip: page.skip }),
      },
    }),
    'the history',
  );
}

/** The asks that a login of a repository waits on. A provider of logins
 * is the platform's, so its asks are of the platform's namespace: they
 * are asked for there by name, whatever namespace the page stands in.
 * They are asked for again at each record of the act that may raise
 * one, and every two seconds while that act runs, as the cli's own
 * watch of an act does: nothing in an act's stream says that a login
 * was asked for, or that one was refused and is asked for again. */
export function useGitAsks(enabled: boolean): UseQueryResult<AgentAsk[]> {
  return useQuery({
    queryKey: keys.gitAsks,
    queryFn: async () =>
      unwrap(
        await gateway.authList({ client: plane, query: OF_THE_PLATFORM }),
        "the repository's logins",
      ).asks.filter((ask) => ask.agent.startsWith('cernanto/git/provider/')),
    enabled,
    staleTime: 0,
    refetchInterval: enabled ? 2000 : false,
  });
}
