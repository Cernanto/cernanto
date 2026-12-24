# The cli's commands

[Documentation](../README.md) · [Project README](../../README.md)

Every command of `cernanto`, as the cli itself describes it: each section is what
`cernanto <command> --help` prints, generated from the cli's own help texts, so
this page says what the program says. The guides tell what the commands are for;
this page lists their arguments and options.

## Commands

`deploy` · `call` · `trace` · `ls` · `contract` · `mcp` · `compiled` · `tests` · `source` · `calls` · `delete` · `restart` · `crash` · `skill` · `search` · `auth` · `config` · `traces` · `git` · `dev` · `doctor` · `ui` · `login` · `context` · `token` · `compile` · `registry` · `cancel` · `cluster` · `namespace` · `notebook` · `completion`

## `cernanto deploy`

compile an agent from its source, prove it live, and run it on the plane

```text
cernanto deploy [targets...] [options]
```

| Argument  | What it is                                                                                                                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `targets` | agents by id, source file or folder (every source under it), registry packages by name or name@version, .cern files, public .cern.md URLs (HTTP or HTTPS) or .cern URLs (HTTPS only). No target deploys the workspace |

| Option                   | What it does                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--no-verify`            | ship without running the tests on the plane; the deploy is compiled, not verified                                                                                                                  |
| `--follow`               | follow a deployed worker live and exit when its program finishes (the run-once worker shape)                                                                                                       |
| `-q, --quiet`            | the quiet form: what the compile read from each source, a dot per record while it works, one verdict line per agent                                                                                |
| `--utc`                  | times in utc instead of local time                                                                                                                                                                 |
| `--recompile`            | compile the named agents again from their sources (every agent when none is named): the package beside each, the previous compile and the resume seed ignored; a current dependency lands as it is |
| `--fail-fast`            | fail at the first failing test run, no triage and no fix                                                                                                                                           |
| `--no-ask`               | never wait for a login: when an agent asks for an account, end at once, name the login it needs and exit 3                                                                                         |
| `--contract <file>`      | use this declaration file as the one agent's contract, whether or not a previous package or a deployed agent exists, with no judgment                                                              |
| `--contracts <file>`     | a JSON map of agent id to declaration file: the contract each named agent keeps, as --contract hands one                                                                                           |
| `--new-contract`         | skip the compatibility judgment and the anchor: the session writes a new contract from the source, and the consumers whose pinned contract breaks are recompiled in the same run                   |
| `--no-deps`              | deploy a registry package even when a dependency cannot be resolved from the registry                                                                                                              |
| `-o, --output <format>`  | table or json                                                                                                                                                                                      |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                                                                                                                          |

## `cernanto call`

call one of an agent's functions and watch the call; then its answer

```text
cernanto call <agent-id> <function> [args...] [options]
```

| Argument   | What it is                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `agent-id` |                                                                                                                                   |
| `function` |                                                                                                                                   |
| `args`     | key=value pairs naming the arguments, each read by its declared type (key:=<json> for a list or a record), or the values in order |

| Option                       | What it does                                                                                                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--args <json>`              | the arguments as one json document: a record naming them, or a list of them in order                                                                              |
| `--from <path-or-url>`       | the arguments as one json document read from a file or an HTTP(S) URL, - for standard input: a record naming them, or a list of them in order                     |
| `--file <place=path-or-url>` | read a file or an HTTP(S) URL as the declared argument type, including attachments. Use dotted paths for fields and list items. Repeat for more files.            |
| `--in <agent-id>`            | for a module's function: the agent to run it inside, one of those that link the module (none: the module by itself, which the call starts when it is not started) |
| `-o, --output <format>`      | compact or json                                                                                                                                                   |
| `-q, --quiet`                | print the result only, without the call as it goes                                                                                                                |
| `-d, --details`              | expand the details of the call as it goes                                                                                                                         |
| `--debug`                    | include the agent's own debug lines                                                                                                                               |
| `-n, --namespace <name>`     | the namespace to act in (the context's own, else default)                                                                                                         |

## `cernanto trace`

an agent's conversation, or one call's; -f follows it live

```text
cernanto trace <call-id-or-agent> [options]
```

| Argument           | What it is                                                      |
| ------------------ | --------------------------------------------------------------- |
| `call-id-or-agent` | the call to explain, or an agent id for the agent's latest call |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-f, --follow`           | follow the agent's calls live; ctrl-c stops, and a worker's follow ends when its program ends |
| `--backlog <n>`          | with --follow: recent records first (default: `"10"`)                                         |
| `--raw`                  | the raw records instead of the civilian view                                                  |
| `-d, --details`          | expand the details: contexts, reasoning, whole values                                         |
| `--debug`                | include the agent's own debug lines                                                           |
| `-o, --output <format>`  | text or json                                                                                  |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                     |

## `cernanto ls`

every agent of a namespace: status, cpu, ram, snapshot, journal, calls, active calls, ai usage

```text
cernanto ls [agent-id] [options]
```

| Argument   | What it is                  |
| ---------- | --------------------------- |
| `agent-id` | an agent, for its functions |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-w, --watch`            | print again whenever it changes                           |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

## `cernanto contract`

what an agent does and how to call it: its functions, what it uses and who uses it

```text
cernanto contract <agent-id-or-package> [options]
```

| Argument              | What it is                                                                          |
| --------------------- | ----------------------------------------------------------------------------------- |
| `agent-id-or-package` | an agent by id, a .cern package file, or a registry package by name or name@version |

| Option                   | What it does                                                    |
| ------------------------ | --------------------------------------------------------------- |
| `-o, --output <format>`  | text or json (the deployed agent, or the manifest of a package) |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)       |

## `cernanto mcp`

print MCP setup instructions for your client without changing its settings

```text
cernanto mcp [agent-id] [options]
```

| Argument   | What it is                                        |
| ---------- | ------------------------------------------------- |
| `agent-id` | a deployed agent, or omit for the whole namespace |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `--client <name>`        | show steps for one client                                 |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto compiled`

the code the compile wrote for an agent, every file under its name

```text
cernanto compiled <agent-id-or-package> [options]
```

| Argument              | What it is                                                                          |
| --------------------- | ----------------------------------------------------------------------------------- |
| `agent-id-or-package` | an agent by id, a .cern package file, or a registry package by name or name@version |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | text or json (each file by its path)                      |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto tests`

the tests the compile wrote for an agent, every file under its name

```text
cernanto tests <agent-id-or-package> [options]
```

| Argument              | What it is                                                                          |
| --------------------- | ----------------------------------------------------------------------------------- |
| `agent-id-or-package` | an agent by id, a .cern package file, or a registry package by name or name@version |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | text or json (each file by its path)                      |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto source`

the source an agent was compiled from, as its package holds it, and with --to the files it names

```text
cernanto source <agent-id-or-package> [options]
```

| Argument              | What it is                                                                          |
| --------------------- | ----------------------------------------------------------------------------------- |
| `agent-id-or-package` | an agent by id, a .cern package file, or a registry package by name or name@version |

| Option                   | What it does                                                                  |
| ------------------------ | ----------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json (the source by its path)                                         |
| `--to <folder>`          | write the source and every file it names under this folder, each at its place |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                     |

## `cernanto calls`

the recent calls, newest first: a namespace's, or one agent's

```text
cernanto calls [agent-id] [options]
```

| Argument   | What it is                                 |
| ---------- | ------------------------------------------ |
| `agent-id` | an agent's calls; none for the namespace's |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `--limit <n>`            | how many calls to list (default: `"20"`)                  |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

## `cernanto delete`

delete an agent from the plane; what depends on it blocks it unless forced

```text
cernanto delete <agent-id> [options]
```

| Argument   | What it is          |
| ---------- | ------------------- |
| `agent-id` | the agent to delete |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `--force`                | remove it even while deployed agents depend on it         |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto restart`

run a service's, a worker's or a job's program again from the top, with an empty memory

```text
cernanto restart <agent-id> [options]
```

| Argument   | What it is                                      |
| ---------- | ----------------------------------------------- |
| `agent-id` | the service, the worker or the job to run again |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto crash`

end a process without warning and wait for recovery on the same version

```text
cernanto crash <agent-id> [options]
```

| Argument   | What it is                            |
| ---------- | ------------------------------------- |
| `agent-id` | a running agent with exactly one copy |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto skill`

install the author's skill for your coding assistant into this workspace

```text
cernanto skill [options]
```

| Option     | What it does                                               |
| ---------- | ---------------------------------------------------------- |
| `--global` | into your home folder, for every workspace on this machine |

## `cernanto search`

find what a source can use: the plane's agents, the registry's, MCP servers, OpenAPI documents and npm packages, each as the entry to write on Uses:

```text
cernanto search <text...> [options]
```

| Argument | What it is                                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| `text`   | what to search for; a first word that names a list (agents, registry, mcp, openapi, npm) searches that list alone |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto auth`

the agents' accounts: who is waiting to log in, log in, log out

```text
cernanto auth [command]
```

### `cernanto auth list`

the accounts the agents hold and the asks they are waiting on, never a value

```text
cernanto auth list [agent] [options]
```

| Argument | What it is                    |
| -------- | ----------------------------- |
| `agent`  | one agent's accounts and asks |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

### `cernanto auth login`

log an agent's account in: answer the ask it is waiting on, in this terminal or from a file

```text
cernanto auth login [agent] [name] [options]
```

| Argument | What it is                                                     |
| -------- | -------------------------------------------------------------- |
| `agent`  | the agent whose ask to answer; alone, the one ask waiting      |
| `name`   | the account's name, for one of several the agent is waiting on |

| Option                   | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `--all`                  | walk every waiting ask, one after another                                  |
| `--from <file>`          | a fields ask's answers as a json object of the fields by name; - for stdin |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                  |

### `cernanto auth logout`

forget an agent's account whole; the next call that needs it asks again

```text
cernanto auth logout <agent> <name> [options]
```

| Argument | What it is                      |
| -------- | ------------------------------- |
| `agent`  | the agent that owns the account |
| `name`   | the account's name              |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto config`

the plane's configuration, a setting under the agent that reads it: show it all, one agent's, one value, or set one or several with name=value

```text
cernanto config [agent] [settings...] [options]
```

| Argument   | What it is                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent`    | an agent's id: that agent's settings; none: the whole configuration                                                                                                          |
| `settings` | a setting's name reads it; each name=value writes one, plane-wide, no restart needed: json when the value parses as json, the plain word otherwise, and name=null removes it |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

## `cernanto traces`

what an agent's traces stand at, and the write that sets it: on stores its calls, debug adds its debug lines, off stores nothing

```text
cernanto traces [agent-id] [setting] [options]
```

| Argument   | What it is                                                             |
| ---------- | ---------------------------------------------------------------------- |
| `agent-id` | an agent: what its traces stand at; none: every agent's                |
| `setting`  | on, debug or off: sets it, and the agent starts again as a new version |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

## `cernanto git`

a namespace connected to a git repository: clone, pull and commit, and the commit each namespace is at

```text
cernanto git [command]
```

### `cernanto git clone`

connect a repository to the namespace, and deploy what the namespace does not hold

```text
cernanto git clone <address> [options]
```

| Argument  | What it is                                                                    |
| --------- | ----------------------------------------------------------------------------- |
| `address` | an https or ssh address with no login in it, or a folder of the plane machine |

| Option                   | What it does                                                                   |
| ------------------------ | ------------------------------------------------------------------------------ |
| `--branch <name>`        | the branch to be on (the repository's own, else main)                          |
| `--follow`               | the namespace follows: it never writes the repository                          |
| `--provider <word>`      | sign in through the browser instead of a token: github, gitlab or bitbucket    |
| `--from <file>`          | a login's fields from a json file, - for stdin, with no person at the terminal |
| `--sync-policy <policy>` | automated keeps the namespace a mirror of the branch, which makes it follow    |
| `--sync-interval <time>` | how often the plane looks at the branch: 3m, 90s, 1h, or 0 for no timer        |
| `--allow-empty`          | a sync may take the last agent out                                             |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                      |

### `cernanto git ls-remote`

the branches of a repository before a clone, the one that is its own marked; connects nothing

```text
cernanto git ls-remote <address> [options]
```

| Argument  | What it is                                                                    |
| --------- | ----------------------------------------------------------------------------- |
| `address` | an https or ssh address with no login in it, or a folder of the plane machine |

| Option                   | What it does                                                                   |
| ------------------------ | ------------------------------------------------------------------------------ |
| `--provider <word>`      | sign in through the browser instead of a token: github, gitlab or bitbucket    |
| `--from <file>`          | a login's fields from a json file, - for stdin, with no person at the terminal |
| `-o, --output <format>`  | table or json                                                                  |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                      |

### `cernanto git remote`

the repository the namespace is connected to; set what its commits carry, log in anew, or disconnect

```text
cernanto git remote [command] [options]
```

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

#### `cernanto git remote set`

set what the commits carry, and how the namespace is kept in sync

```text
cernanto git remote set [options]
```

| Option                   | What it does                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `--name <name>`          | the name the namespace's commits carry                                             |
| `--email <email>`        | the email the namespace's commits carry                                            |
| `--sync-policy <policy>` | automated keeps the namespace in sync from now on; none stops it                   |
| `--sync-interval <time>` | how often the plane looks: 3m, 90s, 1h, one minute at the least, or 0 for no timer |
| `--allow-empty`          | a sync may take the last agent out                                                 |
| `--no-allow-empty`       | a sync refuses to take the last agent out                                          |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                          |

#### `cernanto git remote login`

forget the repository's login and give a new one

```text
cernanto git remote login [options]
```

| Option                   | What it does                                                      |
| ------------------------ | ----------------------------------------------------------------- |
| `--provider <word>`      | the way of the new login: token, ssh, github, gitlab or bitbucket |
| `--from <file>`          | the login's fields from a json file, - for stdin                  |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)         |

#### `cernanto git remote remove`

disconnect the namespace from its repository; every agent goes on running

```text
cernanto git remote remove [options]
```

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

### `cernanto git status`

where the namespace stands: its commit, what is not committed, what waits to be pulled

```text
cernanto git status [options]
```

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |
| `-A, --all-namespaces`   | every namespace of the plane at once                      |

### `cernanto git fetch`

ask the repository what is new; nothing is deployed

```text
cernanto git fetch [options]
```

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

### `cernanto git pull`

make the namespace level with the newest commit of its branch

```text
cernanto git pull [options]
```

| Option                   | What it does                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `--prune`                | remove the agents that are gone from the repository                                               |
| `--dry-run`              | print what the pull would do, and make none of it (a command that was cut here is finished first) |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                         |

### `cernanto git sync`

make a namespace that follows a mirror of the newest commit of its branch, now

```text
cernanto git sync [options]
```

| Option                   | What it does                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `--dry-run`              | print what the sync would do, and make none of it (a command that was cut here is finished first) |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                         |

### `cernanto git switch`

make the namespace level with a branch, a tag or a commit

```text
cernanto git switch <branch-tag-or-commit> [options]
```

| Argument               | What it is |
| ---------------------- | ---------- |
| `branch-tag-or-commit` |            |

| Option                   | What it does                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `--prune`                | remove the agents that the other version does not hold                                              |
| `--dry-run`              | print what the switch would do, and make none of it (a command that was cut here is finished first) |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                           |

### `cernanto git commit`

one commit of agents as they run and of notebooks as the namespace holds them, pushed at once

```text
cernanto git commit [agents...] [options]
```

| Argument | What it is                                               |
| -------- | -------------------------------------------------------- |
| `agents` | the agents to commit (every agent that is not committed) |

| Option                    | What it does                                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `-m, --message <message>` | the commit's message                                                                                                  |
| `--prune`                 | take out of the repository the files that no agent names any more                                                     |
| `--replace <path...>`     | let an agent's file take the place of one the repository holds there                                                  |
| `--notebook <name...>`    | a notebook name or independent file:<workspace-path> to commit. With no agent named, only these entries are committed |
| `-n, --namespace <name>`  | the namespace to act in (the context's own, else default)                                                             |

### `cernanto git branch`

the branches and the tags; with a name, a new branch

```text
cernanto git branch [name] [options]
```

| Argument | What it is                                  |
| -------- | ------------------------------------------- |
| `name`   | a new branch, which the next commit goes to |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

### `cernanto git merge`

take another branch into the one the namespace is on

```text
cernanto git merge [branch] [options]
```

| Argument | What it is                       |
| -------- | -------------------------------- |
| `branch` | the branch to take into this one |

| Option                    | What it does                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `--prune`                 | remove the agents that the other branch took out                                                   |
| `--abort`                 | drop the merge that waits, and bring back what it changed                                          |
| `-m, --message <message>` | the message of the commit the merge makes itself                                                   |
| `--dry-run`               | print what the merge would do, and make none of it (a command that was cut here is finished first) |
| `-n, --namespace <name>`  | the namespace to act in (the context's own, else default)                                          |

### `cernanto git restore`

bring one agent to another version, settle one changed here and in the repository, or bring a notebook back to what the commit holds

```text
cernanto git restore [agent] [options]
```

| Argument | What it is |
| -------- | ---------- |
| `agent`  |            |

| Option                   | What it does                                                             |
| ------------------------ | ------------------------------------------------------------------------ |
| `--notebook <name>`      | throw away what was changed here of a notebook, in the place of an agent |
| `--source <commit>`      | deploy what that commit held of the agent                                |
| `--discard`              | throw away a change made here                                            |
| `--ours`                 | settle an agent changed here and in the repository: what runs stands     |
| `--theirs`               | settle it the other way: the repository's version is deployed            |
| `--merge`                | merge the agent's text three ways, and settle nothing                    |
| `--to <folder>`          | with --merge: the folder the merged texts are laid in                    |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                |

### `cernanto git deploy`

deploy agents from the source the namespace's commit holds; it compiles

```text
cernanto git deploy [agents...] [options]
```

| Argument | What it is                                                  |
| -------- | ----------------------------------------------------------- |
| `agents` | the agents to compile (every agent that is not fit to land) |

| Option                   | What it does                                               |
| ------------------------ | ---------------------------------------------------------- |
| `--again`                | begin where the last deploy from source has not ended here |
| `--forget <id>`          | take one deploy whose end never came back off the list     |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)  |

### `cernanto git log`

the commits of the namespace's branch, with the namespaces of the plane that are at each

```text
cernanto git log [agent] [options]
```

| Argument | What it is          |
| -------- | ------------------- |
| `agent`  | one agent's commits |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `--graph`                | draw the history as git does                              |
| `--all`                  | every branch and tag                                      |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

### `cernanto git diff`

what was changed here, as git prints a diff of each source and of each notebook

```text
cernanto git diff [agent] [options]
```

| Argument | What it is |
| -------- | ---------- |
| `agent`  |            |

| Option                   | What it does                                                   |
| ------------------------ | -------------------------------------------------------------- |
| `--to-pull`              | what waits to be pulled, in the place of what was changed here |
| `--commit <commit>`      | what one commit changed: a branch, a tag or a commit           |
| `--notebook <name>`      | one notebook's change alone, in the place of the agents'       |
| `-o, --output <format>`  | text or json                                                   |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)      |

## `cernanto dev`

start and check the local runtime, UI and model access (uses provider quota), or stop or reset it

```text
cernanto dev [verb] [options]
```

| Argument | What it is                      |
| -------- | ------------------------------- |
| `verb`   | up (the default), down or reset |

| Option               | What it does                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--assistant <name>` | verify and select claude, codex, agy or grok, or opencode for a model API. Selecting agy or grok accepts your personal rules for judgments and searches |
| `--purge`            | with reset: remove the settings and the logins too                                                                                                      |

## `cernanto doctor`

check the local runtime, UI and configured assistant without changing settings (uses provider quota)

```text
cernanto doctor
```

## `cernanto ui`

open the plane's UI in your browser

```text
cernanto ui
```

## `cernanto login`

a plane you did not start: save it and make it current

```text
cernanto login <url> [options]
```

| Argument | What it is                                               |
| -------- | -------------------------------------------------------- |
| `url`    | the plane's url (a bare host or ip means its usual port) |

| Option            | What it does                                       |
| ----------------- | -------------------------------------------------- |
| `--token <token>` | the operator token, from: cernanto token create    |
| `--name <name>`   | the context's name (the plane's host unless given) |

## `cernanto context`

the planes this machine knows; switch the current one, or keep a namespace in it

```text
cernanto context [name] [options]
```

| Argument | What it is                             |
| -------- | -------------------------------------- |
| `name`   | context to switch to; empty lists them |

| Option                   | What it does                                                                  |
| ------------------------ | ----------------------------------------------------------------------------- |
| `-n, --namespace <name>` | keep a namespace in the context: the one a command acts in when it names none |

## `cernanto token`

operator tokens: another laptop or a pipeline logs in with one

```text
cernanto token [command]
```

### `cernanto token create`

mint a token and print the login command to paste (shown once)

```text
cernanto token create <name>
```

| Argument | What it is                                             |
| -------- | ------------------------------------------------------ |
| `name`   | the operator, laptop or pipeline this token belongs to |

### `cernanto token list`

every operator token: name, state, created, last used (never the token itself)

```text
cernanto token list [options]
```

| Option                  | What it does        |
| ----------------------- | ------------------- |
| `-o, --output <format>` | table or json       |
| `--no-headers`          | omit the header row |

### `cernanto token revoke`

end a token: its next request is refused by name

```text
cernanto token revoke <name>
```

| Argument | What it is |
| -------- | ---------- |
| `name`   |            |

## `cernanto compile`

compile an agent and write its package beside the source; nothing ships

```text
cernanto compile [agent-ids...] [options]
```

| Argument    | What it is                                                                      |
| ----------- | ------------------------------------------------------------------------------- |
| `agent-ids` | the agents to compile, by id, source file or folder (none: the whole workspace) |

| Option                   | What it does                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--recompile`            | compile again from the source: the package beside it, the previous compile and the resume seed ignored                                                                           |
| `--contract <file>`      | use this declaration file as the one agent's contract, whether or not a previous package or a deployed agent exists, with no judgment                                            |
| `--contracts <file>`     | a JSON map of agent id to declaration file: the contract each named agent keeps, as --contract hands one                                                                         |
| `--new-contract`         | skip the compatibility judgment and the anchor: the session writes a new contract from the source, and the consumers whose pinned contract breaks are recompiled in the same run |
| `--no-ask`               | never wait for a login: when an agent asks for an account, end at once, name the login it needs and exit 3                                                                       |
| `-q, --quiet`            | the quiet form: what the compile read from each source, a dot per record while it works, one verdict line per agent                                                              |
| `--utc`                  | times in utc instead of local time                                                                                                                                               |
| `-o, --output <format>`  | table or json                                                                                                                                                                    |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                                                                                                        |

## `cernanto registry`

the registry: sign-in, tokens, namespaces, and your packages

```text
cernanto registry [command]
```

### `cernanto registry login`

sign in to the registry with github; the token lands in ~/.cernanto

```text
cernanto registry login [options]
```

| Option          | What it does                                                  |
| --------------- | ------------------------------------------------------------- |
| `--token-stdin` | for CI: a registry token read from standard input, no browser |

### `cernanto registry logout`

forget the saved registry sign-in

```text
cernanto registry logout
```

### `cernanto registry whoami`

who the registry thinks you are

```text
cernanto registry whoami
```

### `cernanto registry publish`

publish a package to the registry: begin, upload, commit through the gate

```text
cernanto registry publish <agent-id@version-or-file> [options]
```

| Argument                   | What it is                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| `agent-id@version-or-file` | an agent of the tree at the version to publish, acme/greeter@0.0.1, or a .cern package file |

| Option               | What it does                                     |
| -------------------- | ------------------------------------------------ |
| `--publisher <name>` | the publisher stamped on the published copy      |
| `--unverified`       | publish a package that carries no verified stamp |

### `cernanto registry yank`

mark a published version as not-to-install; bytes are never deleted

```text
cernanto registry yank <ref> [options]
```

| Argument | What it is           |
| -------- | -------------------- |
| `ref`    | name@version to yank |

| Option              | What it does |
| ------------------- | ------------ |
| `--reason <reason>` | why          |

### `cernanto registry deprecate`

mark a package deprecated; deploys print the message

```text
cernanto registry deprecate <name> <message...>
```

| Argument  | What it is                        |
| --------- | --------------------------------- |
| `name`    | a package name                    |
| `message` | what installers should do instead |

### `cernanto registry token`

registry tokens (CI publishing)

```text
cernanto registry token [command]
```

#### `cernanto registry token create`

mint a scoped token; it is shown once

```text
cernanto registry token create <name> [options]
```

| Argument | What it is            |
| -------- | --------------------- |
| `name`   | a label for the token |

| Option                       | What it does           |
| ---------------------------- | ---------------------- |
| `--namespace <namespace...>` | restrict to namespaces |
| `--days <days>`              | expiry in days         |

#### `cernanto registry token list`

your tokens

```text
cernanto registry token list
```

#### `cernanto registry token revoke`

revoke a token, effective immediately

```text
cernanto registry token revoke <token-id>
```

| Argument   | What it is                         |
| ---------- | ---------------------------------- |
| `token-id` | from: cernanto registry token list |

### `cernanto registry namespace`

namespaces: the first path segment of your package names, and their members

```text
cernanto registry namespace [command]
```

#### `cernanto registry namespace claim`

claim a namespace, first come first served

```text
cernanto registry namespace claim <namespace>
```

| Argument    | What it is                  |
| ----------- | --------------------------- |
| `namespace` | one lowercase kebab segment |

#### `cernanto registry namespace list`

namespaces you belong to

```text
cernanto registry namespace list
```

#### `cernanto registry namespace add`

add a member; they may be added before their first sign-in

```text
cernanto registry namespace add <namespace> <login> [options]
```

| Argument    | What it is       |
| ----------- | ---------------- |
| `namespace` | the namespace    |
| `login`     | the github login |

| Option          | What it does                                |
| --------------- | ------------------------------------------- |
| `--role <role>` | owner or publisher (default: `"publisher"`) |

#### `cernanto registry namespace remove`

remove a member

```text
cernanto registry namespace remove <namespace> <login>
```

| Argument    | What it is       |
| ----------- | ---------------- |
| `namespace` | the namespace    |
| `login`     | the github login |

### `cernanto registry get`

bring a registry package, or a folder of them, into this workspace as source: the source file, the package, the granted files

```text
cernanto registry get <name-or-folder>
```

| Argument         | What it is                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `name-or-folder` | a registry package by name or name@version, or every package under a folder: examples/, examples/@0.4.0 |

## `cernanto cancel`

end a call: the agent stops at its next step

```text
cernanto cancel <call-id>
```

| Argument  | What it is |
| --------- | ---------- |
| `call-id` |            |

## `cernanto cluster`

the operator's words on a plane of several servers

```text
cernanto cluster [command]
```

### `cernanto cluster hosts`

the plane's hosts: whether each is live, its cpu and memory, its release

```text
cernanto cluster hosts [options]
```

| Option                  | What it does        |
| ----------------------- | ------------------- |
| `-o, --output <format>` | table or json       |
| `--no-headers`          | omit the header row |

### `cernanto cluster upgrade`

name the release the hosts upgrade to, one host at a time

```text
cernanto cluster upgrade <release>
```

| Argument  | What it is |
| --------- | ---------- |
| `release` |            |

### `cernanto cluster drain`

tell one host to let its copies go for the other hosts to take

```text
cernanto cluster drain <host>
```

| Argument | What it is |
| -------- | ---------- |
| `host`   |            |

## `cernanto namespace`

the plane's namespaces: list them, make one, or delete one with everything in it

```text
cernanto namespace [command] [options]
```

| Option                  | What it does  |
| ----------------------- | ------------- |
| `-o, --output <format>` | table or json |

### `cernanto namespace create`

make a namespace

```text
cernanto namespace create <name>
```

| Argument | What it is                                                                      |
| -------- | ------------------------------------------------------------------------------- |
| `name`   | lowercase letters and digits, with single hyphens inside, 63 characters at most |

### `cernanto namespace delete`

delete a namespace and everything in it: its agents, notebooks, workspace files, settings and its logins

```text
cernanto namespace delete <name>
```

| Argument | What it is              |
| -------- | ----------------------- |
| `name`   | the namespace to delete |

## `cernanto notebook`

the notebooks of a namespace: walkthroughs that run, each a markdown file of commands

```text
cernanto notebook [command]
```

### `cernanto notebook ls`

the notebooks of a namespace: its own, and in default the release's before them

```text
cernanto notebook ls [options]
```

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                             |
| `--no-headers`           | omit the header row                                       |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

### `cernanto notebook get`

bring a notebook into this workspace, as notebooks/<name>.md and print the revision that was read

```text
cernanto notebook get <name> [options]
```

| Argument | What it is          |
| -------- | ------------------- |
| `name`   | the notebook's name |

| Option                   | What it does                                                 |
| ------------------------ | ------------------------------------------------------------ |
| `--release`              | the release's notebook of that name, not the namespace's own |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)    |

### `cernanto notebook put`

save Markdown in this namespace. A URL imports one notebook using its filename. Without --over the save creates

```text
cernanto notebook put <target> [options]
```

| Argument | What it is                                                                              |
| -------- | --------------------------------------------------------------------------------------- |
| `target` | a notebook Markdown file, a folder of notebooks, or a public HTTP or HTTPS Markdown URL |

| Option                   | What it does                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `--over <revision>`      | write over the namespace's own notebook of that name at this revision, the one `get` printed |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default)                                    |

### `cernanto notebook rm`

remove a notebook of the namespace's own; what its cells did stays done

```text
cernanto notebook rm <name> [options]
```

| Argument | What it is          |
| -------- | ------------------- |
| `name`   | the notebook's name |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | the namespace to act in (the context's own, else default) |

## `cernanto completion`

a completion script for your shell: eval "$(cernanto completion zsh)"

```text
cernanto completion <shell>
```

| Argument | What it is  |
| -------- | ----------- |
| `shell`  | zsh or bash |

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
