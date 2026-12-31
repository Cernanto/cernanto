// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { GitLogResult, GitPlanResult, GitRemote, GitStatus } from '../gateway/types.gen.js';
import {
  branchesText,
  lsRemoteText,
  commitText,
  diffText,
  doneWords,
  intervalSeconds,
  intervalWords,
  logText,
  notCommittedCount,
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

// What the `git` group prints, held to the answers of the plane as the
// gateway's document shapes them: every function here is text out of
// an answer, and none asks anything.

const LEVEL = '57f7c69a1b2c3d4e5f60718293a4b5c6d7e8f901';
const NEWER = '9c41ab7a1b2c3d4e5f60718293a4b5c6d7e8f902';

const status: GitStatus = {
  connected: true,
  place: 'gitlab.acme.com/ops/acme-payments',
  branch: 'main',
  writes: false,
  level: { commit: LEVEL, subject: 'first agents', author: 'Dana', date: '2026-11-24T10:02:00Z' },
  fetched: { commit: NEWER, at: '2026-12-02T14:02:00Z' },
  clean: false,
  ready: true,
  starting: [],
  notCommitted: [{ agentId: 'desk/triage', change: 'changed' }],
  toPull: [
    { agentId: 'payments/recovery', change: 'changed' },
    { agentId: 'desk/legacy', change: 'removed' },
  ],
  inBoth: ['payments/reconcile'],
  apart: [
    { agentId: 'payments/reconcile', why: 'changed here and in the repository', offered: NEWER },
  ],
  notFit: [{ agentId: 'desk/escalation', why: 'its source moved since the package was compiled' }],
};

test('a commit is shown by its first seven signs, and a repository by the last part of its place', () => {
  assert.equal(short(LEVEL), '57f7c69');
  assert.equal(short(undefined), '');
  assert.equal(repositoryName('gitlab.acme.com/ops/acme-payments'), 'acme-payments');
  assert.equal(repositoryName('/srv/git/desk.git'), 'desk');
  assert.equal(repositoryName('C:\\Users\\dana\\git\\desk.git'), 'desk');
  assert.equal(standsOn({ branch: 'main' }), 'main');
  assert.equal(standsOn({ stands: { commit: LEVEL, tag: 'v1.4' } }), 'v1.4');
  assert.equal(standsOn({ stands: { commit: LEVEL } }), '57f7c69');
});

test('an interval is typed in seconds, minutes or hours, and said back the same way', () => {
  assert.equal(intervalSeconds('90'), 90);
  assert.equal(intervalSeconds('3m'), 180);
  assert.equal(intervalSeconds('1h'), 3600);
  assert.equal(intervalSeconds('0'), 0);
  assert.throws(() => intervalSeconds('soon'), /"soon" is not a valid interval/);
  assert.equal(intervalWords(180), 'check every 3m');
  assert.equal(intervalWords(90), 'check every 90s');
  assert.equal(intervalWords(3600), 'check every 1h');
  assert.equal(intervalWords(0), 'no timer');
});

test('the three answers stand on one line, and level is said only of a namespace that is clean', () => {
  assert.equal(threeAnswers(status), 'at 57f7c69   1 not committed   ready');
  assert.equal(
    threeAnswers({ ...status, ready: false, starting: ['desk/router', 'desk/triage'] }),
    'at 57f7c69   1 not committed   starting: desk/router, desk/triage',
  );
  assert.equal(
    threeAnswers({ ...status, clean: true, notCommitted: [] }),
    'level with 57f7c69   ready',
  );
  assert.equal(threeAnswers({ connected: true }), 'at no commit   0 not committed   ready');
});

test('a status names the repository, the commit and each group under the group names of the design', () => {
  const text = statusText(status, {}, true);
  const lines = text.split('\n');
  assert.equal(lines[0], 'acme-payments   follows main of gitlab.acme.com/ops/acme-payments');
  assert.equal(lines[1], 'at 57f7c69   first agents   Dana   2026-11-24 10:02:00 UTC');
  assert.equal(lines[2], '1 not committed   ready');
  assert.match(
    text,
    /\nTO PULL {3}as of 14:02:00 {3}9c41ab7\nAGENT {14}CHANGE\npayments\/recovery {2}changed\ndesk\/legacy {8}removed\n/,
  );
  assert.match(text, /\nNOT COMMITTED\nAGENT {8}CHANGE\ndesk\/triage {2}changed\n/);
  assert.match(text, /\nIN BOTH\nAGENT {15}THE REPOSITORY HOLDS\npayments\/reconcile {2}9c41ab7\n/);
  assert.match(
    text,
    /\nNOT FIT TO LAND\nAGENT {12}WHY\ndesk\/escalation {2}its source moved since the package was compiled\n/,
  );
});

test('a status says a sync, a merge that waits, an undecided commit and a deploy that has not ended', () => {
  const text = statusText(
    {
      ...status,
      sync: {
        policy: 'automated',
        interval: 180,
        status: 'OutOfSync',
        why: '1 left, and a namespace that follows takes a commit whole or not at all',
      },
      merging: { branch: 'lee/wait', commit: NEWER, unsettled: ['payments/reconcile'] },
      undecided: { commit: NEWER, branch: 'main', since: '2026-12-02T14:02:00Z' },
      deploying: [{ id: 'd-7c2e', agents: ['desk/escalation'], began: '2026-12-02T14:02:00Z' }],
    },
    {},
    true,
  );
  assert.match(text, /\nsync policy {3}automated, check every 3m\n/);
  assert.match(
    text,
    /\nsync status {3}OutOfSync from main \(9c41ab7\) {3}as of 14:02:00\n {14}refused: 1 left, /,
  );
  assert.match(text, /\nmerging {5}lee\/wait \(9c41ab7\) {3}waits for: payments\/reconcile\n/);
  assert.match(text, /\nundecided {3}9c41ab7 {3}may still reach main {3}since 14:02:00\n/);
  assert.match(
    text,
    /\nbegan {7}d-7c2e {3}deploy from source {3}desk\/escalation {3}has not ended here {3}since 14:02:00\n/,
  );
});

test('a namespace with no repository says the command that connects one, and json is the answer itself', () => {
  assert.equal(
    statusText({ connected: false }, {}),
    'no repository is connected: cernanto git clone ADDRESS\n',
  );
  assert.deepEqual(JSON.parse(statusText(status, { output: 'json' })), status);
});

test('the status of every namespace is one table, a line each', () => {
  // A namespace that stands at a tag is on no branch.
  const standing: GitStatus = { ...status };
  delete standing.branch;
  const text = statusTable(
    [
      { ...standing, namespace: 'production', stands: { commit: LEVEL, tag: 'v1.4' } },
      {
        ...status,
        namespace: 'staging',
        sync: { policy: 'automated', interval: 180, status: 'Synced' },
        ready: false,
      },
    ],
    {},
  );
  assert.deepEqual(text.split('\n').slice(0, 3), [
    'NAMESPACE   REPOSITORY     ON    AT       SYNC    NOT COMMITTED  TO PULL  READY',
    'production  acme-payments  v1.4  57f7c69  none    1              2        ready',
    'staging     acme-payments  main  57f7c69  Synced  1              2        starting',
  ]);
  assert.equal(statusTable([], {}), 'no namespace of this plane has a repository\n');
});

test('a connection prints its repository, what its commits carry, its login and its sync', () => {
  const remote: GitRemote = {
    connected: true,
    connection: '3fa9c01d5b7e2a64',
    address: 'https://github.com/acme/desk.git',
    place: 'github.com/acme/desk',
    writes: true,
    provider: 'token',
    branch: 'main',
    level: LEVEL,
    login: { way: 'token', line: 'a token, taken by github.com' },
    sync: { policy: 'none', interval: 180, allowEmpty: false },
  };
  const text = remoteText(remote, 'cernanto git remote set -n dana', {});
  assert.match(text, /^repository {3}github\.com\/acme\/desk\n/);
  assert.match(
    text,
    /\ncommits {6}author not set\. Run cernanto git remote set -n dana --name NAME --email EMAIL\n/,
  );
  assert.match(text, /\nlogin {8}a token, taken by github\.com\n/);
  assert.match(text, /\nsync policy {2}none\n/);
  const synced = remoteText(
    {
      ...remote,
      name: 'Dana',
      email: 'dana@acme.com',
      writes: false,
      sync: { policy: 'automated', interval: 60, allowEmpty: true },
      webhook: 'https://hooks.cernanto.com/c/4f1c/cernanto--git--sync?hook=0123456789abcdef',
    },
    'cernanto git remote set',
    {},
  );
  assert.match(synced, /\ncommits {6}Dana <dana@acme\.com>\n/);
  assert.match(synced, /\nsync policy {2}automated, check every 1m, may remove the last agent\n/);
  assert.match(
    synced,
    /\nwebhook {6}https:\/\/hooks\.cernanto\.com\/c\/4f1c\/cernanto--git--sync\?hook=0123456789abcdef\n/,
  );
  assert.equal(
    remoteText({ connected: false }, 'x', {}),
    'no repository is connected: cernanto git clone ADDRESS\n',
  );
});

test('a plan is counted on a line and listed a line for each agent', () => {
  const plan: GitPlanResult = {
    plan: 'p1',
    connection: 'c1',
    notebooks: [],
    commit: NEWER,
    from: LEVEL,
    lines: [
      { agentId: 'desk/legacy', does: 'remove', change: 'removed' },
      { agentId: 'payments/reconcile', does: 'leave', why: 'changed here and in the repository' },
      { agentId: 'payments/recovery', does: 'land', change: 'changed' },
    ],
  };
  assert.equal(planCount(plan.lines), '1 to land, 1 to remove, 1 left');
  assert.equal(planCount([]), 'nothing to do');
  const text = planText(plan, {});
  assert.equal(text.split('\n')[0], 'plan      1 to land, 1 to remove, 1 left   57f7c69..9c41ab7');
  assert.match(text, /\nleave {3}payments\/reconcile {11}changed here and in the repository\n/);
  assert.match(text, /\nland {4}payments\/recovery {3}changed\n/);
});

test('a line of an answer is said in the words the act tells it by, so it is not said twice', () => {
  assert.equal(doneWords({ agentId: 'a/b', does: 'land', done: true }), 'landed a/b');
  assert.equal(doneWords({ agentId: 'a/b', does: 'remove', done: true }), 'removed a/b');
  assert.equal(
    doneWords({ agentId: 'a/b', does: 'leave', why: 'its tests have not passed' }),
    'left a/b: its tests have not passed',
  );
});

test('a line the plane refused is left for a person, in the words of its refusal', () => {
  const refused = { agentId: 'a/b', does: 'remove', why: 'a/c uses it', done: false } as const;
  assert.equal(wasLeft(refused), true);
  assert.equal(doneWords(refused), 'left a/b: a/c uses it');
  assert.equal(wasLeft({ agentId: 'a/b', does: 'land', done: false }), true);
  assert.equal(doneWords({ agentId: 'a/b', does: 'land', done: false }), 'left a/b');
  assert.equal(wasLeft({ agentId: 'a/b', does: 'leave', why: 'changed here' }), true);
  assert.equal(wasLeft({ agentId: 'a/b', does: 'land', done: true }), false);
  assert.equal(wasLeft({ agentId: 'a/b', does: 'remove', done: true }), false);
});

test('a commit says whether its tree is whole, what it kept and the pull request address', () => {
  const text = commitText({
    commit: NEWER,
    branch: 'dana/wait-10',
    agents: [{ agentId: 'payments/recovery', change: 'changed' }],
    notebooks: [{ name: 'refunds', change: 'new' }],
    whole: false,
    notWhole: [{ agentId: 'desk/unbuilt', why: 'no package beside its source' }],
    kept: [{ path: 'desk/router/README.md', agentId: 'desk/router' }],
    pullRequest: 'https://gitlab.acme.com/ops/acme-payments/-/merge_requests/new',
    status,
  });
  assert.deepEqual(text.split('\n'), [
    'not whole      desk/unbuilt is not fit to land: no package beside its source',
    'kept           desk/router/README.md, no longer named by desk/router (--prune takes it out)',
    'notebook       refunds, new',
    'pull request   https://gitlab.acme.com/ops/acme-payments/-/merge_requests/new',
    '',
  ]);
  assert.equal(
    commitText({
      commit: NEWER,
      branch: 'main',
      agents: [],
      notebooks: [],
      whole: true,
      notWhole: [],
      kept: [],
      status,
    }),
    'whole          every agent of 9c41ab7 is fit to land\n',
  );
});

const log: GitLogResult = {
  commits: [
    {
      commit: NEWER,
      parents: [LEVEL],
      subject: 'add sms notices',
      author: 'Lee',
      date: '2026-12-02T15:10:00Z',
      branches: ['main'],
      tags: [],
      namespaces: ['staging'],
    },
    {
      commit: LEVEL,
      parents: [],
      subject: 'first agents',
      author: 'Dana',
      date: '2026-11-24T10:02:00Z',
      branches: [],
      tags: ['v1.4'],
      namespaces: ['production'],
    },
  ],
  from: [NEWER],
};

test('the history is a table, and drawn it keeps git own drawing before each commit', () => {
  const listed = logText(log, {}, true).split('\n');
  assert.equal(listed[0], 'COMMIT   MESSAGE          AT                 BY    WHEN');
  assert.equal(
    listed[1],
    '9c41ab7  add sms notices  main [staging]     Lee   2026-12-02 15:10:00 UTC',
  );
  assert.equal(
    listed[2],
    '57f7c69  first agents     v1.4 [production]  Dana  2026-11-24 10:02:00 UTC',
  );
  const drawn = logText(
    {
      ...log,
      drawing: [{ text: '*', commit: NEWER }, { text: '|' }, { text: '*', commit: LEVEL }],
    },
    {},
    true,
  ).split('\n');
  assert.equal(
    drawn[0],
    '* 9c41ab7  add sms notices  main [staging]     Lee   2026-12-02 15:10:00 UTC',
  );
  assert.equal(drawn[1], '|');
  assert.equal(
    drawn[2],
    '* 57f7c69  first agents     v1.4 [production]  Dana  2026-11-24 10:02:00 UTC',
  );
  assert.equal(logText({ commits: [], from: [] }, {}), 'no commit\n');
});

test('a diff prints each source as git prints it, and the files that changed under it', () => {
  const text = diffText(
    {
      diffs: [
        {
          agentId: 'payments/recovery',
          change: 'changed',
          diff: 'diff --git a/payments/recovery.cern.md b/payments/recovery.cern.md\n-Wait 5 minutes.\n+Wait 10 minutes.',
          files: [{ path: 'files/rates.csv', change: 'changed' }],
        },
      ],
      notebooks: [
        {
          name: 'refunds',
          change: 'changed',
          diff: 'diff --git a/notebooks/refunds.md b/notebooks/refunds.md\n-Ask for one refund.\n+Ask for two refunds.',
          files: [{ path: 'notebooks/refunds.files/claim.json', change: 'new' }],
        },
      ],
    },
    {},
  );
  assert.equal(
    text,
    'diff --git a/payments/recovery.cern.md b/payments/recovery.cern.md\n-Wait 5 minutes.\n+Wait 10 minutes.\nchanged   payments/recovery: files/rates.csv\n' +
      'diff --git a/notebooks/refunds.md b/notebooks/refunds.md\n-Ask for one refund.\n+Ask for two refunds.\nnew   notebook refunds: notebooks/refunds.files/claim.json\n',
  );
});

test('the branches are listed with the one the namespace is on marked, and the tags after them', () => {
  const text = branchesText(
    {
      branch: 'main',
      branches: [
        { name: 'main', commit: NEWER, subject: 'add sms notices', date: '2026-12-02T15:10:00Z' },
        { name: 'next', commit: LEVEL, subject: 'first agents', date: '2026-11-24T10:02:00Z' },
      ],
      tags: [{ name: 'v1.4', commit: LEVEL }],
    },
    {},
    true,
  ).split('\n');
  assert.equal(text[0], '*  main  9c41ab7  add sms notices  2026-12-02 15:10:00 UTC');
  assert.equal(text[1], '   next  57f7c69  first agents     2026-11-24 10:02:00 UTC');
  assert.equal(text[2], '   v1.4  57f7c69  tag');
  assert.equal(
    branchesText({ branches: [], tags: [] }, {}),
    'The repository has no branches yet.\n',
  );
});

test("a repository's branches before a clone are listed with the repository's own marked", () => {
  const text = lsRemoteText(
    {
      place: 'github.com/acme/desk',
      branches: [
        { name: 'main', commit: NEWER },
        { name: 'next', commit: LEVEL },
      ],
      branch: 'main',
    },
    {},
  ).split('\n');
  assert.equal(text[0], '*  main  9c41ab7');
  assert.equal(text[1], '   next  57f7c69');
  assert.equal(
    lsRemoteText({ place: 'github.com/acme/desk', branches: [] }, {}),
    'The repository has no branches yet.\n',
  );
  assert.equal(
    lsRemoteText({ place: 'github.com/acme/desk', asksLogin: true, branches: [] }, {}),
    'github.com/acme/desk asks for a login: run this command in a terminal or provide credentials with --from\n',
  );
});

test('a status counts the notebooks among what is not committed, and lists them in a table of their own', () => {
  const status: GitStatus = {
    connected: true,
    namespace: 'default',
    place: 'github.com/acme/desk',
    branch: 'main',
    level: {
      commit: NEWER,
      subject: 'add sms notices',
      author: 'Lee',
      date: '2026-12-02T15:10:00Z',
    },
    clean: false,
    ready: true,
    notCommitted: [{ agentId: 'payments/recovery', change: 'changed' }],
    notebooks: {
      notCommitted: [{ name: 'refunds', change: 'changed' }],
      toPull: [{ name: 'team/returns', change: 'new' }],
      inBoth: ['welcome-desk'],
    },
  };
  assert.equal(notCommittedCount(status), 2);
  assert.match(threeAnswers(status), /2 not committed/);
  const text = statusText(status, {}, true);
  assert.match(text, /\n2 not committed {3}ready\n/);
  assert.match(text, /NOTEBOOKS\n/);
  assert.match(text, /team\/returns\s+to pull\s+new/);
  assert.match(text, /refunds\s+not committed\s+changed/);
  assert.match(text, /welcome-desk\s+in both\s+-/);
  // A namespace whose notebooks are all level prints no table of them.
  assert.doesNotMatch(
    statusText({ ...status, notebooks: { notCommitted: [], toPull: [], inBoth: [] } }, {}, true),
    /NOTEBOOKS/,
  );
});

test('a notebook-only plan reports removals, writes and skipped paths', () => {
  const preview = planText(
    {
      connection: 'conn',
      plan: 'plan',
      lines: [],
      notebooks: [
        { name: 'guide', does: 'remove' },
        { name: 'file:notebooks/input.txt', does: 'write', change: 'back' },
        { name: 'conflict', does: 'leave', why: 'changed here and in the repository' },
      ],
    },
    {},
  );
  assert.match(preview, /1 to write, 1 to remove, 1 left unchanged/);
  assert.match(preview, /remove\s+notebook guide/);
  assert.match(preview, /write\s+file notebooks\/input.txt\s+back/);
  assert.match(preview, /leave\s+notebook conflict\s+changed here/);
  const table = statusTable(
    [
      {
        namespace: 'test',
        connected: true,
        notebooks: {
          notCommitted: [{ name: 'a', change: 'new' }],
          toPull: [{ name: 'b', change: 'removed' }],
          inBoth: [],
        },
      },
    ],
    { noHeaders: true },
  );
  assert.match(table, /\s1\s+1\s+ready/);
});
