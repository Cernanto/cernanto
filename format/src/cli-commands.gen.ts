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
    description: 'compile an agent from its source, prove it live, and run it on the plane',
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
      '-n': true,
      '--namespace': true,
    },
  },
  call: {
    description: "call one of an agent's functions and watch the call; then its answer",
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
    description: "an agent's conversation, or one call's; -f follows it live",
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
    description:
      'every agent of a namespace: status, cpu, ram, snapshot, journal, calls, active calls, ai usage',
    arguments: [{ name: 'agent-id', required: false, variadic: false }],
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
    description:
      'what an agent does and how to call it: its functions, what it uses and who uses it',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  mcp: {
    description: 'print MCP setup instructions for your client without changing its settings',
    arguments: [{ name: 'agent-id', required: false, variadic: false }],
    options: { '--client': true, '-n': true, '--namespace': true },
  },
  compiled: {
    description: 'the code the compile wrote for an agent, every file under its name',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  tests: {
    description: 'the tests the compile wrote for an agent, every file under its name',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  source: {
    description:
      'the source an agent was compiled from, as its package holds it, and with --to the files it names',
    arguments: [{ name: 'agent-id-or-package', required: true, variadic: false }],
    options: { '-o': true, '--output': true, '--to': true, '-n': true, '--namespace': true },
  },
  calls: {
    description: "the recent calls, newest first: a namespace's, or one agent's",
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
    description: 'delete an agent from the plane; what depends on it blocks it unless forced',
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '--force': false, '-n': true, '--namespace': true },
  },
  restart: {
    description:
      "run a service's, a worker's or a job's program again from the top, with an empty memory",
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  crash: {
    description: 'end a process without warning and wait for recovery on the same version',
    arguments: [{ name: 'agent-id', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  skill: {
    description: "install the author's skill for your coding assistant into this workspace",
    arguments: [],
    options: { '--global': false },
  },
  search: {
    description:
      "find what a source can use: the plane's agents, the registry's, MCP servers, OpenAPI documents and npm packages, each as the entry to write on Uses:",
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
    description: 'the accounts the agents hold and the asks they are waiting on, never a value',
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
    description:
      "log an agent's account in: answer the ask it is waiting on, in this terminal or from a file",
    arguments: [
      { name: 'agent', required: false, variadic: false },
      { name: 'name', required: false, variadic: false },
    ],
    options: { '--all': false, '--from': true, '-n': true, '--namespace': true },
  },
  'auth logout': {
    description: "forget an agent's account whole; the next call that needs it asks again",
    arguments: [
      { name: 'agent', required: true, variadic: false },
      { name: 'name', required: true, variadic: false },
    ],
    options: { '-n': true, '--namespace': true },
  },
  config: {
    description:
      "the plane's configuration, a setting under the agent that reads it: show it all, one agent's, one value, or set one or several with name=value",
    arguments: [
      { name: 'agent', required: false, variadic: false },
      { name: 'settings', required: false, variadic: true },
    ],
    options: { '-n': true, '--namespace': true, '-A': false, '--all-namespaces': false },
  },
  traces: {
    description:
      "what an agent's traces stand at, and the write that sets it: on stores its calls, debug adds its debug lines, off stores nothing",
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
    description:
      'connect a repository to the namespace, and deploy what the namespace does not hold',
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
      'the branches of a repository before a clone, the one that is its own marked; connects nothing',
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
    description: 'set what the commits carry, and how the namespace is kept in sync',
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
    description: "forget the repository's login and give a new one",
    arguments: [],
    options: { '--provider': true, '--from': true, '-n': true, '--namespace': true },
  },
  'git remote remove': {
    description: 'disconnect the namespace from its repository; every agent goes on running',
    arguments: [],
    options: { '-n': true, '--namespace': true },
  },
  'git status': {
    description:
      'where the namespace stands: its commit, what is not committed, what waits to be pulled',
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
    description: 'ask the repository what is new; nothing is deployed',
    arguments: [],
    options: { '-n': true, '--namespace': true },
  },
  'git pull': {
    description: 'make the namespace level with the newest commit of its branch',
    arguments: [],
    options: { '--prune': false, '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git sync': {
    description: 'make a namespace that follows a mirror of the newest commit of its branch, now',
    arguments: [],
    options: { '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git switch': {
    description: 'make the namespace level with a branch, a tag or a commit',
    arguments: [{ name: 'branch-tag-or-commit', required: true, variadic: false }],
    options: { '--prune': false, '--dry-run': false, '-n': true, '--namespace': true },
  },
  'git commit': {
    description:
      'one commit of agents as they run and of notebooks as the namespace holds them, pushed at once',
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
    description: 'the branches and the tags; with a name, a new branch',
    arguments: [{ name: 'name', required: false, variadic: false }],
    options: { '-o': true, '--output': true, '-n': true, '--namespace': true },
  },
  'git merge': {
    description: 'take another branch into the one the namespace is on',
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
    description:
      'bring one agent to another version, settle one changed here and in the repository, or bring a notebook back to what the commit holds',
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
    description: "deploy agents from the source the namespace's commit holds; it compiles",
    arguments: [{ name: 'agents', required: false, variadic: true }],
    options: { '--again': false, '--forget': true, '-n': true, '--namespace': true },
  },
  'git log': {
    description:
      "the commits of the namespace's branch, with the namespaces of the plane that are at each",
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
    description: 'what was changed here, as git prints a diff of each source and of each notebook',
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
    description: 'a plane you did not start: save it and make it current',
    arguments: [{ name: 'url', required: true, variadic: false }],
    options: { '--token': true, '--name': true },
  },
  context: {
    description: 'the planes this machine knows; switch the current one, or keep a namespace in it',
    arguments: [{ name: 'name', required: false, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  'token create': {
    description: 'mint a token and print the login command to paste (shown once)',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'token list': {
    description: 'every operator token: name, state, created, last used (never the token itself)',
    arguments: [],
    options: { '-o': true, '--output': true, '--no-headers': false },
  },
  'token revoke': {
    description: 'end a token: its next request is refused by name',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  compile: {
    description: 'compile an agent and write its package beside the source; nothing ships',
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
      '-n': true,
      '--namespace': true,
    },
  },
  'registry login': {
    description: 'sign in to the registry with github; the token lands in ~/.cernanto',
    arguments: [],
    options: { '--token-stdin': false },
  },
  'registry logout': {
    description: 'forget the saved registry sign-in',
    arguments: [],
    options: {},
  },
  'registry whoami': { description: 'who the registry thinks you are', arguments: [], options: {} },
  'registry publish': {
    description: 'publish a package to the registry: begin, upload, commit through the gate',
    arguments: [{ name: 'agent-id@version-or-file', required: true, variadic: false }],
    options: { '--publisher': true, '--unverified': false },
  },
  'registry yank': {
    description: 'mark a published version as not-to-install; bytes are never deleted',
    arguments: [{ name: 'ref', required: true, variadic: false }],
    options: { '--reason': true },
  },
  'registry deprecate': {
    description: 'mark a package deprecated; deploys print the message',
    arguments: [
      { name: 'name', required: true, variadic: false },
      { name: 'message', required: true, variadic: true },
    ],
    options: {},
  },
  'registry token create': {
    description: 'mint a scoped token; it is shown once',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '--namespace': true, '--days': true },
  },
  'registry token list': { description: 'your tokens', arguments: [], options: {} },
  'registry token revoke': {
    description: 'revoke a token, effective immediately',
    arguments: [{ name: 'token-id', required: true, variadic: false }],
    options: {},
  },
  'registry namespace claim': {
    description: 'claim a namespace, first come first served',
    arguments: [{ name: 'namespace', required: true, variadic: false }],
    options: {},
  },
  'registry namespace list': {
    description: 'namespaces you belong to',
    arguments: [],
    options: {},
  },
  'registry namespace add': {
    description: 'add a member; they may be added before their first sign-in',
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
      'bring a registry package, or a folder of them, into this workspace as source: the source file, the package, the granted files',
    arguments: [{ name: 'name-or-folder', required: true, variadic: false }],
    options: {},
  },
  cancel: {
    description: 'end a call: the agent stops at its next step',
    arguments: [{ name: 'call-id', required: true, variadic: false }],
    options: {},
  },
  'cluster hosts': {
    description: "the plane's hosts: whether each is live, its cpu and memory, its release",
    arguments: [],
    options: { '-o': true, '--output': true, '--no-headers': false },
  },
  'cluster upgrade': {
    description: 'name the release the hosts upgrade to, one host at a time',
    arguments: [{ name: 'release', required: true, variadic: false }],
    options: {},
  },
  'cluster drain': {
    description: 'tell one host to let its copies go for the other hosts to take',
    arguments: [{ name: 'host', required: true, variadic: false }],
    options: {},
  },
  'namespace create': {
    description: 'make a namespace',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'namespace delete': {
    description:
      'delete a namespace and everything in it: its agents, notebooks, workspace files, settings and its logins',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: {},
  },
  'notebook ls': {
    description: "the notebooks of a namespace: its own, and in default the release's before them",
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
      'bring a notebook into this workspace, as notebooks/<name>.md and print the revision that was read',
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '--release': false, '-n': true, '--namespace': true },
  },
  'notebook put': {
    description:
      'save Markdown in this namespace. A URL imports one notebook using its filename. Without --over the save creates',
    arguments: [{ name: 'target', required: true, variadic: false }],
    options: { '--over': true, '-n': true, '--namespace': true },
  },
  'notebook rm': {
    description: "remove a notebook of the namespace's own; what its cells did stays done",
    arguments: [{ name: 'name', required: true, variadic: false }],
    options: { '-n': true, '--namespace': true },
  },
  completion: {
    description: 'a completion script for your shell: eval "$(cernanto completion zsh)"',
    arguments: [{ name: 'shell', required: true, variadic: false }],
    options: {},
  },
};
