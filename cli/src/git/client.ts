// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from 'node:crypto';

import { CernantoError, PLATFORM_NAMESPACE } from '@cernanto/package-format';

import { currentPlane, gatewayClients, kindOfRefusal, unwrap } from '../gateway-client.js';
import type { GatewayClients, Plane } from '../gateway-client.js';
import * as gateway from '../gateway/sdk.gen.js';
import type {
  AgentAsk,
  AgentCallStreamEvent,
  GitBranchesResult,
  GitBranchResult,
  GitCloneBody,
  GitCloneResult,
  GitCommitBody,
  GitCommitResult,
  GitDeployBody,
  GitDeployResult,
  GitDiffResult,
  GitDisconnected,
  GitLogResult,
  GitLsRemoteBody,
  GitLsRemoteResult,
  GitMergeBody,
  GitMergeResult,
  GitNotebookRestored,
  GitPlanBody,
  GitPlanResult,
  GitPullBody,
  GitPullResult,
  GitRemote,
  GitRemoteLoginBody,
  GitRemoteSetBody,
  GitRestoreBody,
  GitRestoreResult,
  GitStatus,
  GitSwitchBody,
  GitSyncBody,
  GitSyncResult,
  TraceRecord,
} from '../gateway/types.gen.js';
import { commandNamespace, namespaceQuery } from '../namespace.js';

// The git group's own client: one method for each operation of the
// gateway's document for git, each a call of the function that is made
// from the document. A read answers its shape. An act is started by its
// own operation, under a key drawn for it once, and followed to its
// answer as the plane tells it.

/** What an act of the git agent is heard with while it runs. */
export interface GitActHeard {
  /** Hears the id of the act's call, once a copy took it. */
  onAccepted?: (callId: string) => void;
  /** Hears each record of the act's call as its copy makes it. */
  onRecord?: (record: TraceRecord) => void;
}

/** The body of an act, without the key its client draws for it. */
type ActOf<Body> = Omit<Body, 'idempotencyKey'>;

/** What the generated function of an act is handed beyond its request:
 * the client, and how the stream is read. */
interface StreamOptions {
  client: GatewayClients['longHaul'];
  fetch: typeof fetch;
  sseMaxRetryAttempts: number;
  onSseError: (error: unknown) => void;
}

/** The stream that the generated function of an act answers. */
type ActStream = Promise<{ stream: AsyncGenerator<unknown, unknown, unknown> }>;

/** The plane's refusal of a request, out of the body and the status it
 * answered with: in the plane's words where it gave any. */
async function refusalOf(response: Response, what: string): Promise<CernantoError> {
  const text = await response.text().catch(() => '');
  let error: { kind?: string; message?: string } | undefined;
  try {
    error = (JSON.parse(text) as { error?: { kind?: string; message?: string } }).error;
  } catch {
    // Not the plane's JSON: the status is the word.
  }
  return new CernantoError({
    kind:
      error?.kind === 'retryable'
        ? 'retryable'
        : kindOfRefusal(error === undefined ? {} : { error }, response.status),
    message: error?.message ?? `the plane answered ${String(response.status)} for ${what}`,
  });
}

export class GitClient {
  private readonly gateways: GatewayClients;
  private readonly named: { namespace?: string };

  constructor(plane: Plane = currentPlane(), namespace: string = commandNamespace()) {
    this.gateways = gatewayClients(plane);
    this.named = namespaceQuery(namespace);
  }

  /** Where the namespace stands against its repository. */
  async status(): Promise<GitStatus> {
    return unwrap(
      await gateway.gitStatus({ client: this.gateways.client, query: this.named }),
      '/v1/git/status',
    );
  }

  /** The status of every namespace of the plane that has a repository. */
  async statuses(): Promise<GitStatus[]> {
    return (
      unwrap(
        await gateway.gitStatus({
          client: this.gateways.client,
          query: { allNamespaces: 'true' },
        }),
        '/v1/git/status',
      ).statuses ?? []
    );
  }

  /** The repository the namespace is connected to. */
  async remote(): Promise<GitRemote> {
    return unwrap(
      await gateway.gitRemote({ client: this.gateways.client, query: this.named }),
      '/v1/git/remote',
    );
  }

  /** Sets what the namespace's commits carry and how it is kept in sync. */
  async remoteSet(body: GitRemoteSetBody): Promise<GitRemote> {
    return unwrap(
      await gateway.gitRemoteSet({ client: this.gateways.client, body, query: this.named }),
      '/v1/git/remote',
    );
  }

  /** The branches and the tags of the namespace's repository. */
  async branches(): Promise<GitBranchesResult> {
    return unwrap(
      await gateway.gitBranches({ client: this.gateways.client, query: this.named }),
      '/v1/git/branches',
    );
  }

  /** Puts the namespace on a new branch. */
  async branch(name: string): Promise<GitBranchResult> {
    return unwrap(
      await gateway.gitBranch({ client: this.gateways.client, body: { name }, query: this.named }),
      '/v1/git/branches',
    );
  }

  /** A page of the history of the namespace's repository. */
  async log(
    page: { agentId?: string; all?: boolean; from?: string[]; skip?: number; graph?: boolean } = {},
  ): Promise<GitLogResult> {
    return unwrap(
      await gateway.gitLog({
        client: this.gateways.client,
        query: {
          ...(page.agentId === undefined ? {} : { agentId: page.agentId }),
          ...(page.all === true ? { all: 'true' as const } : {}),
          ...(page.from === undefined ? {} : { from: page.from }),
          ...(page.skip === undefined ? {} : { skip: page.skip }),
          ...(page.graph === true ? { graph: 'true' as const } : {}),
          ...this.named,
        },
      }),
      '/v1/git/log',
    );
  }

  /** What was changed in the namespace since the commit it is level
   * with; with `toPull`, what waits to be pulled; with `commit`, what
   * that one commit changed. */
  async diff(
    agentId?: string,
    of: { toPull?: boolean; commit?: string; notebook?: string } = {},
  ): Promise<GitDiffResult> {
    return unwrap(
      await gateway.gitDiff({
        client: this.gateways.client,
        query: {
          ...(agentId === undefined ? {} : { agentId }),
          ...(of.toPull === true ? { toPull: 'true' as const } : {}),
          ...(of.commit === undefined ? {} : { commit: of.commit }),
          ...(of.notebook === undefined ? {} : { notebook: of.notebook }),
          ...this.named,
        },
      }),
      '/v1/git/diff',
    );
  }

  /** What an act would land, remove and leave, with the plan's id. It
   * asks the repository first, so it may take as long as a fetch. */
  async plan(body: GitPlanBody = {}): Promise<GitPlanResult> {
    return unwrap(
      await gateway.gitPlan({ client: this.gateways.longHaul, body, query: this.named }),
      '/v1/git/plan',
    );
  }

  /** Asks the repository what is new, and answers the status after it. */
  async fetch(): Promise<GitStatus> {
    return unwrap(
      await gateway.gitFetch({ client: this.gateways.longHaul, query: this.named }),
      '/v1/git/fetch',
    );
  }

  /** The branches of a repository that the namespace is not connected
   * to yet, and the one that is the repository's own. */
  async lsRemote(
    body: ActOf<GitLsRemoteBody>,
    heard: GitActHeard = {},
  ): Promise<GitLsRemoteResult> {
    return this.act('/v1/git/ls-remote', heard, (key, options) =>
      gateway.gitLsRemote({
        ...options,
        body: { ...body, idempotencyKey: key },
        query: this.named,
      }),
    );
  }

  /** Connects the namespace to a repository and deploys what it lacks. */
  async clone(body: ActOf<GitCloneBody>, heard: GitActHeard = {}): Promise<GitCloneResult> {
    return this.act('/v1/git/clone', heard, (key, options) =>
      gateway.gitClone({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Forgets the login of the namespace's repository and gets a new one. */
  async remoteLogin(body: ActOf<GitRemoteLoginBody>, heard: GitActHeard = {}): Promise<GitRemote> {
    return this.act('/v1/git/remote/login', heard, (key, options) =>
      gateway.gitRemoteLogin({
        ...options,
        body: { ...body, idempotencyKey: key },
        query: this.named,
      }),
    );
  }

  /** Disconnects the namespace from the connection its caller was shown. */
  async remoteRemove(connection: string, heard: GitActHeard = {}): Promise<GitDisconnected> {
    return this.act('/v1/git/remote', heard, (key, options) =>
      gateway.gitRemoteRemove({
        ...options,
        query: { connection, idempotencyKey: key, ...this.named },
      }),
    );
  }

  /** Makes the namespace level with the newest commit of its branch. */
  async pull(body: ActOf<GitPullBody>, heard: GitActHeard = {}): Promise<GitPullResult> {
    return this.act('/v1/git/pull', heard, (key, options) =>
      gateway.gitPull({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Makes a namespace that follows a mirror of its branch, now. */
  async sync(body: ActOf<GitSyncBody>, heard: GitActHeard = {}): Promise<GitSyncResult> {
    return this.act('/v1/git/sync', heard, (key, options) =>
      gateway.gitSync({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Makes the namespace level with a branch, a tag or a commit. */
  async switch(body: ActOf<GitSwitchBody>, heard: GitActHeard = {}): Promise<GitPullResult> {
    return this.act('/v1/git/switch', heard, (key, options) =>
      gateway.gitSwitch({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Commits agents as they run, and pushes the commit. */
  async commit(body: ActOf<GitCommitBody>, heard: GitActHeard = {}): Promise<GitCommitResult> {
    return this.act('/v1/git/commit', heard, (key, options) =>
      gateway.gitCommit({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Takes another branch into the namespace's own, or drops a merge that waits. */
  async merge(body: ActOf<GitMergeBody>, heard: GitActHeard = {}): Promise<GitMergeResult> {
    return this.act('/v1/git/merge', heard, (key, options) =>
      gateway.gitMerge({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Brings one agent to another version, or settles one changed in both. */
  async restore(body: ActOf<GitRestoreBody>, heard: GitActHeard = {}): Promise<GitRestoreResult> {
    return this.act('/v1/git/restore', heard, (key, options) =>
      gateway.gitRestore({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** Throws away what was changed here of one notebook: it is written
   * again as the commit the namespace is level with holds it. */
  async notebookRestore(name: string): Promise<GitNotebookRestored> {
    return unwrap(
      await gateway.gitNotebookRestore({
        client: this.gateways.client,
        body: { name },
        query: this.named,
      }),
      '/v1/git/notebook/restore',
    );
  }

  /** Deploys agents from the source the namespace's commit holds. */
  async deploy(body: ActOf<GitDeployBody>, heard: GitActHeard = {}): Promise<GitDeployResult> {
    return this.act('/v1/git/deploy', heard, (key, options) =>
      gateway.gitDeploy({ ...options, body: { ...body, idempotencyKey: key }, query: this.named }),
    );
  }

  /** The asks that a login of a repository waits on: they are of the
   * platform's namespace, where the providers of logins are. */
  async loginAsks(): Promise<AgentAsk[]> {
    return unwrap(
      await gateway.authList({
        client: this.gateways.client,
        query: { namespace: PLATFORM_NAMESPACE },
      }),
      '/v1/auth/accounts',
    ).asks;
  }

  /**
   * ONE ACT OF THE GIT AGENT, followed to its answer: the call's id once
   * a copy took the act, each record as the copy makes it, then the
   * act's answer, or its refusal in the git agent's words. The act is
   * made under a key drawn for it here, once. A stream that broke before
   * the plane said it took the act is asked for once more under that
   * same key, so the two requests are one act; one that broke after it
   * leaves the act running in the plane, and names the call to read.
   */
  private async act<Result>(
    what: string,
    heard: GitActHeard,
    start: (key: string, options: StreamOptions) => ActStream,
  ): Promise<Result> {
    const key = randomUUID();
    const send = this.gateways.longHaul.getConfig().fetch as typeof fetch;
    let callId: string | undefined;
    for (let tries = 0; ; tries += 1) {
      let refused: CernantoError | undefined;
      let lost: unknown;
      const { stream } = await start(key, {
        client: this.gateways.longHaul,
        // The plane's refusal of the request is read where it arrives:
        // the stream's own reader keeps a status and no words.
        fetch: (async (request: Request) => {
          const response = await send(request);
          if (!response.ok) refused = await refusalOf(response.clone(), what);
          return response;
        }) as typeof fetch,
        // The stream's own reader asks again by itself when its
        // connection fails; a request is made again here alone, and
        // under the act's own key.
        sseMaxRetryAttempts: 1,
        onSseError: (error: unknown) => {
          lost = error;
        },
      });
      for await (const data of stream) {
        const event = data as AgentCallStreamEvent;
        if (event.accepted !== undefined) {
          callId = event.accepted.callId;
          heard.onAccepted?.(callId);
        } else if (event.record !== undefined) {
          heard.onRecord?.(event.record);
        } else if (event.error !== undefined) {
          throw new CernantoError({
            kind: event.error.kind ?? 'terminal',
            message: event.error.message,
            ...(event.error.details === undefined ? {} : { details: event.error.details }),
          });
        } else if (event.lines === undefined && event.traces === undefined) {
          // The answer. The word that the agent's traces are off
          // (`traces`) is none: the answer follows it.
          return event.result as Result;
        }
      }
      // The stream ended with no answer: the plane refused the request,
      // or the connection was lost.
      if (refused !== undefined) {
        if (refused.kind !== 'retryable' || callId !== undefined || tries > 0) throw refused;
        continue;
      }
      if (callId === undefined && tries === 0) continue;
      if (lost instanceof CernantoError && callId === undefined) throw lost;
      throw new CernantoError({
        kind: 'retryable',
        message:
          callId === undefined
            ? `${what}: the stream ended before the plane said it took the act`
            : `${what}: the stream ended before the act's answer; the act goes on in the plane, and its call is ${callId}`,
      });
    }
  }
}
