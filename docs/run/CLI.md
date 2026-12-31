<a id="the-clis-commands"></a>

# CLI reference

[Documentation](../README.md) · [Project README](../../README.md)

Find a command below to see its arguments, options and subcommands.
In a terminal, run `cernanto --help` for an overview or `cernanto <command> --help` for help with a specific command.

## Global options

Use `cernanto --context <name> <command>` to select a plane for one command.

| Option             | What it does                                 |
| ------------------ | -------------------------------------------- |
| `--version`        | show the CLI version                         |
| `--context <name>` | use this plane context for this command only |

## Commands

`deploy` · `call` · `trace` · `ls` · `contract` · `map` · `mcp` · `compiled` · `tests` · `source` · `calls` · `delete` · `restart` · `crash` · `skill` · `search` · `auth` · `config` · `traces` · `git` · `dev` · `doctor` · `ui` · `login` · `context` · `token` · `compile` · `registry` · `cancel` · `cluster` · `namespace` · `notebook` · `completion`

## `cernanto deploy`

deploy an agent on the plane, compiling and testing it as needed

```text
cernanto deploy [targets...] [options]
```

| Argument  | What it is                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `targets` | agent IDs, source files, folders (including subfolders), registry packages (name or name@version), .cern files or public URLs (.cern.md over HTTP or HTTPS, .cern over HTTPS only). Omit targets to deploy the workspace |

| Option                   | What it does                                                                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--no-verify`            | deploy without running live tests on the plane. This skips verification                                                                                                             |
| `--follow`               | follow a worker live after deployment. Exit when its program finishes                                                                                                               |
| `-q, --quiet`            | show what the compiler read from each source, one dot per progress record and a final result for each agent                                                                         |
| `--utc`                  | show times in UTC                                                                                                                                                                   |
| `--recompile`            | compile the named agents from scratch, or all agents if none are named. Ignore their existing packages, earlier compiles and saved progress. Reuse dependencies that are up to date |
| `--fail-fast`            | stop at the first failed test run without diagnosis or automatic repairs                                                                                                            |
| `--no-ask`               | if an agent needs a login, print the account it needs and exit with code 3 without waiting                                                                                          |
| `--contract <file>`      | use this declaration file as the contract for one agent, even on its first compile. Skip the compatibility judgment                                                                 |
| `--contracts <file>`     | read a JSON map of agent ID to declaration file. Each entry acts like --contract for that agent                                                                                     |
| `--new-contract`         | write a new contract from the source without checking it against the previous contract. In the same run, recompile any agents whose pinned contracts would break                    |
| `--no-deps`              | deploy a registry package even when a dependency cannot be resolved from the registry                                                                                               |
| `-o, --output <format>`  | table or json                                                                                                                                                                       |
| `--instructions <text>`  | describe what one agent does. Give its ID on the command line. You do not need a .cern.md file                                                                                      |
| `--title <text>`         | set the title at the top of the source                                                                                                                                              |
| `--type <kind>`          | set the agent type. The default is task. Choose from task, service, job, worker, interface, module, loop                                                                            |
| `--uses <entry>`         | name an agent, package, tool or file this agent can use. Repeat --uses for each one                                                                                                 |
| `--implements <entry>`   | name an interface or API the agent implements. Repeat --implements for each one                                                                                                     |
| `--tests <text>`         | describe what the tests must cover                                                                                                                                                  |
| `--test-uses <entry>`    | name a dependency that only the tests use. Repeat --test-uses for each one                                                                                                          |
| `--mocks <agent>`        | name an agent to mock in the tests. Repeat --mocks for each agent                                                                                                                   |
| `--copyright <text>`     | add a copyright notice                                                                                                                                                              |
| `--license <expression>` | set the license for the source                                                                                                                                                      |
| `--source <markdown>`    | pass the full .cern.md text as one argument. Omit the other source fields                                                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default                                                                                       |

## `cernanto call`

call an agent function and show its progress and result

```text
cernanto call <agent-id> <function> [args...] [options]
```

| Argument   | What it is                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `agent-id` |                                                                                                                                     |
| `function` |                                                                                                                                     |
| `args`     | pass values in order or use key=value for named arguments. Values follow their declared types. Use key:=<json> for a list or record |

| Option                       | What it does                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--args <json>`              | pass a JSON object of named arguments or an array of positional arguments                                                                              |
| `--from <path-or-url>`       | read a JSON object of named arguments or an array of positional arguments from a file or HTTP(S) URL. Use - for standard input                         |
| `--file <place=path-or-url>` | read a file or an HTTP(S) URL as the declared argument type, including attachments. Use dotted paths for fields and list items. Repeat for more files. |
| `--in <agent-id>`            | run the function inside an agent that links the module. By default, call the module on its own and start it if needed                                  |
| `-o, --output <format>`      | compact or json                                                                                                                                        |
| `-q, --quiet`                | print only the result                                                                                                                                  |
| `-d, --details`              | show more detail while the call runs                                                                                                                   |
| `--debug`                    | include the agent's own debug lines                                                                                                                    |
| `-n, --namespace <name>`     | use this namespace for the command. Defaults to the context's namespace or, if unset, default                                                          |

## `cernanto trace`

inspect a call or follow an agent's calls live with -f

```text
cernanto trace <call-id-or-agent> [options]
```

| Argument           | What it is                                       |
| ------------------ | ------------------------------------------------ |
| `call-id-or-agent` | a call ID, or an agent ID to see its latest call |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-f, --follow`           | follow calls live until you press Ctrl+C or the worker finishes                               |
| `--backlog <n>`          | show recent records before following new ones with --follow (default: `"10"`)                 |
| `--raw`                  | show raw trace records instead of the summary                                                 |
| `-d, --details`          | include contexts, reasoning and full values                                                   |
| `--debug`                | include the agent's own debug lines                                                           |
| `-o, --output <format>`  | text or json                                                                                  |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto ls`

list agents with their status, CPU, memory, storage, calls, AI tokens and cost

```text
cernanto ls [targets...] [options]
```

| Argument  | What it is                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `targets` | give one agent ID to see its functions. End each group with a slash, as in shop/ billing/. Omit targets to list the namespace |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-w, --watch`            | refresh the list when it changes                                                              |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

## `cernanto contract`

show the functions, inputs, results and example calls for an agent

```text
cernanto contract <agent-id-or-package> [options]
```

| Argument              | What it is                                                                     |
| --------------------- | ------------------------------------------------------------------------------ |
| `agent-id-or-package` | a deployed agent ID, a .cern file or a registry package (name or name@version) |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json. JSON includes the TypeScript contract                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto map`

show agent dependencies, callers and interfaces

```text
cernanto map [targets...] [options]
```

| Argument  | What it is                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `targets` | give one agent ID, a .cern file or a registry package. End each group with / as in shop/ billing/. Omit all targets to show the namespace |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json                                                                                  |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto mcp`

print MCP setup instructions for your client without changing its settings

```text
cernanto mcp [agent-id] [options]
```

| Argument   | What it is                                        |
| ---------- | ------------------------------------------------- |
| `agent-id` | a deployed agent, or omit for the whole namespace |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--client <name>`        | show steps for one client                                                                     |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto compiled`

show the generated code for an agent, grouped by file

```text
cernanto compiled <agent-id-or-package> [options]
```

| Argument              | What it is                                                                     |
| --------------------- | ------------------------------------------------------------------------------ |
| `agent-id-or-package` | a deployed agent ID, a .cern file or a registry package (name or name@version) |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json, with each file identified by path                                               |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto tests`

show an agent's generated tests, grouped by file

```text
cernanto tests <agent-id-or-package> [options]
```

| Argument              | What it is                                                                     |
| --------------------- | ------------------------------------------------------------------------------ |
| `agent-id-or-package` | a deployed agent ID, a .cern file or a registry package (name or name@version) |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json, with each file identified by path                                               |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto source`

show the original source from an agent's package. Use --to to save it with the files it uses

```text
cernanto source <agent-id-or-package> [options]
```

| Argument              | What it is                                                                     |
| --------------------- | ------------------------------------------------------------------------------ |
| `agent-id-or-package` | a deployed agent ID, a .cern file or a registry package (name or name@version) |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | text or json, with the source identified by path                                              |
| `--to <folder>`          | save the source and the files it uses under this folder, preserving their paths               |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto calls`

list recent calls for a namespace or agent, newest first

```text
cernanto calls [agent-id] [options]
```

| Argument   | What it is                                                              |
| ---------- | ----------------------------------------------------------------------- |
| `agent-id` | limit the list to this agent. Omit it to see calls across the namespace |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--limit <n>`            | how many calls to list (default: `"20"`)                                                      |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

## `cernanto delete`

delete an agent from the plane. Use --force if other deployed agents depend on it

```text
cernanto delete <agent-id> [options]
```

| Argument   | What it is          |
| ---------- | ------------------- |
| `agent-id` | the agent to delete |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--force`                | delete the agent even if other deployed agents depend on it                                   |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto restart`

restart a service, worker or job with empty memory

```text
cernanto restart <agent-id> [options]
```

| Argument   | What it is                            |
| ---------- | ------------------------------------- |
| `agent-id` | the service, worker or job to restart |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto crash`

end a process without warning and wait for recovery on the same version

```text
cernanto crash <agent-id> [options]
```

| Argument   | What it is                            |
| ---------- | ------------------------------------- |
| `agent-id` | a running agent with exactly one copy |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto skill`

install the Cernanto agent writing skill for your coding assistant in this workspace

```text
cernanto skill [options]
```

| Option     | What it does                                                          |
| ---------- | --------------------------------------------------------------------- |
| `--global` | install in your home folder for use across workspaces on this machine |

## `cernanto search`

find agents on the plane or in the registry, MCP servers, OpenAPI documents and npm packages. Results show what to put under Uses:

```text
cernanto search <text...> [options]
```

| Argument | What it is                                                                              |
| -------- | --------------------------------------------------------------------------------------- |
| `text`   | search terms. Start with agents, registry, mcp, openapi or npm to search only that list |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto auth`

manage agent logins and see which accounts need attention

```text
cernanto auth [command]
```

### `cernanto auth list`

list signed-in accounts and pending login requests without showing credentials

```text
cernanto auth list [agent] [options]
```

| Argument | What it is                                           |
| -------- | ---------------------------------------------------- |
| `agent`  | show only this agent's accounts and pending requests |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

### `cernanto auth login`

sign in to an account an agent requested, in this terminal or from a file

```text
cernanto auth login [agent] [name] [options]
```

| Argument | What it is                                                         |
| -------- | ------------------------------------------------------------------ |
| `agent`  | the agent waiting for a login. Omit it to answer a pending request |
| `name`   | the account to use when the agent has several pending requests     |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--all`                  | handle all pending login requests in order                                                    |
| `--from <file>`          | read credential fields from a JSON object keyed by field name. Use - for standard input       |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto auth logout`

remove the saved login from the plane. The next call that needs it will ask you to sign in again

```text
cernanto auth logout <agent> <name> [options]
```

| Argument | What it is                      |
| -------- | ------------------------------- |
| `agent`  | the agent that owns the account |
| `name`   | the account's name              |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto config`

view the plane's configuration or change settings for an agent

```text
cernanto config [agent] [settings...] [options]
```

| Argument   | What it is                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent`    | show settings for this agent. Omit the ID to see the full configuration                                                                                                                                             |
| `settings` | use a name to read one setting or name=value to set one or more. Changes apply across the plane without a restart. Values are parsed as JSON when possible and as text otherwise. Use name=null to remove a setting |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

## `cernanto traces`

view or change trace settings. Use on to record calls, debug to include debug output or off to store nothing

```text
cernanto traces [agent-id] [setting] [options]
```

| Argument   | What it is                                                                         |
| ---------- | ---------------------------------------------------------------------------------- |
| `agent-id` | show this agent's trace setting. Omit the ID to list all agents                    |
| `setting`  | choose on, debug or off. Changing this setting restarts the agent as a new version |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

## `cernanto git`

connect a namespace to a Git repository, inspect changes and sync commits

```text
cernanto git [command]
```

### `cernanto git clone`

connect the repository and deploy agents missing from the namespace

```text
cernanto git clone <address> [options]
```

| Argument  | What it is                                                                               |
| --------- | ---------------------------------------------------------------------------------------- |
| `address` | an HTTPS or SSH URL without credentials, or a directory on the machine running the plane |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--branch <name>`        | branch to use. Defaults to the repository's default branch, or main if it has none            |
| `--follow`               | follow the repository without pushing changes back                                            |
| `--provider <word>`      | sign in through a browser with github, gitlab or bitbucket instead of supplying a token       |
| `--from <file>`          | read login fields from a JSON file without prompting. Use - for standard input                |
| `--sync-policy <policy>` | set to automated to follow the branch and keep the namespace in sync with it                  |
| `--sync-interval <time>` | how often to check the branch (3m, 90s or 1h, for example). Use 0 to disable the timer        |
| `--allow-empty`          | allow a sync to remove the last agent from the namespace                                      |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git ls-remote`

list remote branches and mark the default branch without connecting the namespace

```text
cernanto git ls-remote <address> [options]
```

| Argument  | What it is                                                                               |
| --------- | ---------------------------------------------------------------------------------------- |
| `address` | an HTTPS or SSH URL without credentials, or a directory on the machine running the plane |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--provider <word>`      | sign in through a browser with github, gitlab or bitbucket instead of supplying a token       |
| `--from <file>`          | read login fields from a JSON file without prompting. Use - for standard input                |
| `-o, --output <format>`  | table or json                                                                                 |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git remote`

show the connected repository, configure commits and sync, change logins or disconnect

```text
cernanto git remote [command] [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

#### `cernanto git remote set`

configure the commit author and automatic sync for this namespace

```text
cernanto git remote set [options]
```

| Option                   | What it does                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `--name <name>`          | author name for commits from this namespace                                                                  |
| `--email <email>`        | author email for commits from this namespace                                                                 |
| `--sync-policy <policy>` | set to automated to keep the namespace in sync or none to stop automatic sync                                |
| `--sync-interval <time>` | check the branch at this interval (3m, 90s or 1h, for example). Minimum 1 minute. Use 0 to disable the timer |
| `--allow-empty`          | allow a sync to remove the last agent from the namespace                                                     |
| `--no-allow-empty`       | prevent a sync from removing the last agent                                                                  |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default                |

#### `cernanto git remote login`

replace the saved login for this repository

```text
cernanto git remote login [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--provider <word>`      | sign-in method for the new login (token, ssh, github, gitlab or bitbucket)                    |
| `--from <file>`          | read login fields from a JSON file. Use - for standard input                                  |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

#### `cernanto git remote remove`

disconnect from the repository and leave all agents running

```text
cernanto git remote remove [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git status`

show the current commit, uncommitted changes and incoming changes

```text
cernanto git status [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |
| `-A, --all-namespaces`   | include all namespaces on the plane                                                           |

### `cernanto git fetch`

check the repository for changes without deploying anything

```text
cernanto git fetch [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git pull`

update the namespace to the latest commit on its branch

```text
cernanto git pull [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--prune`                | remove agents that the repository no longer contains                                          |
| `--dry-run`              | preview the pull without applying it. Any interrupted operation finishes first                |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git sync`

sync a read-only namespace now to mirror the latest commit on its branch

```text
cernanto git sync [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--dry-run`              | preview the sync without applying it. Any interrupted operation finishes first                |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git switch`

switch the namespace to a branch, tag or commit

```text
cernanto git switch <branch-tag-or-commit> [options]
```

| Argument               | What it is |
| ---------------------- | ---------- |
| `branch-tag-or-commit` |            |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--prune`                | remove agents missing from the target version                                                 |
| `--dry-run`              | preview the switch without applying it. Any interrupted operation finishes first              |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git commit`

commit the deployed agents and saved notebooks you select, then push immediately

```text
cernanto git commit [agents...] [options]
```

| Argument | What it is                                                                     |
| -------- | ------------------------------------------------------------------------------ |
| `agents` | agents to commit. Defaults to all uncommitted agents unless you use --notebook |

| Option                    | What it does                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `-m, --message <message>` | commit message                                                                                                      |
| `--prune`                 | remove files from the repository if no agent uses them anymore                                                      |
| `--replace <path...>`     | allow an agent's file to overwrite the file at this path in the repository                                          |
| `--notebook <name...>`    | commit a notebook by name or a workspace file as file:<workspace-path>. Omit agent IDs to commit only these entries |
| `-n, --namespace <name>`  | use this namespace for the command. Defaults to the context's namespace or, if unset, default                       |

### `cernanto git branch`

list branches and tags, or give a name to create a branch

```text
cernanto git branch [name] [options]
```

| Argument | What it is                             |
| -------- | -------------------------------------- |
| `name`   | create a branch for subsequent commits |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git merge`

merge another branch into the current branch

```text
cernanto git merge [branch] [options]
```

| Argument | What it is                              |
| -------- | --------------------------------------- |
| `branch` | branch to merge into the current branch |

| Option                    | What it does                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `--prune`                 | remove agents deleted on the other branch                                                     |
| `--abort`                 | cancel the pending merge and undo its changes                                                 |
| `-m, --message <message>` | message for the automatic merge commit                                                        |
| `--dry-run`               | preview the merge without applying it. Any interrupted operation finishes first               |
| `-n, --namespace <name>`  | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git restore`

restore an agent or notebook from Git, or resolve a conflict in an agent

```text
cernanto git restore [agent] [options]
```

| Argument | What it is |
| -------- | ---------- |
| `agent`  |            |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--notebook <name>`      | discard changes to a notebook and restore its committed version. Omit the agent ID            |
| `--source <commit>`      | deploy the agent from this commit                                                             |
| `--discard`              | discard changes to the agent in this namespace                                                |
| `--ours`                 | resolve a conflict by keeping the deployed version                                            |
| `--theirs`               | resolve a conflict by deploying the repository's version                                      |
| `--merge`                | preview a three-way merge of the agent's text without resolving the conflict                  |
| `--to <folder>`          | write the merged files to this folder when using --merge                                      |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git deploy`

compile and deploy agents from the namespace's current Git commit

```text
cernanto git deploy [agents...] [options]
```

| Argument | What it is                                                                        |
| -------- | --------------------------------------------------------------------------------- |
| `agents` | agents to compile. By default, compile agents that cannot be deployed as they are |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--again`                | resume the last unfinished deployment from source in this namespace                           |
| `--forget <id>`          | remove a deployment with an unknown outcome from the list by ID                               |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git log`

show the commit history of the current branch and which namespaces use each commit

```text
cernanto git log [agent] [options]
```

| Argument | What it is                     |
| -------- | ------------------------------ |
| `agent`  | limit the history to one agent |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--graph`                | draw the commit graph                                                                         |
| `--all`                  | include every branch and tag                                                                  |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto git diff`

show a Git diff for each changed source and notebook in this namespace

```text
cernanto git diff [agent] [options]
```

| Argument | What it is |
| -------- | ---------- |
| `agent`  |            |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--to-pull`              | show incoming changes instead of changes in this namespace                                    |
| `--commit <commit>`      | show what changed in one commit, specified by branch, tag or commit ID                        |
| `--notebook <name>`      | show changes to one notebook instead of changes to agents                                     |
| `-o, --output <format>`  | text or json                                                                                  |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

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

save a connection to an existing plane and make it the current context

```text
cernanto login <url> [options]
```

| Argument | What it is                                                            |
| -------- | --------------------------------------------------------------------- |
| `url`    | the plane's URL. A hostname or IP address alone uses the default port |

| Option            | What it does                                         |
| ----------------- | ---------------------------------------------------- |
| `--token <token>` | operator token from cernanto token create            |
| `--name <name>`   | name for this context (defaults to the plane's host) |

## `cernanto context`

list saved planes, switch contexts or set a context's default namespace

```text
cernanto context [name] [options]
```

| Argument | What it is                                             |
| -------- | ------------------------------------------------------ |
| `name`   | switch to this context. Omit the name to list contexts |

| Option                   | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `-n, --namespace <name>` | set the default namespace for commands using this context |

## `cernanto token`

manage operator tokens for signing in from another machine or a pipeline

```text
cernanto token [command]
```

### `cernanto token create`

create a token and print the login command once. Save it now

```text
cernanto token create <name>
```

| Argument | What it is                                             |
| -------- | ------------------------------------------------------ |
| `name`   | the operator, laptop or pipeline this token belongs to |

### `cernanto token list`

list operator tokens by name, status, creation date and last use. Token values stay hidden

```text
cernanto token list [options]
```

| Option                  | What it does        |
| ----------------------- | ------------------- |
| `-o, --output <format>` | table or json       |
| `--no-headers`          | omit the header row |

### `cernanto token revoke`

revoke a token. The next request using it will fail and identify the token by name

```text
cernanto token revoke <name>
```

| Argument | What it is |
| -------- | ---------- |
| `name`   |            |

## `cernanto compile`

compile agents without deploying them. The CLI saves each package beside its source file. If you supply the source on the command line, use --save-package to keep a local copy

```text
cernanto compile [agent-ids...] [options]
```

| Argument    | What it is                                                                               |
| ----------- | ---------------------------------------------------------------------------------------- |
| `agent-ids` | agent IDs, source files or folders to compile. Omit them to compile the entire workspace |

| Option                   | What it does                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--recompile`            | compile again from the source. Ignore the package beside it, the previous compile and any saved progress                                                         |
| `--contract <file>`      | use this declaration file as the contract for one agent, even on its first compile. Skip the compatibility judgment                                              |
| `--contracts <file>`     | read a JSON map of agent ID to declaration file. Each entry acts like --contract for that agent                                                                  |
| `--new-contract`         | write a new contract from the source without checking it against the previous contract. In the same run, recompile any agents whose pinned contracts would break |
| `--no-ask`               | if an agent needs a login, print the account it needs and exit with code 3 without waiting                                                                       |
| `-q, --quiet`            | show what the compiler read from each source, one dot per progress record and a final result for each agent                                                      |
| `--utc`                  | show times in UTC                                                                                                                                                |
| `-o, --output <format>`  | table or json                                                                                                                                                    |
| `--instructions <text>`  | describe what one agent does. Give its ID on the command line. You do not need a .cern.md file                                                                   |
| `--title <text>`         | set the title at the top of the source                                                                                                                           |
| `--type <kind>`          | set the agent type. The default is task. Choose from task, service, job, worker, interface, module, loop                                                         |
| `--uses <entry>`         | name an agent, package, tool or file this agent can use. Repeat --uses for each one                                                                              |
| `--implements <entry>`   | name an interface or API the agent implements. Repeat --implements for each one                                                                                  |
| `--tests <text>`         | describe what the tests must cover                                                                                                                               |
| `--test-uses <entry>`    | name a dependency that only the tests use. Repeat --test-uses for each one                                                                                       |
| `--mocks <agent>`        | name an agent to mock in the tests. Repeat --mocks for each agent                                                                                                |
| `--copyright <text>`     | add a copyright notice                                                                                                                                           |
| `--license <expression>` | set the license for the source                                                                                                                                   |
| `--source <markdown>`    | pass the full .cern.md text as one argument. Omit the other source fields                                                                                        |
| `--save-package <file>`  | if you use --instructions or --source, save the package to a new .cern file                                                                                      |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default                                                                    |

## `cernanto registry`

manage your registry login, tokens, namespaces and packages

```text
cernanto registry [command]
```

### `cernanto registry login`

sign in to the registry with GitHub and save the token in ~/.cernanto

```text
cernanto registry login [options]
```

| Option          | What it does                                                               |
| --------------- | -------------------------------------------------------------------------- |
| `--token-stdin` | read a registry token from standard input for CI without opening a browser |

### `cernanto registry logout`

remove the saved registry login

```text
cernanto registry logout
```

### `cernanto registry whoami`

show which account you're signed in to on the registry

```text
cernanto registry whoami
```

### `cernanto registry publish`

upload a package and submit it to the registry gate for publication

```text
cernanto registry publish <agent-id@version-or-file> [options]
```

| Argument                   | What it is                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `agent-id@version-or-file` | a workspace agent with the version to publish (acme/greeter@0.0.1) or a .cern package file |

| Option               | What it does                                                |
| -------------------- | ----------------------------------------------------------- |
| `--publisher <name>` | publisher name to include in the published package          |
| `--unverified`       | allow publication of a package without a verification stamp |

### `cernanto registry yank`

mark a version as yanked so installers skip it. The registry keeps the package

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

deprecate a package and show this message during deployment

```text
cernanto registry deprecate <name> <message...>
```

| Argument  | What it is                        |
| --------- | --------------------------------- |
| `name`    | a package name                    |
| `message` | what installers should do instead |

### `cernanto registry token`

manage registry tokens for publishing from CI

```text
cernanto registry token [command]
```

#### `cernanto registry token create`

create a scoped token and display it once

```text
cernanto registry token create <name> [options]
```

| Argument | What it is            |
| -------- | --------------------- |
| `name`   | a label for the token |

| Option                       | What it does                           |
| ---------------------------- | -------------------------------------- |
| `--namespace <namespace...>` | restrict the token to these namespaces |
| `--days <days>`              | expiry in days                         |

#### `cernanto registry token list`

list your registry tokens

```text
cernanto registry token list
```

#### `cernanto registry token revoke`

revoke a token immediately

```text
cernanto registry token revoke <token-id>
```

| Argument   | What it is                                 |
| ---------- | ------------------------------------------ |
| `token-id` | token ID from cernanto registry token list |

### `cernanto registry namespace`

manage registry namespaces and their members. A namespace is the first part of a package name

```text
cernanto registry namespace [command]
```

#### `cernanto registry namespace claim`

claim an available namespace on a first-come, first-served basis

```text
cernanto registry namespace claim <namespace>
```

| Argument    | What it is                                    |
| ----------- | --------------------------------------------- |
| `namespace` | one lowercase name with hyphens between words |

#### `cernanto registry namespace list`

list the namespaces you belong to

```text
cernanto registry namespace list
```

#### `cernanto registry namespace add`

add a member, even before they sign in for the first time

```text
cernanto registry namespace add <namespace> <login> [options]
```

| Argument    | What it is      |
| ----------- | --------------- |
| `namespace` | the namespace   |
| `login`     | GitHub username |

| Option          | What it does                                |
| --------------- | ------------------------------------------- |
| `--role <role>` | owner or publisher (default: `"publisher"`) |

#### `cernanto registry namespace remove`

remove a member

```text
cernanto registry namespace remove <namespace> <login>
```

| Argument    | What it is      |
| ----------- | --------------- |
| `namespace` | the namespace   |
| `login`     | GitHub username |

### `cernanto registry get`

download a registry package or folder into this workspace, including the source, package and files the source uses

```text
cernanto registry get <name-or-folder>
```

| Argument         | What it is                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `name-or-folder` | a registry package by name or name@version, or a folder such as examples/ or examples/@<version> |

## `cernanto cancel`

ask the running call to stop at its next runtime operation

```text
cernanto cancel <call-id>
```

| Argument  | What it is |
| --------- | ---------- |
| `call-id` |            |

## `cernanto cluster`

manage hosts and releases on a plane with several servers

```text
cernanto cluster [command]
```

### `cernanto cluster hosts`

list each host's status, CPU, memory and release

```text
cernanto cluster hosts [options]
```

| Option                  | What it does        |
| ----------------------- | ------------------- |
| `-o, --output <format>` | table or json       |
| `--no-headers`          | omit the header row |

### `cernanto cluster upgrade`

upgrade to the specified release, one host at a time

```text
cernanto cluster upgrade <release>
```

| Argument  | What it is |
| --------- | ---------- |
| `release` |            |

### `cernanto cluster drain`

drain a host by moving its agent copies to other hosts

```text
cernanto cluster drain <host>
```

| Argument | What it is |
| -------- | ---------- |
| `host`   |            |

## `cernanto namespace`

list namespaces on the plane, create a namespace or delete one and all its contents

```text
cernanto namespace [command] [options]
```

| Option                  | What it does  |
| ----------------------- | ------------- |
| `-o, --output <format>` | table or json |

### `cernanto namespace create`

create a namespace

```text
cernanto namespace create <name>
```

| Argument | What it is                                                                      |
| -------- | ------------------------------------------------------------------------------- |
| `name`   | lowercase letters and digits, with single hyphens inside, 63 characters at most |

### `cernanto namespace delete`

delete the namespace and all its agents, notebooks, workspace files, settings and logins

```text
cernanto namespace delete <name>
```

| Argument | What it is              |
| -------- | ----------------------- |
| `name`   | the namespace to delete |

## `cernanto notebook`

manage notebooks in this namespace. Each notebook is a Markdown file with runnable commands

```text
cernanto notebook [command]
```

### `cernanto notebook ls`

list notebooks in this namespace. In the default namespace, show release notebooks first

```text
cernanto notebook ls [options]
```

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-o, --output <format>`  | table or json                                                                                 |
| `--no-headers`           | omit the header row                                                                           |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto notebook get`

save the notebook as notebooks/<name>.md in this workspace and print its revision

```text
cernanto notebook get <name> [options]
```

| Argument | What it is          |
| -------- | ------------------- |
| `name`   | the notebook's name |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--release`              | get the release version even if the namespace has a notebook with the same name               |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto notebook put`

save Markdown as a new notebook or use --over to update one. A URL imports one notebook under its filename

```text
cernanto notebook put <target> [options]
```

| Argument | What it is                                                                              |
| -------- | --------------------------------------------------------------------------------------- |
| `target` | a notebook Markdown file, a folder of notebooks, or a public HTTP or HTTPS Markdown URL |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `--over <revision>`      | replace the notebook only if its revision matches the one printed by `get`                    |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

### `cernanto notebook rm`

delete a notebook from the namespace. This does not undo commands you ran

```text
cernanto notebook rm <name> [options]
```

| Argument | What it is          |
| -------- | ------------------- |
| `name`   | the notebook's name |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

## `cernanto completion`

print a shell completion script. For zsh, run eval "$(cernanto completion zsh)"

```text
cernanto completion <target> [options]
```

| Argument | What it is                                                                            |
| -------- | ------------------------------------------------------------------------------------- |
| `target` | use zsh or bash for a shell script. Use interfaces to list agent IDs for --implements |

| Option                   | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `-n, --namespace <name>` | use this namespace for the command. Defaults to the context's namespace or, if unset, default |

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
