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
import { ServerClient, callOfRequest } from '../server-client.js';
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

// `cernanto git`: a namespace of the plane connected to a git
// repository. A pull deploys what the repository's commits hold, with
// nothing compiled; a commit takes agents as they run; and a status
// says which commit a namespace is level with. EVERYTHING OF GIT RUNS
// ON THE PLANE: a command here sends one request to the gateway, shows
// the lines that come back and prints the answer. It reads no
// workspace and no package. Two things are this machine's own: a login
// is typed at its prompt, and `restore --merge --to` writes the merged
// texts into a folder here.

/** The agent whose calls the acts are, and the agents that ask for a login. */
const GIT_AGENT = 'cernanto/git';
const LOGIN_PROVIDERS = 'cernanto/git/provider/';

/** What an act left for a person: the exit a script reads it by. */
const LEFT_FOR_A_PERSON = 3;

/** A call's id before a link's mark, so that an ask raised inside a
 * linked call is matched with the call that the act runs as. */
function rootOf(id: string): string {
  const call = callOfRequest(id);
  return call.split('~')[0] ?? call;
}

/** What a run of an act shows and remembers. */
interface ActScreen {
  heard: GitActHeard;
  /** The lines the act told as it ran, so none is said twice. */
  told: Set<string>;
  /** Ends what the screen watches, once the act ended. */
  end(): Promise<void>;
}

/**
 * A watch on the asks that a login of a repository waits on, for the
 * life of one act: each ask the act raised is answered in this
 * terminal, one after another. After `stop` no answer begins, and
 * `settled` resolves once the answer in flight is done.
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
 * The screen of one act: each line the git agent tells is printed as it
 * comes, and, for an act that may ask for a login, the ask is answered
 * in this terminal, or from the fields a file gave. A login's ask is of
 * the platform's namespace, where its provider is, so it is looked for
 * there, among the asks that this act's own call raised.
 * @param git - The group's client.
 * @param asks - Present for an act that may ask for a login; `given` holds a file's fields.
 * @returns The screen.
 */
function actScreen(
  git: GitClient,
  asks?: {
    given?: Record<string, string> | undefined;
    /** True where the command's own answer is json: what the act
     * tells, and a login's own lines, are then written beside it, on
     * the error stream, so the answer is the whole of what is printed. */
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
            (followed.has(rootOf(ask.callId)) || ask.name.startsWith(`${namespace}@`)),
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
        followed.add(rootOf(callId));
      },
      onRecord: (record: TraceRecord) => {
        followed.add(rootOf(record.callId));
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
        'the address carries a login: give it without one, and the plane asks for the login; a token that came this far is to be revoked where it was made',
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
    '              what leaves the branch is removed here, and a change made here by hand is brought back',
    ...(remote.webhook === undefined
      ? []
      : [
          'webhook       optional, for a sync at once: add this address at the provider, for pushes',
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
    "the namespace to act in (the context's own, else default)",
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
    .description(
      'a namespace connected to a git repository: clone, pull and commit, and the commit each namespace is at',
    );

  git
    .command('clone')
    .argument(
      '<address>',
      'an https or ssh address with no login in it, or a folder of the plane machine',
    )
    .option('--branch <name>', "the branch to be on (the repository's own, else main)")
    .option('--follow', 'the namespace follows: it never writes the repository')
    .option(
      '--provider <word>',
      'sign in through the browser instead of a token: github, gitlab or bitbucket',
    )
    .option(
      '--from <file>',
      "a login's fields from a json file, - for stdin, with no person at the terminal",
    )
    .option(
      '--sync-policy <policy>',
      'automated keeps the namespace a mirror of the branch, which makes it follow',
    )
    .option(
      '--sync-interval <time>',
      'how often the plane looks at the branch: 3m, 90s, 1h, or 0 for no timer',
    )
    .option('--allow-empty', 'a sync may take the last agent out')
    .description(
      'connect a repository to the namespace, and deploy what the namespace does not hold',
    )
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
          // ONE COMMAND BRINGS A REPOSITORY INTO A NAMESPACE: the one it
          // names is made first where the plane has none of that name,
          // by the client, with the operations a person has.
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
      'an https or ssh address with no login in it, or a folder of the plane machine',
    )
    .option(
      '--provider <word>',
      'sign in through the browser instead of a token: github, gitlab or bitbucket',
    )
    .option(
      '--from <file>',
      "a login's fields from a json file, - for stdin, with no person at the terminal",
    )
    .option('-o, --output <format>', 'table or json')
    .description(
      'the branches of a repository before a clone, the one that is its own marked; connects nothing',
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
      'the repository the namespace is connected to; set what its commits carry, log in anew, or disconnect',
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
    .option('--name <name>', "the name the namespace's commits carry")
    .option('--email <email>', "the email the namespace's commits carry")
    .option(
      '--sync-policy <policy>',
      'automated keeps the namespace in sync from now on; none stops it',
    )
    .option(
      '--sync-interval <time>',
      'how often the plane looks: 3m, 90s, 1h, one minute at the least, or 0 for no timer',
    )
    .option('--allow-empty', 'a sync may take the last agent out')
    .option('--no-allow-empty', 'a sync refuses to take the last agent out')
    .description('set what the commits carry, and how the namespace is kept in sync')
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
      'the way of the new login: token, ssh, github, gitlab or bitbucket',
    )
    .option('--from <file>', "the login's fields from a json file, - for stdin")
    .description("forget the repository's login and give a new one")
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
    .description('disconnect the namespace from its repository; every agent goes on running')
    .action(async () => {
      try {
        const client = new GitClient();
        const [connected, status] = await Promise.all([client.remote(), client.status()]);
        if (!connected.connected || connected.connection === undefined) {
          throw new CernantoError({
            kind: 'terminal',
            message: `${commandNamespace()} is connected to no repository`,
          });
        }
        process.stdout.write(namespaceHeader());
        // What a disconnect cannot stop is said before anything is retired.
        if (status.undecided !== undefined) {
          process.stdout.write(
            `the commit ${short(status.undecided.commit)} may still reach ${status.undecided.branch}, in the repository that is left\n`,
          );
        }
        for (const one of status.deploying ?? []) {
          process.stdout.write(
            `the deploy from source ${one.id} has not ended here: its compiles may still land in this namespace\n`,
          );
        }
        const screen = actScreen(client);
        await onScreen(screen, (heard) => client.remoteRemove(connected.connection ?? '', heard));
        process.stdout.write(
          `disconnected ${connected.place ?? 'the repository'}; every agent goes on running\n`,
        );
        if (connected.webhook !== undefined) {
          process.stdout.write(
            'its webhook at the provider leads nowhere now, and can be taken out there\n',
          );
        }
      } catch (error) {
        fail(error);
      }
    });

  git
    .command('status')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description(
      'where the namespace stands: its commit, what is not committed, what waits to be pulled',
    )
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
    .description('ask the repository what is new; nothing is deployed')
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
    .option('--prune', 'remove the agents that are gone from the repository')
    .option(
      '--dry-run',
      'print what the pull would do, and make none of it (a command that was cut here is finished first)',
    )
    .description('make the namespace level with the newest commit of its branch')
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
      'print what the sync would do, and make none of it (a command that was cut here is finished first)',
    )
    .description('make a namespace that follows a mirror of the newest commit of its branch, now')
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
    .option('--prune', 'remove the agents that the other version does not hold')
    .option(
      '--dry-run',
      'print what the switch would do, and make none of it (a command that was cut here is finished first)',
    )
    .description('make the namespace level with a branch, a tag or a commit')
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
    .argument('[agents...]', 'the agents to commit (every agent that is not committed)')
    .requiredOption('-m, --message <message>', "the commit's message")
    .option('--prune', 'take out of the repository the files that no agent names any more')
    .option(
      '--replace <path...>',
      "let an agent's file take the place of one the repository holds there",
    )
    .option(
      '--notebook <name...>',
      'a notebook name or independent file:<workspace-path> to commit. With no agent named, only these entries are committed',
    )
    .description(
      'one commit of agents as they run and of notebooks as the namespace holds them, pushed at once',
    )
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
    .argument('[name]', 'a new branch, which the next commit goes to')
    .option('-o, --output <format>', 'table or json')
    .description('the branches and the tags; with a name, a new branch')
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
    .argument('[branch]', 'the branch to take into this one')
    .option('--prune', 'remove the agents that the other branch took out')
    .option('--abort', 'drop the merge that waits, and bring back what it changed')
    .option('-m, --message <message>', 'the message of the commit the merge makes itself')
    .option(
      '--dry-run',
      'print what the merge would do, and make none of it (a command that was cut here is finished first)',
    )
    .description('take another branch into the one the namespace is on')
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
          if (branch === undefined) throw new Error('merge names a branch, or --abort');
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
      'throw away what was changed here of a notebook, in the place of an agent',
    )
    .option('--source <commit>', 'deploy what that commit held of the agent')
    .option('--discard', 'throw away a change made here')
    .option('--ours', 'settle an agent changed here and in the repository: what runs stands')
    .option('--theirs', "settle it the other way: the repository's version is deployed")
    .option('--merge', "merge the agent's text three ways, and settle nothing")
    .option('--to <folder>', 'with --merge: the folder the merged texts are laid in')
    .description(
      'bring one agent to another version, settle one changed here and in the repository, or bring a notebook back to what the commit holds',
    )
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
                '--notebook NAME brings one notebook back to what the commit holds: it names no agent and takes no way',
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
            throw new Error('restore names an agent, or a notebook with --notebook NAME');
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
              'restore takes one way: --source COMMIT, --discard, --ours, --theirs or --merge --to FOLDER',
            );
          }
          const way = ways[0] ?? '';
          const client = new GitClient();
          if (way === 'merge') {
            if (options.to === undefined)
              throw new Error('--merge lays the merged texts in a folder: --to FOLDER');
            const screen = actScreen(client);
            const answer = await onScreen(screen, (heard) =>
              client.restore({ agentId, way }, heard),
            );
            if (answer.merged === undefined)
              throw new Error(`the plane answered no merged text for ${agentId}`);
            const laid = layMerged(agentId, answer.merged, options.to);
            for (const path of laid.paths) process.stdout.write(`${path}\n`);
            for (const path of laid.binary) {
              process.stdout.write(
                `${path} is no text and was not merged: say --ours or --theirs for the agent\n`,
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
    .argument('[agents...]', 'the agents to compile (every agent that is not fit to land)')
    .option('--again', 'begin where the last deploy from source has not ended here')
    .option('--forget <id>', 'take one deploy whose end never came back off the list')
    .description("deploy agents from the source the namespace's commit holds; it compiles")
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
            message: `${commandNamespace()} is level with no commit of a repository: there is no source to deploy from`,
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
    .argument('[agent]', "one agent's commits")
    .option('--graph', 'draw the history as git does')
    .option('--all', 'every branch and tag')
    .option('-o, --output <format>', 'table or json')
    .option('--no-headers', 'omit the header row')
    .description(
      "the commits of the namespace's branch, with the namespaces of the plane that are at each",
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
    .option('--to-pull', 'what waits to be pulled, in the place of what was changed here')
    .option('--commit <commit>', 'what one commit changed: a branch, a tag or a commit')
    .option('--notebook <name>', "one notebook's change alone, in the place of the agents'")
    .option('-o, --output <format>', 'text or json')
    .description('what was changed here, as git prints a diff of each source and of each notebook')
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
