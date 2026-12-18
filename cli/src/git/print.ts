// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import type {
  GitBranchesResult,
  GitCommitResult,
  GitDiffResult,
  GitLogCommit,
  GitLogResult,
  GitLsRemoteResult,
  GitNotebookLine,
  GitPlanLine,
  GitPlanResult,
  GitRemote,
  GitStatus,
} from '../gateway/types.gen.js';
import { dateTime, render, timeOfDay } from '../output.js';
import type { OutputOptions } from '../output.js';

// What the `git` group prints: a table for what is listed and a line
// for each thing said, the way `ls` and a deploy print. Every function
// here turns an answer of the plane into text and asks nothing.

/** A commit as a line shows it: its first seven signs. */
export function short(commit: string | undefined): string {
  return (commit ?? '').slice(0, 7);
}

/** A repository's own name: the last part of its place. A place that
 * is a folder is written as the plane's own system writes a path, so
 * its parts are told at either sign. */
export function repositoryName(place: string | undefined): string {
  const parts = (place ?? '').split(/[\\/]/).filter((part) => part !== '');
  return (parts[parts.length - 1] ?? '').replace(/\.git$/, '');
}

/** The branch, the tag or the commit a namespace is at, in a word. */
export function standsOn(of: Pick<GitStatus, 'branch' | 'stands'>): string {
  if (of.branch !== undefined) return of.branch;
  if (of.stands !== undefined) return of.stands.tag ?? short(of.stands.commit);
  return '-';
}

/** How often the plane looks, as a person says it. */
export function intervalWords(seconds: number): string {
  if (seconds === 0) return 'no timer';
  if (seconds % 3600 === 0) return `a look every ${String(seconds / 3600)}h`;
  if (seconds % 60 === 0) return `a look every ${String(seconds / 60)}m`;
  return `a look every ${String(seconds)}s`;
}

/**
 * The seconds a typed interval names: a plain number is seconds, and
 * `s`, `m` and `h` after one name the unit (`90`, `3m`, `1h`, `0`).
 * @param text - What was typed after `--sync-interval`.
 * @returns The seconds.
 * @example intervalSeconds('3m'); // 180
 */
export function intervalSeconds(text: string): number {
  const read = /^(\d+)([smh]?)$/.exec(text.trim());
  if (read === null) {
    throw new Error(
      `"${text}" is no interval: a number of seconds, or one with s, m or h after it`,
    );
  }
  const factor = read[2] === 'h' ? 3600 : read[2] === 'm' ? 60 : 1;
  return Number(read[1]) * factor;
}

/** One agent or several, counted in words. */
function counted(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

/** How many things of a namespace are not committed: its agents and
 * its notebooks, which a commit takes alike. */
export function notCommittedCount(status: GitStatus): number {
  return (status.notCommitted?.length ?? 0) + (status.notebooks?.notCommitted.length ?? 0);
}

/**
 * THE THREE ANSWERS on one line: the commit the namespace is level
 * with, whether anything is changed here, and whether what was landed
 * has started. `level with` is said only of a namespace that is at the
 * commit and clean.
 * @param status - The status of one namespace.
 * @returns The line, with no end.
 * @example threeAnswers(status); // 'at 9c41ab7   1 not committed   ready'
 */
export function threeAnswers(status: GitStatus): string {
  const at = status.level === undefined ? 'at no commit' : `at ${short(status.level.commit)}`;
  const changed = notCommittedCount(status);
  const started =
    status.ready === false && (status.starting?.length ?? 0) > 0
      ? `starting: ${(status.starting ?? []).join(', ')}`
      : 'ready';
  if (status.clean === true && status.level !== undefined) {
    return `level with ${short(status.level.commit)}   ${started}`;
  }
  return `${at}   ${String(changed)} not committed   ${started}`;
}

/** A titled table, with a blank line before it. */
function group(title: string, headers: string[], rows: string[][]): string {
  if (rows.length === 0) return '';
  return `\n${title}\n${render(rows, { headers, rows }, {})}`;
}

/**
 * The status of one namespace, as `cernanto git status` prints it.
 * @param status - The status.
 * @param options - `json` prints the plane's own answer.
 * @param utc - Clocks in UTC rather than this machine's zone.
 * @returns The text.
 * @example process.stdout.write(statusText(await client.gitStatus(), {}));
 */
export function statusText(status: GitStatus, options: OutputOptions, utc = false): string {
  if (options.output === 'json') return `${JSON.stringify(status, null, 2)}\n`;
  if (status.connected !== true) return 'no repository is connected: cernanto git clone ADDRESS\n';
  const lines: string[] = [];
  const how =
    status.stands !== undefined
      ? `stands at ${standsOn(status)}`
      : `${status.writes === false ? 'follows ' : ''}${standsOn(status)}`;
  lines.push(`${repositoryName(status.place)}   ${how} of ${status.place ?? ''}`);
  if (status.level === undefined) lines.push('at no commit');
  else {
    lines.push(
      `at ${short(status.level.commit)}   ${status.level.subject}   ${status.level.author}   ${dateTime(status.level.date, utc)}`,
    );
  }
  const started =
    status.ready === false && (status.starting?.length ?? 0) > 0
      ? `starting: ${(status.starting ?? []).join(', ')}`
      : 'ready';
  lines.push(`${String(notCommittedCount(status))} not committed   ${started}`);
  const sync = status.sync;
  if (sync !== undefined) {
    lines.push(`sync policy   ${sync.policy}, ${intervalWords(sync.interval)}`);
    const where = `${status.branch ?? ''} (${short(status.fetched?.commit)})`;
    const asOf =
      status.fetched === undefined ? '' : `   as of ${timeOfDay(status.fetched.at, utc)}`;
    lines.push(
      `sync status   ${sync.status === 'Synced' ? `Synced to ${where}` : `OutOfSync from ${where}`}${asOf}`,
    );
    if (sync.why !== undefined) lines.push(`              refused: ${sync.why}`);
    if (sync.refused !== undefined) {
      lines.push(
        `look          refused at ${timeOfDay(sync.refused.at, utc)}: ${sync.refused.why}`,
      );
    }
  }
  const merging = status.merging;
  if (merging !== undefined) {
    lines.push(
      merging.unsettled.length > 0
        ? `merging     ${merging.branch} (${short(merging.commit)})   waits for: ${merging.unsettled.join(', ')}`
        : `merging     ${merging.branch} (${short(merging.commit)})   every agent is settled: a commit ends the merge`,
    );
  }
  if (status.undecided !== undefined) {
    lines.push(
      `undecided   ${short(status.undecided.commit)}   may still reach ${status.undecided.branch}   since ${timeOfDay(status.undecided.since, utc)}`,
    );
  }
  for (const one of status.deploying ?? []) {
    lines.push(
      `began       ${one.id}   deploy from source   ${one.agents.join(', ')}   has not ended here   since ${timeOfDay(one.began, utc)}`,
    );
  }
  if (status.act !== undefined) {
    lines.push(`act         ${status.act.what}, since ${timeOfDay(status.act.since, utc)}`);
  }
  const fetched =
    status.fetched === undefined
      ? ''
      : `   as of ${timeOfDay(status.fetched.at, utc)}   ${short(status.fetched.commit)}`;
  return [
    `${lines.join('\n')}\n`,
    group(
      `TO PULL${fetched}`,
      ['AGENT', 'CHANGE'],
      (status.toPull ?? []).map((one) => [one.agentId, one.change]),
    ),
    group(
      'NOT COMMITTED',
      ['AGENT', 'CHANGE'],
      (status.notCommitted ?? []).map((one) => [one.agentId, one.change]),
    ),
    group(
      'IN BOTH',
      ['AGENT', 'THE REPOSITORY HOLDS'],
      (status.inBoth ?? []).map((agentId) => [
        agentId,
        short(
          (status.apart ?? []).find((one) => one.agentId === agentId)?.offered ??
            status.fetched?.commit,
        ) || '-',
      ]),
    ),
    group(
      'HIDDEN',
      ['AGENT'],
      (status.hidden ?? []).map((agentId) => [agentId]),
    ),
    group(
      'NOT FIT TO LAND',
      ['AGENT', 'WHY'],
      (status.notFit ?? []).map((one) => [one.agentId, one.why]),
    ),
    ...[false, true].map((data) =>
      group(
        data ? 'WORKSPACE FILES' : 'NOTEBOOKS',
        [data ? 'FILE' : 'NOTEBOOK', 'STANDS', 'CHANGE'],
        [
          ...(status.notebooks?.toPull ?? []).map((one) => [one.name, 'to pull', one.change]),
          ...(status.notebooks?.notCommitted ?? []).map((one) => [
            one.name,
            'not committed',
            one.change,
          ]),
          ...(status.notebooks?.inBoth ?? []).map((name) => [name, 'in both', '-']),
        ].filter(([name]) => name?.startsWith('file:') === data),
      ),
    ),
  ].join('');
}

/**
 * Which version runs where: a line for each namespace of the plane
 * that has a repository.
 * @param statuses - The status of every such namespace.
 * @param options - The output's form.
 * @returns The text.
 * @example process.stdout.write(statusTable((await client.gitStatus({ all: true })).statuses ?? [], {}));
 */
export function statusTable(statuses: GitStatus[], options: OutputOptions): string {
  if (options.output === 'json') return `${JSON.stringify({ statuses }, null, 2)}\n`;
  if (statuses.length === 0) return 'no namespace of this plane has a repository\n';
  return render(
    statuses,
    {
      headers: ['NAMESPACE', 'REPOSITORY', 'ON', 'AT', 'SYNC', 'NOT COMMITTED', 'TO PULL', 'READY'],
      rows: statuses.map((status) => [
        status.namespace ?? '',
        repositoryName(status.place),
        standsOn(status),
        short(status.level?.commit) || '-',
        status.sync?.status ?? 'none',
        String(notCommittedCount(status)),
        String((status.toPull?.length ?? 0) + (status.notebooks?.toPull.length ?? 0)),
        status.ready === false ? 'starting' : 'ready',
      ]),
    },
    options,
  );
}

/**
 * The repository a namespace is connected to, as `cernanto git
 * remote` prints it.
 * @param remote - The connection.
 * @param setCommand - The command that sets what the commits carry, as a paste needs it.
 * @param options - The output's form.
 * @returns The text.
 * @example process.stdout.write(remoteText(await client.gitRemote(), 'cernanto git remote set', {}));
 */
export function remoteText(remote: GitRemote, setCommand: string, options: OutputOptions): string {
  if (options.output === 'json') return `${JSON.stringify(remote, null, 2)}\n`;
  if (!remote.connected) return 'no repository is connected: cernanto git clone ADDRESS\n';
  const rows: [string, string][] = [
    ['repository', remote.place ?? ''],
    ['address', remote.address ?? ''],
    ['on', remote.stands !== undefined ? `stands at ${standsOn(remote)}` : standsOn(remote)],
    ['at', short(remote.level) || 'no commit'],
    ['namespace', remote.writes === false ? 'follows the repository' : 'writes the repository'],
    [
      'commits',
      remote.name !== undefined && remote.email !== undefined
        ? `${remote.name} <${remote.email}>`
        : `carry no name and email yet: ${setCommand} --name NAME --email EMAIL`,
    ],
    ['login', remote.login?.line ?? (remote.provider === 'none' ? 'none is needed' : '-')],
    [
      'sync policy',
      remote.sync === undefined || remote.sync.policy === 'none'
        ? 'none'
        : `${remote.sync.policy}, ${intervalWords(remote.sync.interval)}${remote.sync.allowEmpty ? ', may remove the last agent' : ''}`,
    ],
  ];
  if (remote.webhook !== undefined) {
    rows.push(['webhook', remote.webhook]);
    rows.push(['', 'optional, for a sync at once: add this address at the provider, for pushes']);
  }
  rows.push(['connection', remote.connection ?? '']);
  return render(rows, { headers: [], rows }, { noHeaders: true });
}

/** What a plan would do, counted on one line. */
export function planCount(
  lines: readonly GitPlanLine[],
  notebooks: readonly GitNotebookLine[] = [],
): string {
  const writes = notebooks.filter((line) => line.does === 'write').length;
  const skips = notebooks.filter((line) => line.does === 'leave').length;
  const land = lines.filter((line) => line.does === 'land').length;
  const remove = [...lines, ...notebooks].filter((line) => line.does === 'remove').length;
  const left = lines.filter((line) => line.does === 'leave').length;
  const parts = [
    ...(land > 0 ? [`${String(land)} to land`] : []),
    ...(writes ? [`${String(writes)} to write`] : []),
    ...(remove > 0 ? [`${String(remove)} to remove`] : []),
    ...(skips ? [`${String(skips)} left unchanged`] : []),
    ...(left > 0 ? [`${String(left)} left`] : []),
  ];
  return parts.length === 0 ? 'nothing to do' : parts.join(', ');
}

/**
 * A plan, as `--dry-run` prints it: where the act goes, and a line for
 * each agent it would land, remove or leave.
 * @param plan - The plan.
 * @param options - The output's form.
 * @returns The text.
 * @example process.stdout.write(planText(await client.gitPlan({ act: 'pull' }), {}));
 */
export function planText(plan: GitPlanResult, options: OutputOptions): string {
  if (options.output === 'json') return `${JSON.stringify(plan, null, 2)}\n`;
  const head = `plan      ${planCount(plan.lines, plan.notebooks)}${plan.commit === undefined ? '' : `   ${short(plan.from) || 'no commit'}..${short(plan.commit)}`}\n`;
  if (plan.lines.length === 0 && plan.notebooks.length === 0) return head;
  return `${head}${render(
    plan.lines,
    {
      headers: ['', 'AGENT', 'CHANGE', 'WHY'],
      rows: [
        ...plan.lines.map((line) => [line.does, line.agentId, line.change ?? '', line.why ?? '']),
        ...plan.notebooks.map((line) => [
          line.does,
          line.name.startsWith('file:') ? `file ${line.name.slice(5)}` : `notebook ${line.name}`,
          line.change ?? '',
          line.why ?? '',
        ]),
      ],
    },
    { noHeaders: true },
  )}`;
}

/** Whether an act's answer says that a line of its plan was left for a
 * person: the plan left the agent as it runs, or the plane refused what
 * the line asked for. */
export function wasLeft(line: GitPlanLine): boolean {
  return line.does === 'leave' || line.done !== true;
}

/** The line an act's answer says of one line of its plan, in the git
 * agent's own words for it, so that a line the act already told as it
 * ran is not said twice. */
export function doneWords(line: GitPlanLine): string {
  if (wasLeft(line)) {
    return `left ${line.agentId}${line.why === undefined ? '' : `: ${line.why}`}`;
  }
  return `${line.does === 'land' ? 'landed' : 'removed'} ${line.agentId}`;
}

/**
 * What a commit's answer says beyond the lines the act told as it ran:
 * whether its tree is whole, the files it kept, and the pull request's
 * address where the repository's server answered one.
 * @param made - The commit's answer.
 * @returns The lines, each with its end.
 * @example process.stdout.write(commitText(made));
 */
export function commitText(made: GitCommitResult): string {
  const lines: string[] = [];
  if (made.whole) lines.push(`whole          every agent of ${short(made.commit)} is fit to land`);
  for (const one of made.notWhole) {
    lines.push(`not whole      ${one.agentId} is not fit to land: ${one.why}`);
  }
  for (const one of made.kept) {
    lines.push(
      `kept           ${one.path}, no longer named by ${one.agentId} (--prune takes it out)`,
    );
  }
  for (const one of made.notebooks) {
    lines.push(
      one.name.startsWith('file:')
        ? `file           ${one.name.slice(5)}, ${one.change}`
        : `notebook       ${one.name}, ${one.change}`,
    );
  }
  if (made.pullRequest !== undefined) lines.push(`pull request   ${made.pullRequest}`);
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`;
}

/** The names at a commit: its branches, its tags, and in brackets the
 * namespaces of the plane that are level with it. */
function namesAt(commit: GitLogCommit): string {
  return [
    ...commit.branches,
    ...commit.tags,
    ...(commit.namespaces.length === 0 ? [] : [`[${commit.namespaces.join(', ')}]`]),
  ].join(' ');
}

/**
 * A page of the history. Drawn, each line is git's own drawing with the
 * commit's words after it; listed, a table.
 * @param log - The page.
 * @param options - The output's form.
 * @param utc - Clocks in UTC rather than this machine's zone.
 * @returns The text.
 * @example process.stdout.write(logText(await client.gitLog({ graph: true }), {}));
 */
export function logText(log: GitLogResult, options: OutputOptions, utc = false): string {
  if (options.output === 'json') return `${JSON.stringify(log, null, 2)}\n`;
  if (log.commits.length === 0) return 'no commit\n';
  const cells = (commit: GitLogCommit): string[] => [
    short(commit.commit),
    commit.subject,
    namesAt(commit),
    commit.author,
    dateTime(commit.date, utc),
  ];
  if (log.drawing === undefined) {
    return render(
      log.commits,
      {
        headers: ['COMMIT', 'MESSAGE', 'AT', 'BY', 'WHEN'],
        rows: log.commits.map(cells),
      },
      options,
    );
  }
  const byId = new Map(log.commits.map((commit) => [commit.commit, commit]));
  const drawn = log.drawing.map((line) => {
    const commit = line.commit === undefined ? undefined : byId.get(line.commit);
    return { head: line.text, cells: commit === undefined ? [] : cells(commit) };
  });
  const widths: number[] = [];
  for (const line of drawn) {
    line.cells.forEach((cell, column) => {
      const width = column === 0 ? line.head.length + 1 + cell.length : cell.length;
      widths[column] = Math.max(widths[column] ?? 0, width);
    });
  }
  return `${drawn
    .map((line) =>
      line.cells.length === 0
        ? line.head.trimEnd()
        : line.cells
            .map((cell, column) => {
              const text = column === 0 ? `${line.head} ${cell}` : cell;
              return column === line.cells.length - 1 ? text : text.padEnd(widths[column] ?? 0);
            })
            .join('  ')
            .trimEnd(),
    )
    .join('\n')}\n`;
}

/**
 * What was changed here, as git prints a diff: each agent's source,
 * and under it the files it names that changed.
 * @param diff - The diffs.
 * @param options - The output's form.
 * @returns The text.
 * @example process.stdout.write(diffText(await client.gitDiff(), {}));
 */
export function diffText(diff: GitDiffResult, options: OutputOptions): string {
  if (options.output === 'json') return `${JSON.stringify(diff, null, 2)}\n`;
  const parts: string[] = [];
  for (const one of diff.diffs) {
    if (one.diff !== '') parts.push(one.diff.endsWith('\n') ? one.diff : `${one.diff}\n`);
    for (const file of one.files) parts.push(`${file.change}   ${one.agentId}: ${file.path}\n`);
  }
  for (const one of diff.notebooks) {
    if (one.diff !== '') parts.push(one.diff.endsWith('\n') ? one.diff : `${one.diff}\n`);
    for (const file of one.files) {
      parts.push(
        one.name.startsWith('file:')
          ? `${file.change}   ${file.path}\n`
          : `${file.change}   notebook ${one.name}: ${file.path}\n`,
      );
    }
  }
  return parts.join('');
}

/**
 * The branches and the tags of a repository, the namespace's own
 * branch marked.
 * @param refs - The branches and the tags.
 * @param options - The output's form.
 * @param utc - Clocks in UTC rather than this machine's zone.
 * @returns The text.
 * @example process.stdout.write(branchesText(await client.gitBranches(), {}));
 */
export function branchesText(refs: GitBranchesResult, options: OutputOptions, utc = false): string {
  if (options.output === 'json') return `${JSON.stringify(refs, null, 2)}\n`;
  const rows = [
    ...refs.branches.map((branch) => [
      branch.name === refs.branch ? '*' : '',
      branch.name,
      short(branch.commit),
      branch.subject,
      dateTime(branch.date, utc),
    ]),
    ...refs.tags.map((tag) => [
      refs.stands?.tag === tag.name ? '*' : '',
      tag.name,
      short(tag.commit),
      'tag',
      '',
    ]),
  ];
  if (rows.length === 0) return 'the repository holds no branch yet\n';
  return render(rows, { headers: [], rows }, { noHeaders: true });
}

/**
 * The branches of a repository that no namespace is asked about: each
 * with its commit, the repository's own marked.
 * @param found - What the repository answered.
 * @param options - The output's form.
 * @returns The text.
 * @example process.stdout.write(lsRemoteText(await client.lsRemote({ address }), {}));
 */
export function lsRemoteText(found: GitLsRemoteResult, options: OutputOptions): string {
  if (options.output === 'json') return `${JSON.stringify(found, null, 2)}\n`;
  if (found.asksLogin === true) {
    return `${found.place} asks for a login: say the command at a terminal, or hand the login with --from\n`;
  }
  if (found.branches.length === 0) return 'the repository holds no branch yet\n';
  const rows = found.branches.map((branch) => [
    branch.name === found.branch ? '*' : '',
    branch.name,
    short(branch.commit),
  ]);
  return render(rows, { headers: [], rows }, { noHeaders: true });
}

export { counted };
