# The web UI

[Documentation](README.md) · [Project README](../README.md)

Every plane serves a web UI at its gateway's address: the plane's own screen, in a browser. It lists the agents, shows each call as a conversation, calls a function from a form, and shows an agent's source, contract and compiled code beside its settings. Everything it does is something the `cernanto` command does, so each part below names the command beside it.

## Open it

A plane runs on this machine first: the [Quickstart](../README.md#quickstart) installs Cernanto and starts one. Then one command opens that plane's UI in your default browser:

```bash
cernanto ui
```

`cernanto dev` prints the same address once the plane is up:

```text
the local plane is up: http://127.0.0.1:7434
open its UI in a browser: http://127.0.0.1:7434/ (or: cernanto ui)
park it with: cernanto dev down
```

The UI shows what the plane runs. After the [Quickstart](../README.md#quickstart) that is the examples you deployed. Select `examples/basics/counter` in the list of agents: the call you made is there, read as a conversation. Send it `next` again from the box at the foot of that conversation: press **Next**, and read the reply under it. A plane on another machine is reached as [On a server](#on-a-server) says.

The UI opens where you left it. The first time that is the list of agents, on the agent called last. After that it is the screen you were on, the Map, the Overview or Git among them, and on the Agents screen the agent you had open.

## A plane with no agent yet

Open the UI before you deploy anything, and it offers three steps to a first reply:

1. **Install an example.** Press **Install the counter**. The plane installs `examples/basics/counter` from the registry as it is: nothing is compiled, and no model is asked.
2. **Send it your first call**, from the box at the foot of its conversation. The counter has one function, `next`, which takes nothing: press **Next**.
3. **Read its reply.** The first answer is `1`. Press again and it is `2`.

The Map of such a plane is empty, and its one line leads to the same three steps.

![The first steps on a plane that holds none of your agents](pictures/cernanto-ui-first-steps-light.webp)

Any published agent is installed the same way: press **+**, choose **From the registry**, type its name, such as `examples/workflows/helpdesk`, and press **Install**. An agent installed this way runs as it was published, and the plane keeps it apart from the same agent deployed from a folder: read [Adding an agent](#adding-an-agent) before you deploy an example from a clone that you installed here.

## An agent's tabs

Under each agent's id the list says what the agent does, the first sentence of its source, and then its kind and its state. Choose an agent in the list. Its screen has six tabs, each beside the command that does the same:

| Tab      | What it shows                                                       | The command                                           |
| -------- | ------------------------------------------------------------------- | ----------------------------------------------------- |
| Trace    | A call as a conversation, and the box that calls a function         | `cernanto trace`, `cernanto call`                     |
| Calls    | The recent calls                                                    | `cernanto calls`                                      |
| Source   | The source the agent was compiled from, read and edited, and Deploy | `cernanto source`, `cernanto deploy`                  |
| Settings | Config, Auth and Traces                                             | `cernanto config`, `cernanto auth`, `cernanto traces` |
| Contract | What the agent does, and how to call each function                  | `cernanto contract`                                   |
| Compiled | The code and the tests the compile wrote                            | `cernanto compiled`, `cernanto tests`                 |

The Trace and Calls tabs show an agent's debug lines while its traces stand at debug, and where its traces are off they say so, with the way to Settings. The menu at the agent's head acts on the agent as a whole: Restart for a service or a job and Run for a worker (`cernanto restart`), Deploy again, the two exports below, and Delete (`cernanto delete`).

![The Source tab of the helpdesk: its labels and its text](pictures/cernanto-ui-source-light.webp)

## Adding an agent

The **+** button has five ways. Each gives the agent one of two standings on the plane:

| The way                   | What it does                                                          | The agent's standing                              |
| ------------------------- | --------------------------------------------------------------------- | ------------------------------------------------- |
| New agent                 | Opens a draft in the editor, to write and deploy                      | Deployed from a source, which lives on the plane  |
| From the registry         | Installs a published agent as it is, with what it needs               | Installed                                         |
| From .cern.md files       | Each source becomes a draft of a new agent, to deploy                 | Deployed from a source, once you deploy the draft |
| From .cern packages       | A compiled package runs as it is: nothing is compiled                 | Installed                                         |
| With the coding assistant | Opens [the coding assistant](#the-coding-assistant): say what it does | Deployed from a source, which lives on the plane  |

An installed agent runs as it was published: you read it, call it and watch it. An agent deployed from a source is yours to change. The two are two standings of one id, and a plane holds one of them. To take the other road with the same id, remove the agent first, from its menu or with `cernanto delete <id>`: the delete removes the agent with what it remembers and its traces, so the other road starts it fresh. The files of a published agent are got with nothing removed: `cernanto registry get <name>` brings them into a folder of yours.

## Writing an agent here

**New agent** opens a draft: its id, its kind, what it works with and, in English, what it does. What it works with is added in one field, kind by kind: the agents of the plane and of the registry are listed, an MCP server is searched for in the MCP Registry, an OpenAPI document in Jentic's directory of public ones and a package on npm, and an address, a command or a path is taken as typed. Each thing found stands with the picture of its own site or of whoever publishes it, where the plane finds one. A draft is this browser's alone until it is deployed: nothing of it is on the plane, and another browser does not have it. **Deploy**, under the draft, compiles it with the plane's coding assistant, tests it and ships it, and the compile's log runs under the source. The arrow beside Deploy holds the command's other ways to deploy (`--no-verify`, `cernanto compile`, `--recompile`, `--new-contract`, `--fail-fast`) and **Dry run** (`--dry-run`), which says what a deploy would do: nothing is written, verified or shipped. One thing it does all the same: an agent the source uses that this plane does not run is installed from the registry first. On a deployed agent, **Diff** shows the draft against the deployed source, line by line. **Discard changes** takes the source back to the deployed one, and **Put back** takes that back in its turn, until the source is changed again or left. **Discard the draft**, of a new agent, makes it gone. While an agent has a draft its head says **Draft** on every tab, and its Trace tab says over the box that calls run the deployed version: the agent goes on serving what was deployed until the draft is.

A source deployed from here lives on the plane and in no repository. To keep it in git, take it to a folder:

- `cernanto source <id> --to <folder>` writes the source at the path its id names, with every file it names, so the folder reads as a workspace. It lays no package, so the next deploy from that folder compiles the agent.
- **Export source**, in the agent's menu, saves one file, `<name>.cern.md`. The files the source names are not in it.
- **Export package**, in the same menu, saves `<name>.cern`: the compiled package as it runs.
- **Export**, in the plane's Settings, saves one archive of every source of your agents, each at the path its id names. A source that names files is not whole without them.

Once a source is in a folder, change it there and deploy from there. The plane does not record where a source is kept, so keep one place for it.

A namespace that is [connected to a repository](#git) needs no folder: a commit takes each agent as it runs, its source, the files it names and its package, and pushes it.

![A new agent's draft and the bar that deploys it](pictures/cernanto-ui-new-agent-light.webp)

## The Map

**Map**, the first button of the rail, draws one namespace on one screen. Every agent is a block. A line runs from each agent down to each agent it uses, and from each interface down to the agents that implement it. Everything else a source names, an MCP server, an OpenAPI document, an npm package, a file or a platform agent, is a circle under its agent, with the logo of its own site or of whoever publishes it where the plane finds one. Nothing is placed by hand: the same agents and lines always make the same picture.

![The Map of a namespace with five agents: the helpdesk's bot, the helpdesk, the chat interface and its two implementors, with the call the bot holds painted on its lines](pictures/cernanto-ui-map-light.webp)

The calls of the namespace paint the lines as they happen. A click on a block or on a line opens it in the column at the right: an agent with what it does and its newest calls, a line with the calls on it and the contract of what is used. What a source uses is changed on the picture: a line pulled from one block onto another is a draft of a `Uses:` line, and **Deploy n drafts** sends every draft that can go as one deploy, as `cernanto deploy` of several agents does. A large namespace is narrowed by the filters and by the **Prefix** card.

[The Map](write/THE-MAP.md) is its guide: making a system on it, watching it run and reading a large namespace, with every rule of the screen.

The agent's menu gains **Duplicate** on every screen: a new draft with the same source and the files it names, under the first free id. The page of every namespace has no Map, since no id reaches another namespace.

## The coding assistant

The **Coding assistant** button, at the right of the top bar on every screen, opens a pane at the right: a conversation with the plane's coding assistant, the one that compiles here. Write what you want of the plane's agents in plain words: a new agent, a change to one, why a call answered what it did, a failed deploy put right. It does the work by itself, with the `cernanto` command and the skill `cernanto skill` installs, as your own coding assistant does in a terminal. The pane starts closed, and `⌘.` (`Ctrl+.` on Windows and Linux) opens it from anywhere.

The pane shares its place with **Agent info**, how the open agent stands, whose button is beside it while an agent is open. The column shows one of the two or is closed: a press on the other button swaps them, and a press on the one that is open, or on the mark in the pane's head, closes it.

- **What a request is about** stands over the box: the agent on the screen, its tab, the call that is open, or the text selected in a source. So "why did it answer this?" needs no id. Take the line off where the request is about something else. **Ask the coding assistant**, in an agent's menu and a call's, and on a call, a compile or an agent that failed, opens the pane on that thing.
- **The box** takes a message, and text files with it: press **Attach** or drop them on the box, each up to 256 KB. Under Claude Code a `/` at its start lists the coding assistant's own commands and yours.
- **The row under the box** is the next message's: the model, the effort, and how a step is let through. `Auto`, where the pane starts, is the coding assistant's own check: it reads each step before the step runs and refuses what it judges risky, and nobody is asked. `Bypass permissions` checks nothing. Under Codex nothing checks a step and no model is listed: type a model's name, or leave the field empty for Codex's own.
- **The conversation** folds what it read and thought under one line that counts it, `Read 6 things`, and never folds what it did: every command stands with what it printed, a changed file with its lines added and taken and its **Diff**, a refused step with the reason. **All steps**, in the pane's menu, opens every group and shows every line as it was told. **Stop** cancels the turn; a deploy that was under way goes on in the plane, as from a terminal.
- **Where it works** is a folder of its own on the plane's machine, a working copy: it takes an agent's source from the plane, changes it there and deploys from there, so an agent made here lives on the plane as one written in the Source tab does. To have it work in a folder of yours, where your agents are under git, name the folder to the agent that holds the conversation: `cernanto config cernanto/ui/vibe folder=<path>`.

It acts with no approval, as the user the plane runs as: on your own machine that is you, with every file and every command you have. A delete is for good, a call acts on the world, and a text it reads, a trace or a web page, can steer it; `Auto` is a guard and no wall. A turn is a call of `cernanto/ui/vibe`, kept with that agent's traces, which the pane turns on the first time it opens: what you write and what a command prints are in them, so give a setting's value or a login in the agent's Settings tab, never in the box. Every turn is the coding assistant's work under the login the plane compiles with, and every deploy it starts is a compile, as from a terminal.

## The plane

**Overview** is the whole plane on one screen: the AI cost and the calls active now, what needs a person (a login an agent waits for, an agent that failed), and the agents in the table `cernanto ls` prints, sorted by any column.

![The Overview: the AI cost, the calls active now, and the agents in the table cernanto ls prints](pictures/cernanto-ui-overview-light.webp)

**Settings** holds what belongs to the plane and to no one agent: the plane's kind and your name for it, which stand at the top of every screen so that a call or a delete is not made on the wrong plane; the clock and the look; the coding assistant that compiles here and how it is credentialed; the operator tokens (`cernanto token`); every agent's config and accounts, a list each; the export of all sources; and links to your other planes.

## Namespaces

A plane holds its agents in [namespaces](NAMESPACES.md): one project stands on it as staging and as production, each copy under the same ids. The UI shows one namespace at a time, as a `cernanto` command acts in one. The namespace stands in the top bar beside the plane, and a press on it lists the others (`cernanto namespace`): your own, then `cernanto`, the platform's own agents, then **All namespaces**, and at the foot **New namespace** (`cernanto namespace create`).

Everything on the screen is of the namespace the bar names: the list, the Overview, an agent's settings and logins, a draft and its deploy, the coding assistant's conversation and the folder it works in. The namespace is part of the page's address, so a link opens the same place for a colleague, and a command the UI writes for a terminal carries `-n` with it. Until you make a namespace the bar says `default` and everything reads as it always did.

- **All namespaces** lists the whole plane, a part for each namespace (`cernanto ls -A`). An agent chosen there opens in its own namespace. That page reads and acts in no namespace: it has no coding assistant, which works in one namespace's own folder, and nothing is ever sent to `default` because the page named none.
- **An address that names no namespace of the plane**, a name mistyped or one removed since the address was kept, opens a page that says so and sends nothing; the bar's list leads on.
- **A platform agent** your agent called, such as the model agent in a conversation, opens in the namespace `cernanto`, and the browser's Back returns to where you were.
- **A namespace is deleted** from the bar's list while the page stands in it: **Delete** with its name, above **New namespace**, asks once, on a line of its own that says how many agents go with it, and the delete removes its agents, their settings and their logins, and then the name (`cernanto namespace delete`). `default` and `cernanto` stay on every plane. Disconnect the namespace's repository first, in Settings, where it has one.
- **The plane's kind** is kept for each namespace once you choose one in Settings, so production can ask before a call or a delete while staging does not.

## Git

A namespace can be kept in a git repository, and the screens here do what the `cernanto git` commands do: [Keep a namespace in git](run/GIT.md) has the whole of it. Git runs on the plane's machine, so the browser needs nothing.

The rail has a **Git** button, with the count of what is not committed, and the namespace's control in the top bar says the branch under the namespace's name and how many agents wait to be pulled.

**With no repository, the Git screen is where one is connected.** It starts as one field, the repository's address, and **Continue** has the plane look at the repository.

- **A repository that asks for a login** is said so there, with the ways its host offers: a sign-in through the browser, a token, or for an ssh address the plane's own key. The plane's card for the login stands under them. A login that the repository refuses is asked for again, in the repository's own words. **Stop** ends the wait.
- **Branch** lists the repository's own branches once the plane has read them, the repository's default chosen.
- **Keep in sync** makes the namespace a mirror of that branch: the plane deploys every new commit by itself, and nothing is committed from the namespace. Leave it unticked for a namespace you work in.
- **Clone** connects the namespace and deploys what the branch holds, with nothing compiled.

**Connected, the screen is a panel and a main area**, laid out as an editor's source control is. The panel has two tabs, **Changes** with the count of the agents that differ, and **History**.

- **Changes** lists what differs, in four groups. **Not committed** is what runs here and the repository does not hold. **To pull** is what the repository holds and the namespace does not run yet. **In both** is an agent changed here and in the repository: a pull leaves it as it runs, and then you say **Ours** or **Theirs**. **Not fit to land** is an agent whose commit holds no package for its source. A line has the sign of its change, new, changed or removed, the lines the change adds and removes, and its tick at the far right.
- **The main area shows every change at once**, a block for each agent with the diff of its source and the files it names that changed. A press on a line brings its block up. What waits to be pulled is shown before the pull is made, and an agent that is in both is shown from both sides.
- **At the foot of the panel**, always in sight, are the branch, the button beside it, the commit's message and the commit the namespace is at. The button is **Fetch**, which asks the repository what is new; where the repository's branch has moved on it reads **Pull**, with the count of the agents that wait. It reads Pull with no agent waiting too: an agent that is in both is settled only after a pull, and a commit that changed no agent still has to be pulled before the namespace can commit. An agent that left the repository is removed by the pull only where its `remove` is ticked on its line.
- **Commit** takes the agents that are shown and ticked, and no other, with your message, and pushes them at once. Command and Enter, or Ctrl and Enter, commits from the message box. The arrow beside the button commits to a new branch. The first commit asks for the name and the email that the commits carry.
- **Deploy**, under Not fit to land, compiles those agents from the source their commit holds, once a pull has left them as they are. It is the one press of the screen that compiles.
- **History** draws the commits with their branches and tags, and names the namespaces of the plane that are level with each. It opens on the newest commit, and a commit shows what it changed, each agent with its diff. A commit's menu switches the namespace to it, or restores one agent's version from it.
- **The branch**, at the foot of the panel, lists the branches and the tags. Choosing one shows the plan of the switch before anything changes. **New branch** puts the namespace on a branch of its own, and **Merge a branch** takes another branch into this one.

**Settings** has a part named **Repository** for a connected namespace: the repository, the branch and the commit, the name and the email that the commits carry, the login with **Log in again**, how the namespace is kept in sync with the webhook's address, and **Disconnect**. Every agent goes on running after a disconnect.

An agent says where it stands on its own page too. In the list, one that the repository does not hold as it runs says `not committed` on its line. The strip over its Source tab says `level with` the commit, `not committed`, `to pull`, or `changed here and in the repository`. **History**, in the agent's menu, lists the commits that changed it.

On **All namespaces** the screen is one table: each namespace that has a repository, with its branch, its commit, and what waits.

## A module's function

A module runs inside the agents that use it, so its send box has **In** before the function: `by itself`, or one of the tasks, services and jobs that use it. The first call by itself starts the module as one service, listed as `<module>-standalone`, and the module's menu deletes it. [A module and its user](WRITING-AGENTS.md#a-module-and-its-user) has the rules.

## On a server

Every server's gateway serves the UI. The UI sends no token, so it works for a request made on the server itself: from your machine, open a tunnel to a server's own address, `ssh -o ExitOnForwardFailure=yes -L 7435:127.0.0.1:7434 <server>`, then `http://127.0.0.1:7435/` in your browser. The tunnel takes a local port of its own, since 7434 is the port of a plane on your own machine, and with that option `ssh` stops when it cannot take the port: the screen you open is the server's and never your own plane's. Reached any other way, it shows one screen that says it serves the machine the plane runs on. [Reaching the gateway from outside](RUNNING-A-PLANE.md#reaching-the-gateway-from-outside) has the rules.

## What the browser asks outside the plane

Four reads, each of a public list and with nothing of the plane in it: the Cernanto registry's packages, at `packages.cernanto.com`, for **From the registry** and for the agents a source can name; npm's registry, for the package search in a source's grants, with what was typed there; the MCP Registry, at `registry.modelcontextprotocol.io`, for the search of a server in the same field, with what was typed there; and the list of public OpenAPI documents in Jentic's directory, one file on GitHub at `raw.githubusercontent.com`, read whole and searched in the browser, so nothing typed goes with it. Everything else the UI asks, it asks of the plane it was served by.

The plane asks outside for one thing of its own: the picture that stands for an npm package, an MCP server or an OpenAPI document, wherever a source names one or a search finds one. It looks the package up by its name in npm's registry or in PyPI, and asks for a picture by the name of a site or of whoever publishes the package: of GitHub, of deps.dev, of the icons Google and DuckDuckGo keep by a site's name, and of the site itself. What it finds it keeps, so a thing is looked up once. Nothing of your agents, their calls or their settings goes with it. The name of what a source uses does.

## Where it ends

The UI is a console for one plane, on that plane's machine. A draft is one browser's. A source deployed from here is on the plane until you take it to a folder or commit it from a namespace that has a repository. For a team, git stays the place where agents are written, reviewed and kept. There are two roads to it: a folder in git with `cernanto deploy` from it, which [Writing agents](WRITING-AGENTS.md) has, and [a namespace kept in git](run/GIT.md), where a commit takes what runs and production follows a branch.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
