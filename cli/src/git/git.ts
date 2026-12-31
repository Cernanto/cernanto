// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import type { Command } from 'commander';
import { CernantoError, ensureNamespace, sourceFileNameOf } from '@cernanto/package-format';
import type { CernPackage } from '@cernanto/package-format';

import { answerOnScreen } from '../asks.js';
import { answersFromFile } from '../auth.js';
import { progressLine, showsInLog } from '../deploy/compile-view.js';
import { planLaying, sourceFilesOf, writeLaying } from '../deploy/granted-files.js';
import { currentPlane } from '../gateway-client.js';
import type {
  AgentAsk,
  CompileProgressResponse,
  GitPlanLine,
  GitPlanResult,
  GitRemote,
  GitStatus,
  TraceRecord,
} from '../gateway/types.gen.js';
import {
  commandNamespace,
  inNamespace,
  nameNamespace,
  namespaceHeader,
  pasted,
} from '../namespace.js';
import { fail, interactive, outputOf } from '../output.js';
import type { OutputOptions } from '../output.js';
import { ServerClient, callRoot } from '../server-client.js';
import { pipeIo, terminalIo } from '../terminal.js';
import { GitClient } from './client.js';
import type { GitActHeard } from './client.js';
import {
  branchesText,
  lsRemoteText,
  commitText,
  diffText,
  doneWords,
  intervalSeconds,
  intervalWords,
  logText,
  planCount,
  planText,
  remoteText,
  repositoryName,
  short,
  standsOn,
  statusTable,
  statusText,
  threeAnswers,
  wasLeft,
} from './print.js';

// `cernanto git` runs Git operations on the plane. A pull deploys committed packages without compiling them. A
// commit captures running agents. Status reports the current commit. Stream progress and the
// result from the API without reading a local workspace. This machine handles login prompts and
// writes merged files for `restore --merge --to`.

/** The agent whose calls the acts are, and the agents that ask for a login. */
const GIT_AGENT = 'cernanto/git';
const LOGIN_PROVIDERS = 'cernanto/git/provider/';

/** What an act left for a person: the exit a script reads it by. */
const LEFT_FOR_A_PERSON = 3;

/** What a run of an act shows and remembers. */
interface ActScreen {
  heard: GitActHeard;
  /** The lines the act told as it ran, so none is said twice. */
  told: Set<string>;
  /** Ends what the screen watches, once the act ended. */
  end(): Promise<void>;
}

/**
 * Handle one login request at a time for this Git operation. After `stop`, don't start any
 * more. `settled` resolves after the active prompt finishes.
 * @param git - The group's client, which lists the asks where they are.
 * @param accepts - Whether an ask is this act's own.
 * @param answer - Answers one ask.
 * @returns The way to stop the watch, and to wait for its last answer.
 */
function watchLoginAsks(
  git: GitClient,
  accepts: (ask: AgentAsk) => boolean,
  answer: (ask: AgentAsk) => Promise<void>,
): { stop: () => void; settled: () => Promise<void> } {
  const seen = new Set<string>();
  let chain: Promise<void> = Promise.resolve();
  let busy = false;
  let stopped = false;
  const over = (): boolean => stopped;
  const look = async (): Promise<void> => {
    if (busy || over()) return;
    busy = true;
    try {
      const waiting = await git.loginAsks();
      if (over()) return;
      for (const ask of waiting) {
        if (seen.has(ask.id) || !accepts(ask)) continue;
        seen.add(ask.id);
        chain = chain.then(() => (over() ? undefined : answer(ask))).catch(() => undefined);
      }
    } catch {
      // The plane hiccuped: the next look tries again.
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => {
    void look();
  }, 2000);
  timer.unref();
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
    settled: () => chain,
  };
}

/**
 * Print progress as it arrives. For operations that can request a login, watch the platform
 * namespace where the provider runs. Answer only requests from this operation, using the
 * terminal or fields supplied in a file.
 * @param git - The group's client.
 * @param asks - Present for an act that may ask for a login; `given` holds a file's fields.
 * @returns The screen.
 */
function actScreen(
  git: GitClient,
  asks?: {
    given?: Record<string, string> | undefined;
    /** Send progress and login prompts to stderr so stdout contains only the JSON response. */
    aside?: boolean;
  },
): ActScreen {
  const told = new Set<string>();
  const followed = new Set<string>();
  const plane = currentPlane();
  const namespace = commandNamespace();
  let held: string[] | undefined;
  const out = (text: string): void => {
    (asks?.aside === true ? process.stderr : process.stdout).write(text);
  };
  const write = (text: string): void => {
    if (held !== undefined) held.push(text);
    else out(text);
  };
  const watch =
    asks === undefined
      ? undefined
      : watchLoginAsks(
          git,
          (ask) =>
            ask.agent.startsWith(LOGIN_PROVIDERS) &&
            (followed.has(callRoot(ask.callId)) || ask.name.startsWith(`${namespace}@`)),
          async (ask) => {
            held = [];
            try {
              await answerOnScreen(
                plane,
                interactive() ? terminalIo() : { ...pipeIo(), write: out },
                ask,
                asks.given,
              );
            } catch (error) {
              held.push(
                `login failed: ${error instanceof Error ? error.message : String(error)}; run: ${pasted('auth login', `${ask.agent} ${ask.name}`, ask.agent)}\n`,
              );
            }
            const flush = held;
            held = undefined;
            for (const text of flush) out(text);
          },
        );
  return {
    told,
    heard: {
      onAccepted: (callId: string) => {
        followed.add(callRoot(callId));
      },
      onRecord: (record: TraceRecord) => {
        followed.add(callRoot(record.callId));
        if (record.kind !== 'log' || record.level === 'debug') return;
        told.add(record.message);
        write(`${record.message}\n`);
      },
    },
    end: async () => {
      watch?.stop();
      await watch?.settled();
    },
  };
}

/** Runs one act on its screen, and ends the screen however the act ended. */
async function onScreen<Result>(
  screen: ActScreen,
  act: (heard: GitActHeard) => Promise<Result>,
): Promise<Result> {
  try {
    return await act(screen.heard);
  } finally {
    await screen.end();
  }
}

/** Prints what an act's answer says of its plan's lines and the act
 * did not tell as it ran, and answers whether a line was left for a
 * person: one the plan left, or one the plane refused. */
function printLines(lines: GitPlanLine[] | undefined, told: Set<string>): boolean {
  let left = false;
  for (const line of lines ?? []) {
    if (wasLeft(line)) left = true;
    const words = doneWords(line);
    if (!told.has(words)) process.stdout.write(`${words}\n`);
  }
  return left;
}

/** The first line of an act that goes to a commit: the repository, where
 * the namespace is, and the two commits. */
function goesLine(status: GitStatus | GitRemote, plan: GitPlanResult): string {
  const span =
    plan.commit === undefined ? '' : `   ${short(plan.from) || 'no commit'}..${short(plan.commit)}`;
  return `${repositoryName(status.place)}   ${standsOn(status)}${span}\nplan      ${planCount(plan.lines, plan.notebooks)}\n`;
}

/** The removals a plan holds, each allowed by `--prune`. */
function removalsOf(plan: GitPlanResult, prune: boolean | undefined): string[] {
  return prune === true
    ? plan.lines.filter((line) => line.does === 'remove').map((line) => line.agentId)
    : [];
}

/** The git agent's traces stand at on from the first clone: a release's
 * agent stores nothing until someone sets it, and with nothing stored an
 * act shows no line before its answer. */
async function tracesOn(client: ServerClient): Promise<void> {
  try {
    const line = (await client.ls(GIT_AGENT)).agents.find((one) => one.agentId === GIT_AGENT);
    if (line?.traces === 'off') await client.agentTraces(GIT_AGENT, 'on');
  } catch {
    // The clone goes on without them, and tells its answer alone.
  }
}

/** An address that carries a login is refused before anything is sent:
 * a token in an argument would be kept by the plane with the call. */
function refuseLoginInAddress(address: string): void {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return;
  }
  if (
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    (url.username !== '' || url.password !== '')
  ) {
    throw new CernantoError({
      kind: 'terminal',
      message:
        'Remove credentials from the repository address. The plane will ask you to sign in separately. If you pasted a token, revoke it with the provider.',
    });
  }
}

/** The sync settings a command's flags name, each where it was said. */
function syncOf(options: {
  syncPolicy?: string;
  syncInterval?: string;
  allowEmpty?: boolean;
}): { policy?: string; interval?: number; allowEmpty?: boolean } | undefined {
  const sync = {
    ...(options.syncPolicy === undefined ? {} : { policy: options.syncPolicy }),
    ...(options.syncInterval === undefined
      ? {}
      : { interval: intervalSeconds(options.syncInterval) }),
    ...(options.allowEmpty === undefined ? {} : { allowEmpty: options.allowEmpty }),
  };
  return Object.keys(sync).length === 0 ? undefined : sync;
}

/** What a connection that is kept in sync prints of it. */
function syncLines(remote: GitRemote): string {
  const sync = remote.sync;
  if (sync === undefined || sync.policy === 'none') return 'sync policy   none\n';
  return [
    `sync policy   ${sync.policy}, ${intervalWords(sync.interval)}`,
    '              Sync removes agents deleted from the branch and overwrites local changes.',
    ...(remote.webhook === undefined
      ? []
      : [
          "webhook       To sync immediately, add this URL to your provider's push events.",
          `              ${remote.webhook}`,
        ]),
    '',
  ].join('\n');
}

/** Ends a command with the exit of an act that left something for a person. */
function leftForAPerson(): void {
  process.exitCode = LEFT_FOR_A_PERSON;
}

/**
 * Lays the merged texts of an agent under a folder: the source at the
 * place its id names, and each merged file where the source's own grant
 * puts it. All or nothing, and over nothing.
 * @param agentId - The agent.
 * @param merged - The merged source and files, as the plane answered them.
 * @param folder - The folder.
 * @returns The paths written, from the folder.
 */
export function layMerged(
  agentId: string,
  merged: { source: string; files: { path: string; text?: string; binary?: boolean }[] },
  folder: string,
): { paths: string[]; binary: string[] } {
  const root = resolve(folder);
  const files: Record<string, Buffer> = {};
  const tests: Record<string, Buffer> = {};
  const binary: string[] = [];
  for (const file of merged.files) {
    if (file.text === undefined) {
      binary.push(file.path);
      continue;
    }
    if (file.path.startsWith('files/'))
      files[file.path.slice('files/'.length)] = Buffer.from(file.text, 'utf8');
    else if (file.path.startsWith('tests/'))
      tests[file.path.slice('tests/'.length)] = Buffer.from(file.text, 'utf8');
  }
  const pkg = {
    source: merged.source,
    manifest: { name: agentId } as CernPackage['manifest'],
    files,
    tests,
  };
  const source = sourceFilesOf(root, sourceFileNameOf(agentId), pkg);
  if ('problem' in source) {
    throw new CernantoError({
      kind: 'terminal',
      message: `nothing was written: ${source.problem}`,
    });
  }
  const laying = planLaying(root, source.files);
  if (laying.problems.length > 0) {
    throw new CernantoError({
      kind: 'terminal',
      message: `nothing was written:\n  ${laying.problems.join('\n  ')}`,
    });
  }
  writeLaying(laying.writes);
  return {
    paths: source.files.map((one) =>
      one.path
        .slice(root.length + 1)
        .split('\\')
        .join('/'),
    ),
    binary,
  };
}

/** Follows the compile of a deploy from source by its id, and prints
 * each step as a deploy's log prints it, until it is told to stop. */
export function followCompile(
  client: Pick<ServerClient, 'compileProgress'>,
  compileId: string,
): { stop: () => Promise<void> } {
  let shown = 0;
  let progress: CompileProgressResponse | undefined;
  let pending: Promise<void> | undefined;
  const look = async (): Promise<void> => {
    try {
      progress = await client.compileProgress(compileId);
      for (const record of progress.steps.slice(shown)) {
        if (showsInLog(record)) process.stdout.write(`${progressLine(record)}\n`);
      }
      shown = progress.steps.length;
    } catch {
      // No compile wrote under the id yet, or the plane hiccuped: the next look tries again.
    }
  };
  const timer = setInterval(() => {
    pending ??= look().finally(() => {
      pending = undefined;
    });
  }, 2000);
  timer.unref();
  return {
    stop: async () => {
      clearInterval(timer);
      await pending;
      if (progress?.status !== 'done' && progress?.status !== 'failed') await look();
      // A cancelled call can leave progress saying running. Only the
      // compiler can check that the same attempt has actually ended.
      if (progress?.attemptId) {
        const { callId, attemptId } = progress;
        await client
          .compileProgress(compileId, { take: true, call: callId, attemptId })
          .catch(() => undefined);
      }
    },
  };
}

/**
 * Gives a verb that stands under a verb of a namespace the same option:
 * `git remote set` under `git remote`. The option is read wherever on
 * the line it was said, the verb's own or the one above it.
 * @param command - The verb.
 */
function underANamespacedVerb(command: Command): void {
  command.option(
    '-n, --namespace <name>',
    "use this namespace for the command. Defaults to the context's namespace or, if unset, default",
  );
  command.hook('preAction', (thisCommand) => {
    const said = thisCommand.optsWithGlobals<{ namespace?: string }>();
    try {
      nameNamespace(said.namespace);
    } catch (error) {
      process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(2);
    }
  });
}

interface OutputFlags {
  output?: string;
  headers?: boolean;
}

export function registerGit(program: Command): Command {
  const git = program
    .command('git')
    .description('connect a namespace to a Git repository, inspect changes and sync commits');

  git
    .command('clone')
    .argument(
      '<address>',
      'an HTTPS or SSH URL without credentials, or a directory on the machine running the plane',
    )
    .option(
      '--branch <name>',
      "branch to use. Defaults to the repository's default branch, or main if it has none",
    )
    .option('--follow', 'follow the repository without pushing changes back')
    .option(
      '--provider <word>',
      'sign in through a browser with github, gitlab or bitbucket instead of supplying a token',
    )
    .option(
      '--from <file>',
      'read login fields from a JSON file without prompting. Use - for standard input',
    )
    .option(
      '--sync-policy <policy>',
      'set to automated to follow the branch and keep the namespace in sync with it',
    )
    .option(
      '--sync-interval <time>',
      'how often to check the branch (3m, 90s or 1h, for example). Use 0 to disable the timer',
    )
    .option('--allow-empty', 'allow a sync to remove the last agent from the namespace')
    .description('connect the repository and deploy agents missing from the namespace')
    .action(
      async (
        address: string,
        options: {
          branch?: string;
          follow?: boolean;
          provider?: string;
          from?: string;
          syncPolicy?: string;
          syncInterval?: string;
          allowEmpty?: boolean;
        },
      ) => {
        try {
          refuseLoginInAddress(address);
          const sync = syncOf(options);
          const given = options.from === undefined ? undefined : answersFromFile(options.from);
          const client = new GitClient();
          process.stdout.write(namespaceHeader());
          // Create the requested namespace if needed before cloning into it. Use the same API
          // available to an operator.
          const plane = new ServerClient();
          if ((await ensureNamespace(plane, commandNamespace())).made) {
            process.stdout.write(`made the namespace ${commandNamespace()}\n`);
          }
          await tracesOn(plane);
          const screen = actScreen(client, { given });
          const cloned = await onScreen(screen, (heard) =>
            client.clone(
              {
                address,
                ...(options.branch === undefined ? {} : { branch: options.branch }),
                ...(options.follow === true || sync?.policy === 'automated'
                  ? { follow: true }
                  : {}),
                ...(options.provider === undefined ? {} : { provider: options.provider }),
                attended: interactive() || given !== undefined,
              },
              heard,
            ),
          );
          const status = cloned.status;
          process.stdout.write(
            `${repositoryName(status.place)}   ${status.writes === false ? 'follows ' : ''}${standsOn(status)}${sync?.policy === 'automated' ? ', kept in sync' : ''}\n`,
          );
          if (sync !== undefined) process.stdout.write(syncLines(await client.remoteSet({ sync })));
          process.stdout.write(`${threeAnswers(status)}\n`);
          if ((status.apart?.length ?? 0) > 0) leftForAPerson();
        } catch (error) {
          fail(error);
        }
      },
    );

  git
    .command('ls-remote')
    .argument(
      '<address>',
      'an HTTPS or SSH URL without credentials, or a directory on the machine running the plane',
    )
    .option(
      '--provider <word>',
      'sign in through a browser with github, gitlab or bitbucket instead of supplying a token',
    )
    .option(
      '--from <file>',
      'read login fields from a JSON file without prompting. Use - for standard input',
    )
    .option('-o, --output <format>', 'table or json')
    .description(
      'list remote branches and mark the default branch without connecting the namespace',
    )
    .action(
      async (address: string, options: OutputFlags & { provider?: string; from?: string }) => {
        try {
          refuseLoginInAddress(address);
          const given = options.from === undefined ? undefined : answersFromFile(options.from);
          const client = new GitClient();
          const attended = interactive() || given !== undefined;
          const body = {
            address,
            ...(options.provider === undefined ? {} : { provider: options.provider }),
            ...(attended ? { attended: true } : {}),
          };
          const found = attended
            ? await onScreen(
                actScreen(client, { given, aside: outputOf(options).output === 'json' }),
                (heard) => client.lsRemote(body, heard),
              )
            : await client.lsRemote(body);
          process.stdout.write(lsRemoteText(found, outputOf(options)));
        } catch (error) {
          fail(error);
        }
      },
    );

  const remote = git
    .command('remote')
    .option('-o, --output <format>', 'table or json')
    .description(
      'show the connected repository, configure commits and sync, change logins or disconnect',
    )
    .action(async (options: OutputFlags) => {
      try {
        process.stdout.write(
          remoteText(await new GitClient().remote(), pasted('git remote set'), outputOf(options)),
        );
      } catch (error) {
        fail(error);
      }
    });
  remote
    .command('set')
    .option('--name <name>', 'author name for commits from this namespace')
    .option('--email <email>', 'author email for commits from this namespace')
    .option(
      '--sync-policy <policy>',
      'set to automated to keep the namespace in sync or none to stop automatic sync',
    )
    .option(
      '--sync-interval <time>',
      'check the branch at this interval (3m, 90s or 1h, for example). Minimum 1 minute. Use 0 to disable the timer',
    )
    .option('--allow-empty', 'allow a sync to remove the last agent from the namespace')
    .option('--no-allow-empty', 'prevent a sync from removing the last agent')
    .description('configure the commit author and automatic sync for this namespace')
    .action(
      async (options: {
        name?: string;
        email?: string;
        syncPolicy?: string;
        syncInterval?: string;
        allowEmpty?: boolean;
      }) => {
        try {
          const sync = syncOf(options);
          if (options.name === undefined && options.email === undefined && sync === undefined) {
            throw new Error(
              'nothing to set: --name, --email, --sync-policy, --sync-interval or --allow-empty',
            );
          }
          process.stdout.write(namespaceHeader());
          const set = await new GitClient().remoteSet({
            ...(options.name === undefined ? {} : { name: options.name }),
            ...(options.email === undefined ? {} : { email: options.email }),
            ...(sync === undefined ? {} : { sync }),
          });
          if (options.name !== undefined || options.email !== undefined) {
            process.stdout.write(
              `${repositoryName(set.place)}   commits carry ${set.name ?? 'no name'} <${set.email ?? 'no email'}>\n`,
            );
          }
          if (sync !== undefined) process.stdout.write(syncLines(set));
        } catch (error) {
          fail(error);
        }
      },
    );
  remote
    .command('login')
    .option(
      '--provider <word>',
      'sign-in method for the new login (token, ssh, github, gitlab or bitbucket)',
    )
    .option('--from <file>', 'read login fields from a JSON file. Use - for standard input')
    .description('replace the saved login for this repository')
    .action(async (options: { provider?: string; from?: string }) => {
      try {
        const given = options.from === undefined ? undefined : answersFromFile(options.from);
        const client = new GitClient();
        process.stdout.write(namespaceHeader());
        const screen = actScreen(client, { given });
        const after = await onScreen(screen, (heard) =>
          client.remoteLogin(
            {
              ...(options.provider === undefined ? {} : { provider: options.provider }),
              attended: interactive() || given !== undefined,
            },
            heard,
          ),
        );
        process.stdout.write(`login     ${after.login?.line ?? 'none is needed'}\n`);
      } catch (error) {
        fail(error);
      }
    });
  remote
    .command('remove')
    .description('disconnect from the repository and leave all agents running')
    .action(async () => {
      try {
        const client = new GitClient();
        const [connected, status] = await Promise.all([client.remote(), client.status()]);
        if (!connected.connected || connected.connection === undefined) {
          throw new CernantoError({
            kind: 'terminal',
            message: `${commandNamespace()} is not connected to a repository`,
          });
        }
        process.stdout.write(namespaceHeader());
        // What a disconnect cannot stop is said before anything is retired.
        if (status.undecided !== undefined) {
          process.stdout.write(
            `Commit ${short(status.undecided.commit)} may still reach ${status.undecided.branch} after you disconnect.\n`,
          );
        }
        for (const one of status.deploying ?? []) {
          process.stdout.write(
            `Deployment ${one.id} hasn't reported a result yet. It may still deploy agents to this namespace.\n`,
          );
        }
        const screen = actScreen(client);
        await onScreen(screen, (heard) => client.remoteRemove(connected.connection ?? '', heard));
        process.stdout.write(
          `disconnected ${connected.place ?? 'the repository'}; every agent goes on running\n`,
        );
        if (connected.webhook !== undefined) {
          process.stdout.write('The webhook no longer works. Remove it at the provider.\n');
        }
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('status')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description('show the current commit, uncommitted changes and incoming changes')
    .action(async (options: OutputFlags & { allNamespaces?: boolean }) => {
      try {
        const client = new GitClient();
        if (options.allNamespaces === true) {
          process.stdout.write(statusTable(await client.statuses(), outputOf(options)));
          return;
        }
        process.stdout.write(statusText(await client.status(), outputOf(options)));
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('fetch')
    .description('check the repository for changes without deploying anything')
    .action(async () => {
      try {
        const status = await new GitClient().fetch();
        process.stdout.write(statusText(status, {}));
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('pull')
    .option('--prune', 'remove agents that the repository no longer contains')
    .option(
      '--dry-run',
      'preview the pull without applying it. Any interrupted operation finishes first',
    )
    .description('update the namespace to the latest commit on its branch')
    .action(async (options: { prune?: boolean; dryRun?: boolean }) => {
      try {
        const client = new GitClient();
        const plan = await client.plan({ act: 'pull' });
        if (options.dryRun === true) {
          process.stdout.write(planText(plan, {}));
          return;
        }
        process.stdout.write(namespaceHeader());
        process.stdout.write(goesLine(await client.remote(), plan));
        const screen = actScreen(client);
        const pulled = await onScreen(screen, (heard) =>
          client.pull({ plan: plan.plan, removals: removalsOf(plan, options.prune) }, heard),
        );
        const left = printLines(pulled.lines, screen.told);
        process.stdout.write(`${threeAnswers(pulled.status)}\n`);
        if (left) leftForAPerson();
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('sync')
    .option(
      '--dry-run',
      'preview the sync without applying it. Any interrupted operation finishes first',
    )
    .description('sync a read-only namespace now to mirror the latest commit on its branch')
    .action(async (options: { dryRun?: boolean }) => {
      try {
        const client = new GitClient();
        const plan = await client.plan({ act: 'sync' });
        if (options.dryRun === true) {
          process.stdout.write(planText(plan, {}));
          return;
        }
        process.stdout.write(namespaceHeader());
        process.stdout.write(goesLine(await client.remote(), plan));
        const screen = actScreen(client);
        const synced = await onScreen(screen, (heard) => client.sync({ plan: plan.plan }, heard));
        const left = printLines(synced.lines, screen.told);
        process.stdout.write(`${threeAnswers(synced.status)}\n`);
        if (left) leftForAPerson();
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('switch')
    .argument('<branch-tag-or-commit>')
    .option('--prune', 'remove agents missing from the target version')
    .option(
      '--dry-run',
      'preview the switch without applying it. Any interrupted operation finishes first',
    )
    .description('switch the namespace to a branch, tag or commit')
    .action(async (to: string, options: { prune?: boolean; dryRun?: boolean }) => {
      try {
        const client = new GitClient();
        const plan = await client.plan({ act: 'switch', to });
        if (options.dryRun === true) {
          process.stdout.write(planText(plan, {}));
          return;
        }
        process.stdout.write(namespaceHeader());
        process.stdout.write(
          `${repositoryName((await client.remote()).place)}   ${to}   ${short(plan.from) || 'no commit'}..${short(plan.commit)}\nplan      ${planCount(plan.lines, plan.notebooks)}\n`,
        );
        const screen = actScreen(client);
        const switched = await onScreen(screen, (heard) =>
          client.switch({ to, plan: plan.plan, removals: removalsOf(plan, options.prune) }, heard),
        );
        const left = printLines(switched.lines, screen.told);
        process.stdout.write(`${threeAnswers(switched.status)}\n`);
        if (left) leftForAPerson();
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('commit')
    .argument(
      '[agents...]',
      'agents to commit. Defaults to all uncommitted agents unless you use --notebook',
    )
    .requiredOption('-m, --message <message>', 'commit message')
    .option('--prune', 'remove files from the repository if no agent uses them anymore')
    .option(
      '--replace <path...>',
      "allow an agent's file to overwrite the file at this path in the repository",
    )
    .option(
      '--notebook <name...>',
      'commit a notebook by name or a workspace file as file:<workspace-path>. Omit agent IDs to commit only these entries',
    )
    .description('commit the deployed agents and saved notebooks you select, then push immediately')
    .action(
      async (
        agents: string[],
        options: { message: string; prune?: boolean; replace?: string[]; notebook?: string[] },
      ) => {
        try {
          const client = new GitClient();
          process.stdout.write(namespaceHeader());
          const screen = actScreen(client);
          const made = await onScreen(screen, (heard) =>
            client.commit(
              {
                message: options.message,
                ...(agents.length === 0 ? {} : { agents }),
                ...(options.prune === true ? { prune: true } : {}),
                ...(options.replace === undefined ? {} : { replace: options.replace }),
                ...(options.notebook === undefined ? {} : { notebooks: options.notebook }),
              },
              heard,
            ),
          );
          const said = `committed ${short(made.commit)}, pushed to ${made.branch}`;
          if (!screen.told.has(said)) process.stdout.write(`${said}\n`);
          process.stdout.write(commitText(made));
          process.stdout.write(`${threeAnswers(made.status)}\n`);
        } catch (error) {
          fail(error);
        }
      },
    );

  git
    .command('branch')
    .argument('[name]', 'create a branch for subsequent commits')
    .option('-o, --output <format>', 'table or json')
    .description('list branches and tags, or give a name to create a branch')
    .action(async (name: string | undefined, options: OutputFlags) => {
      try {
        const client = new GitClient();
        if (name === undefined) {
          process.stdout.write(branchesText(await client.branches(), outputOf(options)));
          return;
        }
        process.stdout.write(namespaceHeader());
        const made = await client.branch(name);
        process.stdout.write(
          `${repositoryName((await client.remote()).place)}   ${made.branch}   a new branch, from ${made.from}${made.commit === undefined ? '' : ` at ${short(made.commit)}`}\n`,
        );
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('merge')
    .argument('[branch]', 'branch to merge into the current branch')
    .option('--prune', 'remove agents deleted on the other branch')
    .option('--abort', 'cancel the pending merge and undo its changes')
    .option('-m, --message <message>', 'message for the automatic merge commit')
    .option(
      '--dry-run',
      'preview the merge without applying it. Any interrupted operation finishes first',
    )
    .description('merge another branch into the current branch')
    .action(
      async (
        branch: string | undefined,
        options: { prune?: boolean; abort?: boolean; message?: string; dryRun?: boolean },
      ) => {
        try {
          const client = new GitClient();
          if (options.abort === true) {
            process.stdout.write(namespaceHeader());
            const screen = actScreen(client);
            const dropped = await onScreen(screen, (heard) => client.merge({ abort: true }, heard));
            process.stdout.write(`the merge is dropped\n${threeAnswers(dropped.status)}\n`);
            return;
          }
          if (branch === undefined)
            throw new Error('specify a branch to merge or use --abort to cancel the current merge');
          const plan = await client.plan({ act: 'merge', to: branch });
          if (options.dryRun === true) {
            process.stdout.write(planText(plan, {}));
            return;
          }
          process.stdout.write(namespaceHeader());
          const connected = await client.remote();
          process.stdout.write(
            `${repositoryName(connected.place)}   ${branch} into ${standsOn(connected)}   ${short(plan.commit)}\nplan      ${planCount(plan.lines, plan.notebooks)}\n`,
          );
          const screen = actScreen(client);
          const merged = await onScreen(screen, (heard) =>
            client.merge(
              {
                branch,
                plan: plan.plan,
                removals: removalsOf(plan, options.prune),
                ...(options.message === undefined ? {} : { message: options.message }),
              },
              heard,
            ),
          );
          const left = printLines(merged.lines, screen.told);
          const unsettled = merged.unsettled ?? [];
          if (unsettled.length > 0) {
            process.stdout.write(
              [
                `the merge waits for ${String(unsettled.length)}: ${unsettled.join(', ')}`,
                ...unsettled.map(
                  (agentId) =>
                    `  settle it: ${pasted('git restore', `${agentId} --ours`)}, or --theirs; a merged draft: ${pasted('git restore', `${agentId} --merge --to FOLDER`)}`,
                ),
                `  then: ${pasted('git commit', '-m MESSAGE')}; to drop the merge: ${pasted('git merge', '--abort')}`,
                '',
              ].join('\n'),
            );
          }
          if (merged.pullRequest !== undefined) {
            process.stdout.write(`pull request   ${merged.pullRequest}\n`);
          }
          process.stdout.write(`${threeAnswers(merged.status)}\n`);
          if (left || unsettled.length > 0) leftForAPerson();
        } catch (error) {
          fail(error);
        }
      },
    );

  git
    .command('restore')
    .argument('[agent]')
    .option(
      '--notebook <name>',
      'discard changes to a notebook and restore its committed version. Omit the agent ID',
    )
    .option('--source <commit>', 'deploy the agent from this commit')
    .option('--discard', 'discard changes to the agent in this namespace')
    .option('--ours', 'resolve a conflict by keeping the deployed version')
    .option('--theirs', "resolve a conflict by deploying the repository's version")
    .option(
      '--merge',
      "preview a three-way merge of the agent's text without resolving the conflict",
    )
    .option('--to <folder>', 'write the merged files to this folder when using --merge')
    .description('restore an agent or notebook from Git, or resolve a conflict in an agent')
    .action(
      async (
        named: string | undefined,
        options: {
          notebook?: string;
          source?: string;
          discard?: boolean;
          ours?: boolean;
          theirs?: boolean;
          merge?: boolean;
          to?: string;
        },
      ) => {
        try {
          // A NOTEBOOK HAS ONE WAY BACK: what the level commit holds of
          // it. It names no agent and takes no way of an agent's.
          if (options.notebook !== undefined) {
            if (
              named !== undefined ||
              options.source !== undefined ||
              options.discard === true ||
              options.ours === true ||
              options.theirs === true ||
              options.merge === true
            ) {
              throw new Error(
                'Use --notebook NAME on its own to restore the notebook from the current commit. Omit the agent ID and agent options.',
              );
            }
            process.stdout.write(namespaceHeader());
            const back = await new GitClient().notebookRestore(options.notebook);
            process.stdout.write(
              `${back.name}   the notebook is as the commit holds it\n${threeAnswers(back.status)}\n`,
            );
            return;
          }
          if (named === undefined) {
            throw new Error('specify an agent ID or use --notebook NAME to restore a notebook');
          }
          const agentId = named;
          const ways = [
            ...(options.source === undefined ? [] : ['source']),
            ...(options.discard === true ? ['discard'] : []),
            ...(options.ours === true ? ['ours'] : []),
            ...(options.theirs === true ? ['theirs'] : []),
            ...(options.merge === true ? ['merge'] : []),
          ];
          if (ways.length !== 1) {
            throw new Error(
              'choose one restore option: --source COMMIT, --discard, --ours, --theirs or --merge --to FOLDER',
            );
          }
          const way = ways[0] ?? '';
          const client = new GitClient();
          if (way === 'merge') {
            if (options.to === undefined)
              throw new Error('specify where to save the merged files with --merge --to FOLDER');
            const screen = actScreen(client);
            const answer = await onScreen(screen, (heard) =>
              client.restore({ agentId, way }, heard),
            );
            if (answer.merged === undefined)
              throw new Error(`The plane returned no merged text for ${agentId}`);
            const laid = layMerged(agentId, answer.merged, options.to);
            for (const path of laid.paths) process.stdout.write(`${path}\n`);
            for (const path of laid.binary) {
              process.stdout.write(
                `Skipped ${path} because it isn't a text file. Choose --ours or --theirs for the agent.\n`,
              );
            }
            const conflicts = answer.conflicts ?? 0;
            process.stdout.write(
              conflicts === 0
                ? `the merged ${agentId} is in ${options.to}: deploy it, then ${pasted('git restore', `${agentId} --ours`)}\n`
                : `the merged ${agentId} is in ${options.to}, with ${String(conflicts)} place${conflicts === 1 ? '' : 's'} that git could not merge, between its marks: settle them, deploy it, then ${pasted('git restore', `${agentId} --ours`)}\n`,
            );
            if (conflicts > 0) leftForAPerson();
            return;
          }
          // The two words that settle name the repository's commit that this
          // command has just read, and print it.
          let commit = options.source;
          if (way === 'ours' || way === 'theirs') {
            const status = await client.status();
            commit =
              (status.apart ?? []).find((one) => one.agentId === agentId)?.offered ??
              status.fetched?.commit;
            if (commit !== undefined) process.stdout.write(`${way} names ${short(commit)}\n`);
          }
          process.stdout.write(namespaceHeader());
          const screen = actScreen(client);
          const restored = await onScreen(screen, (heard) =>
            client.restore({ agentId, way, ...(commit === undefined ? {} : { commit }) }, heard),
          );
          if (restored.status !== undefined)
            process.stdout.write(`${threeAnswers(restored.status)}\n`);
        } catch (error) {
          fail(error);
        }
      },
    );

  git
    .command('deploy')
    .argument(
      '[agents...]',
      'agents to compile. By default, compile agents that cannot be deployed as they are',
    )
    .option('--again', 'resume the last unfinished deployment from source in this namespace')
    .option('--forget <id>', 'remove a deployment with an unknown outcome from the list by ID')
    .description("compile and deploy agents from the namespace's current Git commit")
    .action(async (agents: string[], options: { again?: boolean; forget?: string }) => {
      try {
        const client = new GitClient();
        process.stdout.write(namespaceHeader());
        if (options.forget !== undefined) {
          const screen = actScreen(client);
          await onScreen(screen, (heard) => client.deploy({ forget: options.forget ?? '' }, heard));
          process.stdout.write(`forgot the deploy from source ${options.forget}\n`);
          return;
        }
        // The request names all that this command was shown: the connection,
        // the commit and the last deploy from source.
        const [connected, status] = await Promise.all([client.remote(), client.status()]);
        if (
          !connected.connected ||
          connected.connection === undefined ||
          connected.level === undefined
        ) {
          throw new CernantoError({
            kind: 'terminal',
            message: `${commandNamespace()} has no current Git commit to deploy from`,
          });
        }
        const id = `d-${randomUUID().slice(0, 8)}`;
        process.stdout.write(
          `${repositoryName(connected.place)}   ${standsOn(connected)}   at ${short(connected.level)}   deploy from source ${id}\n`,
        );
        const following = followCompile(new ServerClient(), id);
        const screen = actScreen(client);
        let deployed;
        try {
          deployed = await onScreen(screen, (heard) =>
            client.deploy(
              {
                request: {
                  id,
                  connection: connected.connection ?? '',
                  commit: connected.level ?? '',
                  ...(status.lastDeploy === undefined ? {} : { saw: status.lastDeploy }),
                },
                ...(agents.length === 0 ? {} : { agents }),
                ...(options.again === true ? { again: true } : {}),
              },
              heard,
            ),
          );
        } finally {
          await following.stop();
        }
        let failed = false;
        for (const one of deployed.agents ?? []) {
          const well = one.ended === 'compiled' || one.ended === 'current';
          if (!well) failed = true;
          process.stdout.write(
            `${well ? 'deployed' : 'not deployed'}   ${one.agentId}   ${one.ended}${one.why === undefined ? '' : `: ${one.why}`}\n`,
          );
        }
        if (deployed.status !== undefined)
          process.stdout.write(`${threeAnswers(deployed.status)}\n`);
        if (failed) process.exitCode = 1;
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('log')
    .argument('[agent]', 'limit the history to one agent')
    .option('--graph', 'draw the commit graph')
    .option('--all', 'include every branch and tag')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description(
      'show the commit history of the current branch and which namespaces use each commit',
    )
    .action(
      async (
        agentId: string | undefined,
        options: OutputFlags & { graph?: boolean; all?: boolean },
      ) => {
        try {
          const log = await new GitClient().log({
            ...(agentId === undefined ? {} : { agentId }),
            ...(options.graph === true ? { graph: true } : {}),
            ...(options.all === true ? { all: true } : {}),
          });
          process.stdout.write(logText(log, outputOf(options)));
        } catch (error) {
          fail(error);
        }
      },
    );

  git
    .command('diff')
    .argument('[agent]')
    .option('--to-pull', 'show incoming changes instead of changes in this namespace')
    .option(
      '--commit <commit>',
      'show what changed in one commit, specified by branch, tag or commit ID',
    )
    .option('--notebook <name>', 'show changes to one notebook instead of changes to agents')
    .option('-o, --output <format>', 'text or json')
    .description('show a Git diff for each changed source and notebook in this namespace')
    .action(
      async (
        agentId: string | undefined,
        options: OutputFlags & { toPull?: boolean; commit?: string; notebook?: string },
      ) => {
        try {
          const output: OutputOptions = outputOf(options);
          const diff = await new GitClient().diff(agentId, {
            ...(options.toPull === true ? { toPull: true } : {}),
            ...(options.commit === undefined ? {} : { commit: options.commit }),
            ...(options.notebook === undefined ? {} : { notebook: options.notebook }),
          });
          process.stdout.write(diffText(diff, output));
        } catch (error) {
          fail(error);
        }
      },
    );

  // EVERY COMMAND OF THE GROUP ACTS IN ONE NAMESPACE, said the way every
  // verb says it: its own `-n`, else the context's, else `default`. The
  // status alone lists, and takes every namespace at once.
  for (const verb of git.commands) inNamespace(verb, { all: verb.name() === 'status' });
  for (const verb of remote.commands) underANamespacedVerb(verb);
  return git;
}
