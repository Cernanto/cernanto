// Copyright (c) 2026 Cernanto.
// SPDX-License-Identifier: Apache-2.0

// THE CLI'S COMMANDS, AS THE CLI ITSELF DECLARES THEM: every command by
// the words that name it, with its arguments and its options, each
// option under every way it is written with whether it takes a value.
// It is written by `scripts/regen-cli-commands.mjs` from the cli's own
// program and never by hand, so a reader of a command that is no cli
// reads it as the cli would.

/** One argument a command takes, in the order it is written. */
export interface CliArgument {
  name: string;
  required: boolean;
  /** It takes every word that is left. */
  variadic: boolean;
}

/** One command of the cli. */
export interface CliCommand {
  /** What the command does, in the words its help prints. */
  description: string;
  arguments: readonly CliArgument[];
  /** Each way an option is written, and whether a value follows it. */
  options: Readonly<Record<string, boolean>>;
}

/** The options of the program itself, written before a command's words. */
export const CLI_OPTIONS: Readonly<Record<string, boolean>> = {
  '--version': false,
  '--context': true,
};

/** Every command, by the words that name it after `cernanto`. */
export const CLI_COMMANDS: Readonly<Record<string, CliCommand>> = {
  deploy: {
    description: 'deploy an agent on the plane, compiling and testing it as needed',
    arguments: [{ name: 'targets', required: false, variadic: true }],
    options: {
      '--no-verify': false,
      '--follow': false,
      '-q': false,
      '--quiet': false,
      '--utc': false,
      '--recompile': false,
      '--fail-fast': false,
      '--no-ask': false,
      '--contract': true,
      '--contracts': true,
      '--new-contract': false,
      '--no-deps': false,
      '-o': true,
      '--output': true,
      '--instructions': true,
      '--title': true,
      '--type': true,
      '--uses': true,
      '--implements': true,
      '--tests': true,
      '--test-uses': true,
      '--mocks': true,
      '--copyright': true,
      '--license': true,
      '--source': true,
      '-n': true,
      '--namespace': true,
    },
  },
  call: {
    description: 'call an agent function and show its progress and result',
    arguments: [
      { name: 'agent-id', required: true, variadic: false },
      { name: 'function', required: true, variadic: false },
      { name: 'args', required: false, variadic: true },
    ],
    options: {
      '--args': true,
      '--from': true,
      '--file': true,
      '--in': true,
      '-o': true,
      '--output': true,
      '-q': false,
      '--quiet': false,
      '-d': false,
      '--details': false,
      '--debug': false,
      '-n': true,
      '--namespace': true,
    },
  },
  trace: {
    description: "inspect a call or follow an agent's calls live with -f",
    arguments: [{ name: 'call-id-or-agent', required: true, variadic: false }],
    options: {
      '-f': false,
      '--follow': false,
      '--backlog': true,
      '--raw': false,
      '-d': false,
      '--details': false,
      '--debug': false,
      '-o': true,
      '--output': true,
      '-n': true,
      '--namespace': true,
    },
  },
  ls: {
    description: 'list agents with their status, CPU, memory, storage, calls, AI tokens and cost',
    arguments: [{ name: 'targets', required: false, variadic: true }],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-w': false,
      '--watch': false,
      '-n': true,
      '--namespace': true,
      '-A': false,
      '--all-namespaces': false,
    },
  },
  contract: {
    description: 'show the functions, inputs, results and example calls for an agent',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  map: {
    description: 'show agent dependencies, callers and interfaces',
    arguments: [{ name: 'targets', required: false, variadic: true }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  mcp: {
    description: 'print MCP setup instructions for your client without changing its settings',
    arguments: [{ name: 'agent-id', required: false, variadic: false }],
    options: { '--client': true, '-n': true, '--namespace': true },
  },
  compiled: {
    description: 'show the generated code for an agent, grouped by file',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  tests: {
    description: "show an agent's generated tests, grouped by file",
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  source: {
    description:
      "show the original source from an agent's package. Use --to to save it with the files it uses",
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '--to': true, '-n': true, '--namespace': true },
  },
  calls: {
    description: 'list recent calls for a namespace or agent, newest first',
    arguments: [{ name: 'agent-id', required: false, variadic: false }],
    options: {
      '--limit': true,
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
      '-A': false,
      '--all-namespaces': false,
    },
  },
  delete: {
    description:
      'delete an agent from the plane. Use --force if other deployed agents depend on it',
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '--force': false, '-n': true, '--namespace': true },
  },
  restart: {
    description: 'restart a service, worker or job with empty memory',
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  crash: {
    description: 'end a process without warning and wait for recovery on the same version',
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  skill: {
    description:
      'install the Cernanto agent writing skill for your coding assistant in this workspace',
    arguments: [],
    options: { '--global': false },
  },
  search: {
    description:
      'find agents on the plane or in the registry, MCP servers, OpenAPI documents and npm packages. Results show what to put under Uses:',
    arguments: [{ name: 'text', required: true, variadic: true }],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'auth list': {
    description: 'list signed-in accounts and pending login requests without showing credentials',
    arguments: [{ name: 'agent', required: false, variadic: false }],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
      '-A': false,
      '--all-namespaces': false,
    },
  },
  'auth login': {
    description: 'sign in to an account an agent requested, in this terminal or from a file',
    arguments: [
      { name: 'agent', required: false, variadic: false },
      { name: 'name', required: false, variadic: false },
    ],
    options: { '--all': false, '--from': true, '-n': true, '--namespace': true },
  },
  'auth logout': {
    description:
      'remove the saved login from the plane. The next call that needs it will ask you to sign in again',
    arguments: [
      { name: 'agent', required: true, variadic: false },
      { name: 'name', required: true, variadic: false },
    ],
    options: { '-n': true, '--namespace': true },
  },
  config: {
    description: "view the plane's configuration or change settings for an agent",
    arguments: [
      { name: 'agent', required: false, variadic: false },
      { name: 'settings', required: false, variadic: true },
    ],
    options: { '-n': true, '--namespace': true, '-A': false, '--all-namespaces': false },
  },
  traces: {
    description:
      'view or change trace settings. Use on to record calls, debug to include debug output or off to store nothing',
    arguments: [
      { name: 'agent-id', required: false, variadic: false },
      { name: 'setting', required: false, variadic: false },
    ],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
      '-A': false,
      '--all-namespaces': false,
    },
  },
  'git clone': {
    description: 'connect the repository and deploy agents missing from the namespace',
    arguments: [{ name: 'address', required: true, variadic: false }],
    options: {
      '--branch': true,
      '--follow': false,
      '--provider': true,
      '--from': true,
      '--sync-policy': true,
      '--sync-interval': true,
      '--allow-empty': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'git ls-remote': {
    description:
      'list remote branches and mark the default branch without connecting the namespace',
    arguments: [{ name: 'address', required: true, variadic: false }],
    options: {
      '--provider': true,
      '--from': true,
      '-o': true,
      '--output': true,
      '-n': true,
      '--namespace': true,
    },
  },
  'git remote set': {
    description: 'configure the commit author and automatic sync for this namespace',
    arguments: [],
    options: {
      '--name': true,
      '--email': true,
      '--sync-policy': true,
      '--sync-interval': true,
      '--allow-empty': false,
      '--no-allow-empty': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'git remote login': {
    description: 'replace the saved login for this repository',
    arguments: [],
    options: { '--provider': true, '--from': true, '-n': true, '--namespace': true },
  },
  'git remote remove': {
    description: 'disconnect from the repository and leave all agents running',
    arguments: [],
    options: { '-n': true, '--namespace': true },
  },
  'git status': {
    description: 'show the current commit, uncommitted changes and incoming changes',
    arguments: [],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
      '-A': false,
      '--all-namespaces': false,
    },
  },
  'git fetch': {
    description: 'check the repository for changes without deploying anything',
    arguments: [],
    options: { '-n': true, '--namespace': true },
  },
  'git pull': {
    description: 'update the namespace to the latest commit on its branch',
    arguments: [],
    options: { '--prune': false, '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git sync': {
    description: 'sync a read-only namespace now to mirror the latest commit on its branch',
    arguments: [],
    options: { '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git switch': {
    description: 'switch the namespace to a branch, tag or commit',
    arguments: [{ name: 'branch-tag-or-commit', required: true, variadic: false }],
    options: { '--prune': false, '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git commit': {
    description: 'commit the deployed agents and saved notebooks you select, then push immediately',
    arguments: [{ name: 'agents', required: false, variadic: true }],
    options: {
      '-m': true,
      '--message': true,
      '--prune': false,
      '--replace': true,
      '--notebook': true,
      '-n': true,
      '--namespace': true,
    },
  },
  'git branch': {
    description: 'list branches and tags, or give a name to create a branch',
    arguments: [{ name: 'name', required: false, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  'git merge': {
    description: 'merge another branch into the current branch',
    arguments: [{ name: 'branch', required: false, variadic: false }],
    options: {
      '--prune': false,
      '--abort': false,
      '-m': true,
      '--message': true,
      '--dry-run': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'git restore': {
    description: 'restore an agent or notebook from Git, or resolve a conflict in an agent',
    arguments: [{ name: 'agent', required: false, variadic: false }],
    options: {
      '--notebook': true,
      '--source': true,
      '--discard': false,
      '--ours': false,
      '--theirs': false,
      '--merge': false,
      '--to': true,
      '-n': true,
      '--namespace': true,
    },
  },
  'git deploy': {
    description: "compile and deploy agents from the namespace's current Git commit",
    arguments: [{ name: 'agents', required: false, variadic: true }],
    options: { '--again': false, '--forget': true, '-n': true, '--namespace': true },
  },
  'git log': {
    description:
      'show the commit history of the current branch and which namespaces use each commit',
    arguments: [{ name: 'agent', required: false, variadic: false }],
    options: {
      '--graph': false,
      '--all': false,
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'git diff': {
    description: 'show a Git diff for each changed source and notebook in this namespace',
    arguments: [{ name: 'agent', required: false, variadic: false }],
    options: {
      '--to-pull': false,
      '--commit': true,
      '--notebook': true,
      '-o': true,
      '--output': true,
      '-n': true,
      '--namespace': true,
    },
  },
  dev: {
    description:
      'start and check the local runtime, UI and model access (uses provider quota), or stop or reset it',
    arguments: [{ name: 'verb', required: false, variadic: false }],
    options: { '--assistant': true, '--purge': false },
  },
  doctor: {
    description:
      'check the local runtime, UI and configured assistant without changing settings (uses provider quota)',
    arguments: [],
    options: {},
  },
  ui: { description: "open the plane's UI in your browser", arguments: [], options: {} },
  login: {
    description: 'save a connection to an existing plane and make it the current context',
    arguments: [{ name: 'url', required: true, variadic: false }],
    options: { '--token': true, '--name': true },
  },
  context: {
    description: "list saved planes, switch contexts or set a context's default namespace",
    arguments: [{ name: 'name', required: false, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  'token create': {
    description: 'create a token and print the login command once. Save it now',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'token list': {
    description:
      'list operator tokens by name, status, creation date and last use. Token values stay hidden',
    arguments: [],
    options: { '-o': true, '--output': true, '--no-headers': false },
  },
  'token revoke': {
    description:
      'revoke a token. The next request using it will fail and identify the token by name',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  compile: {
    description:
      'compile agents without deploying them. The CLI saves each package beside its source file. If you supply the source on the command line, use --save-package to keep a local copy',
    arguments: [{ name: 'agent-ids', required: false, variadic: true }],
    options: {
      '--recompile': false,
      '--contract': true,
      '--contracts': true,
      '--new-contract': false,
      '--no-ask': false,
      '-q': false,
      '--quiet': false,
      '--utc': false,
      '-o': true,
      '--output': true,
      '--instructions': true,
      '--title': true,
      '--type': true,
      '--uses': true,
      '--implements': true,
      '--tests': true,
      '--test-uses': true,
      '--mocks': true,
      '--copyright': true,
      '--license': true,
      '--source': true,
      '--save-package': true,
      '-n': true,
      '--namespace': true,
    },
  },
  'registry login': {
    description: 'sign in to the registry with GitHub and save the token in ~/.cernanto',
    arguments: [],
    options: { '--token-stdin': false },
  },
  'registry logout': { description: 'remove the saved registry login', arguments: [], options: {} },
  'registry whoami': {
    description: "show which account you're signed in to on the registry",
    arguments: [],
    options: {},
  },
  'registry publish': {
    description: 'upload a package and submit it to the registry gate for publication',
    arguments: [{ name: 'agent-id@version-or-file', required: true, variadic: false }],
    options: { '--publisher': true, '--unverified': false },
  },
  'registry yank': {
    description: 'mark a version as yanked so installers skip it. The registry keeps the package',
    arguments: [{ name: 'ref', required: true, variadic: false }],
    options: { '--reason': true },
  },
  'registry deprecate': {
    description: 'deprecate a package and show this message during deployment',
    arguments: [
      { name: 'name', required: true, variadic: false },
      { name: 'message', required: true, variadic: true },
    ],
    options: {},
  },
  'registry token create': {
    description: 'create a scoped token and display it once',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '--namespace': true, '--days': true },
  },
  'registry token list': { description: 'list your registry tokens', arguments: [], options: {} },
  'registry token revoke': {
    description: 'revoke a token immediately',
    arguments: [{ name: 'token-id', required: true, variadic: false }],
    options: {},
  },
  'registry namespace claim': {
    description: 'claim an available namespace on a first-come, first-served basis',
    arguments: [{ name: 'namespace', required: true, variadic: false }],
    options: {},
  },
  'registry namespace list': {
    description: 'list the namespaces you belong to',
    arguments: [],
    options: {},
  },
  'registry namespace add': {
    description: 'add a member, even before they sign in for the first time',
    arguments: [
      { name: 'namespace', required: true, variadic: false },
      { name: 'login', required: true, variadic: false },
    ],
    options: { '--role': true },
  },
  'registry namespace remove': {
    description: 'remove a member',
    arguments: [
      { name: 'namespace', required: true, variadic: false },
      { name: 'login', required: true, variadic: false },
    ],
    options: {},
  },
  'registry get': {
    description:
      'download a registry package or folder into this workspace, including the source, package and files the source uses',
    arguments: [{ name: 'name-or-folder', required: true, variadic: false }],
    options: {},
  },
  cancel: {
    description: 'ask the running call to stop at its next runtime operation',
    arguments: [{ name: 'call-id', required: true, variadic: false }],
    options: {},
  },
  'cluster hosts': {
    description: "list each host's status, CPU, memory and release",
    arguments: [],
    options: { '-o': true, '--output': true, '--no-headers': false },
  },
  'cluster upgrade': {
    description: 'upgrade to the specified release, one host at a time',
    arguments: [{ name: 'release', required: true, variadic: false }],
    options: {},
  },
  'cluster drain': {
    description: 'drain a host by moving its agent copies to other hosts',
    arguments: [{ name: 'host', required: true, variadic: false }],
    options: {},
  },
  'namespace create': {
    description: 'create a namespace',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'namespace delete': {
    description:
      'delete the namespace and all its agents, notebooks, workspace files, settings and logins',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'notebook ls': {
    description:
      'list notebooks in this namespace. In the default namespace, show release notebooks first',
    arguments: [],
    options: {
      '-o': true,
      '--output': true,
      '--no-headers': false,
      '-n': true,
      '--namespace': true,
    },
  },
  'notebook get': {
    description:
      'save the notebook as notebooks/<name>.md in this workspace and print its revision',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '--release': false, '-n': true, '--namespace': true },
  },
  'notebook put': {
    description:
      'save Markdown as a new notebook or use --over to update one. A URL imports one notebook under its filename',
    arguments: [{ name: 'target', required: true, variadic: false }],
    options: { '--over': true, '-n': true, '--namespace': true },
  },
  'notebook rm': {
    description: 'delete a notebook from the namespace. This does not undo commands you ran',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  completion: {
    description: 'print a shell completion script. For zsh, run eval "$(cernanto completion zsh)"',
    arguments: [{ name: 'target', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
};
