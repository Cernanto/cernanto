# The web UI

[Documentation](README.md) · [Project README](../README.md)

You can do all your work from an IDE and the CLI. When you want to see an agent run, open the web UI that the runtime serves. A call you made in the terminal is already there.

- In [Agents](#an-agents-tabs), choose a function, fill in the fields and read its reply in Trace. The Source tab is an editor for the English you’d keep in a `.cern.md` file.
- On [the Map](#the-map), see who calls whom, follow a call while it runs or draw a connection to edit an agent’s dependencies.
- In [Notebooks](#notebooks), run a sequence of calls, change an input and save the steps for the next person.

## Open it

A plane runs on this machine first: the [Quickstart](../README.md#quickstart) installs Cernanto and starts one. Then one command opens that plane's UI in your default browser:

```bash
cernanto ui
```

The gateway address printed by `cernanto dev` also opens the UI. The first successful start lists the terminal commands and `cernanto ui`. Later starts show the address in a shorter summary.

```text
Cernanto <version> is ready.
Gateway    http://127.0.0.1:7434
Assistant  Claude Code (verified)
```

If you followed the terminal [Quickstart](../README.md#quickstart), select `examples/basics/counter` in the list of agents. The call you made is there, read as a conversation. Press **Next** at the foot of that conversation and read the reply under it. [On a server](#on-a-server) covers a plane on another machine.

The UI opens where you left it. The first time that is the list of agents, on the agent called last, or the **Welcome** notebook on a plane that holds no agent of yours. After that it is the screen you were on, the Map, the Overview or Git among them, and on the Agents screen the agent you had open.

## A plane with no agent yet

Open the UI before you deploy anything, and it opens on the **Welcome** notebook, which shows a first agent working in five steps. Each step is a cell that holds one command. Press `Shift Enter` to go down the page: each press runs the command it reaches.

1. **Install an example.** `cernanto deploy examples/basics/counter` installs the counter from the registry as it is: nothing is compiled, and no model is asked.
2. **Read its source.** `cernanto source examples/basics/counter` shows it: three sentences of English are the whole agent.
3. **Call it.** `cernanto call examples/basics/counter next` answers `1`, and `2` when the cell is run again. The answer stands under the cell, drawn as a conversation.
4. **See its compiled code.** `cernanto compiled examples/basics/counter` shows the code that was written from the three sentences.
5. **See its tests.** `cernanto tests examples/basics/counter` shows the tests that ran against the running agent before it was published.

[Welcome](../agents/notebooks/index.md) links to [a crash and recovery](../agents/notebooks/counter.md#crash-the-counter) and [a mailbox waiting for an invoice](../agents/notebooks/sandbox.md). With a coding assistant connected, try the optional edit. Duplicate the counter, change its starting number to 100 and deploy the copy from the Source tab. Compare the two counters in **Trace**.

![Welcome on a fresh installation, with the first command ready to run](pictures/cernanto-ui-first-steps-light.webp)

If you’ve already deployed an agent, select **default** at the top, then **Notebooks → Welcome**. For a longer exercise, [choose a lesson or a business case](write/NOTEBOOKS.md#choose-a-notebook).

Any published agent is installed the same way: press **+**, choose **From registry**, type its name, such as `examples/workflows/helpdesk`, and press **Install**. An agent installed this way runs as it was published, and the plane keeps it apart from the same agent deployed from a folder: read [Adding an agent](#adding-an-agent) before you deploy an example from a clone that you installed here.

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

Use **+** on the Agents screen to add an agent.

| Choice                | What happens                                                         |
| --------------------- | -------------------------------------------------------------------- |
| New agent             | Start an editable draft.                                             |
| From registry         | Find and install a published agent with its dependencies.            |
| Import agent…         | Upload files or enter a public file URL.                             |
| With coding assistant | Describe the agent to the [coding assistant](#the-coding-assistant). |

In **Import agent…** choose **Upload files** to browse or drop one or more
files, or **From URL** for a public link. The same choices appear under
**Notebooks → + → Import notebook…**. A GitHub file page works directly.

- A `.cern.md` file opens as an editable source after review. Choose a prefix if
  needed and supply any missing files before deploying.
- A `.cern` package is staged for review. Check the agent ID, version and
  origin before choosing **Install agent**. Install only code you trust.
  Cancelling leaves the running agents alone.
- A notebook is a single Markdown file. [Import a notebook](write/NOTEBOOKS.md#import-a-notebook)
  to open a draft without running its cells.

The platform fetches URLs without sending cookies or authorization.
Use HTTPS for compiled packages. Markdown also supports HTTP. Downloads
are limited to 64 MiB and 30 seconds. For a private repository or an
entire collection, use a Git connection.

You can also run these commands in a terminal. Replace the example
addresses with files you trust.

```sh
cernanto deploy https://example.org/greeting.cern.md
cernanto deploy https://example.org/greeting.cern
cernanto notebook put https://example.org/walkthrough.md
```

An explicit CLI deploy compiles the source using the filename as the ID
or installs the exact staged package under its manifest ID. A deploy with
only URL targets reads no local workspace inputs and writes no local
files. It refuses to replace an existing local source.

An installed agent runs as it was published: you read it, call it and watch it. An agent deployed from a source is yours to change. The two are two standings of one id, and a plane holds one of them. To take the other road with the same id, remove the agent first, from its menu or with `cernanto delete <id>`: the delete removes the agent with what it remembers and its traces, so the other road starts it fresh. The files of a published agent are got with nothing removed: `cernanto registry get <name>` brings them into a folder of yours.

## Writing an agent here

**New agent** opens a draft: its id, its kind, what it works with and, in English, what it does. What it works with is added in one field, kind by kind: the agents of the plane and of the registry are listed, an MCP server is searched for in the MCP Registry, an OpenAPI document in Jentic's directory of public ones and a package on npm, and an address, a command or a path is taken as typed. Each thing found stands with the picture of its own site or of whoever publishes it, where the plane finds one. A draft is this browser's until it is deployed, and another browser does not have it: it goes to the plane only in a message to [the coding assistant](#the-coding-assistant), which works on it in its folder. **Deploy**, under the draft, compiles it with the plane's coding assistant, tests it and ships it, and the compile's log runs under the source. The arrow beside Deploy holds the command's other ways to deploy (`--no-verify`, `cernanto compile`, `--recompile`, `--new-contract`, `--fail-fast`). On a deployed agent, **Diff** shows the draft against the deployed source, line by line. **Discard changes** takes the source back to the deployed one, and **Put back** takes that back in its turn, until the source is changed again or left. **Discard the draft**, of a new agent, makes it gone. While an agent has a draft its head says **Draft** on every tab, and its Trace tab says over the box that calls run the deployed version: the agent goes on serving what was deployed until the draft is.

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

## Notebooks

When you run an investigation, watch the assistant's updates under the running cell. A provider may keep its reasoning private. Use the loop's **Trace** tab or run its trace cell to revisit the lookups. A compiled desk's trace shows where it asked for research. Open that child call to inspect the investigation. [When to use a loop agent](write/LOOP-AGENTS.md)

Choose **Notebooks** in the rail under Agents. Open [Welcome](../agents/notebooks/index.md) and run through **Call it**. The number appears under the command. Press **Next** again and watch it change. Opening a notebook runs nothing.

![Welcome shows the English that defines the counter and the first call that returns 1](pictures/cernanto-ui-notebook-welcome-light.webp)

To investigate an answer, open the agent in **Agents → Trace** in the same namespace. Select the call by its time and inputs. Use Back to return to the notebook and change the input. On the Map, select the agent to see what else it can call. [Try the sequence with the helpdesk](write/NOTEBOOKS.md#debug-an-answer).

On your first visit to **Notebooks** in a namespace, the first notebook opens. If the collection has a [root index](write/NOTEBOOKS.md#the-file) at `notebooks/index.md`, it appears first with an orange home icon and a black **INDEX** badge. When you return, the notebook you left open reopens. A direct link always opens the notebook it names.

- **A cell is a command**, the line you would type in a terminal: `cernanto call examples/basics/counter next`. The page runs it itself, by what the UI's other screens already do, in the namespace the page stands in. A cell shows what it asked for in two versions. The drawn one is the view the agent's own screen has for that thing: a call as its conversation, as the Trace tab draws one, a source as the Source tab's parts, a contract as its functions, a setting as a line. The raw one is the text behind it, a call's answer as JSON or the source's own file, folded under the drawn one behind **Raw**. A package's code is its own raw text and is shown once. Where the notebook says what a command should show, **Should show** stands under the conversation.
- **The sheet**: one cell is selected, with a bar at its left, and the marks above the sheet act on it: save, add a cell, cut, copy, paste, run (the orange one), stop, clear the results, run all, and the cell's kind, a command or a text. The selected cell has six marks of its own at its right: duplicate, move up, move down, insert above, insert below, delete. A command has its number at its left, `[ ]:` before it ran, `[*]:` while it runs and then its number in the run, and what it answered stands under it beside the same number, at its full height, with how the cell ended, when it ran and how long that took. A press at the left of a long output folds it into a box that scrolls, and a second press opens it again.
- **The keys** are a notebook's. `Shift Enter` runs the cell and goes to the next, `Cmd Enter` (`Ctrl Enter`) runs it in place, and `Alt Enter` runs it and opens a new cell under it. `Enter` opens the cell to type in and `Escape` leaves it. With no text being typed, the arrows move the selection, `A` and `B` open a new cell above or below, `D` twice deletes the cell, `Z` undoes and `Shift Z` does again, `X`, `C` and `V` cut, copy and paste a cell, `M` and `Y` make it a text or a command, `Ctrl Shift` with an arrow moves it, and `Cmd S` (`Ctrl S`) saves.
- **The commands it runs** are `deploy`, `call`, `crash`, `trace`, `source`, `contract`, `compiled`, `tests`, `config` and `git clone`. A `deploy` cell leaves a running agent alone and installs a missing one from the registry. A `crash` cell ends a process without warning and shows when a replacement is ready on the same version. Try it in **The counter**. Lines outside the CLI are text, and an unsupported command says why.
- **Run all** asks once before starting at the top. It pauses at a waiting call, a cell that needs your account, a change to a platform agent, a clone, a crash or a failure. Run a crash cell yourself or choose **Pass it and go on** to skip it.
- **A call that waits** stays open while the cells after it run, and its answer shows where the notebook says it is due.
- **Stop** asks a running call to cancel. A reload keeps how each cell ended and reads a call's answer again from the plane; it sends nothing again. A request whose outcome was not seen says so, and is yours to settle: look at the agent, then run it again or count it as made.
- **File arguments** use the paperclip on an empty call field. Choose **Upload file** to store a shared workspace file beside the Markdown or **From URL** to reference a public HTTP or HTTPS file. Previews start expanded across the cell. Click the filename or its chevron to collapse or reopen a preview. PDF pages scroll with the notebook. The × removes only the reference. Import and export use Markdown alone.
- **A link in the text** is blue, with a line under it when the pointer is over it. It leads to an agent's page or one of its tabs, to the Map with an agent chosen, to another notebook, to a heading, to a part of Settings, to a file of the notebook, or to a site, which opens in a new tab. One that leads into the UI opens in the namespace the page stands in, and Back returns to the notebook with what its cells showed. An address that leads nowhere has dots under it and is not followed.
- **Editing**: a click on a command opens it, and the field offers what can come next as you type: the commands, then the namespace's agents, an agent's functions, a function's arguments. A call cell uses the [same form as Trace](#a-file-in-the-send-box). Required and populated arguments appear under the command. **More arguments** reveals the remaining optional fields. Editing a field updates the command. File arguments also appear for calls that use `--from`. A text cell opens at a double click, as markdown, and `Shift Enter` draws it again. Running the last cell opens a new one under it, and a line under the sheet adds one too. What a cell showed goes with the cell when it is moved, and stays when a cell is added or taken out beside it. An edit is a draft in this browser until **Save**, and the notebook is marked **Draft** until then, as an agent is. A notebook that came with Cernanto stays as it is: your edit of it is saved as a copy in the namespace. The plus at the top of the list creates a notebook or imports Markdown from files or a public URL.
- **Clear the results**, the round arrow above the sheet, stops what still runs and clears what the cells show; it undoes nothing that was done, and the agents keep their memory.

A notebook belongs to the namespace it was saved in: the list shows that namespace's own, and in `default` the ones that came with Cernanto before them. A copy saved under the name of one of those stands in its place, and the original is back once the copy is removed. A namespace that is kept in a git repository keeps its notebooks there too, and a cell of a notebook can bring a whole repository into a namespace of its own (`cernanto git clone <address> -n <namespace>`). What a cell did is kept by this browser, and the calls themselves are on the agents' own screens, as every call is. From a terminal: `cernanto notebook ls`, `get`, `put` and `rm`. [Write your own notebook](write/NOTEBOOKS.md#reproduce-a-bug) to share a case with another person.

## The coding assistant

Each turn sends a saved session ID only to the coding assistant that
issued it. Switching assistants starts a fresh session on the next turn.
A conversation saved without an assistant identifier also starts fresh
on first use.

The **Coding assistant** button, at the right of the top bar on every screen, opens a pane at the right: a conversation with the plane's coding assistant, the one that compiles here. Write what you want of the plane's agents in plain words: a new agent, a change to one, why a call answered what it did, a failed deploy put right. It does the work by itself, with the `cernanto` command and the skill `cernanto skill` installs, as your own coding assistant does in a terminal. The pane starts closed, and `⌘.` (`Ctrl+.` on Windows and Linux) opens it from anywhere.

The pane shares its place with **Agent info**, whose button is beside it while an agent is open. Press either button to switch panes. Press the active button again or the mark in the pane's head to close it.

Under **Address**, copy the agent's [MCP or API address](write/MCP-AND-API.md). Choose **Connect to…** under the MCP address for [setup steps for your client](write/CONNECT-MCP.md). The Map's **Namespace** panel offers the same actions for every agent in the namespace together.

- **What a request is about** stands over the box: the agent on the screen, its tab, the call that is open, or the text selected in a source. So "why did it answer this?" needs no id. Take the line off where the request is about something else. **Ask the coding assistant**, in an agent's menu and a call's, and on a call, a compile or an agent that failed, opens the pane on that thing.
- **The box** takes a message, and text files with it: press **Attach** or drop them on the box, each up to 256 KB. Under Claude Code and a model API a `/` at its start lists the coding assistant's own commands and yours; Codex, Antigravity and Grok Build list none.
- **The row under the box** is the next message's: the model, the effort, and how a step is let through. `Auto`, where the pane starts, is the coding assistant's own check: it reads each step before the step runs and refuses what it judges risky, and nobody is asked. `Bypass permissions` requests unattended approval and runs only when you choose it. A model API starts at the model set in **Settings**. In `Auto` it refuses a step that would wait for a person. In bypass mode it approves ordinary prompts once and still respects explicit denials and mandatory checks. Under Antigravity and Grok Build, `Auto` is the tool's own check where your account has it and, where it does not, the tool refuses headless any step that would ask a person, so no step runs unchecked. Under Codex nothing checks a step and no model is listed: type a model's name, or leave the field empty for Codex's own. Each coding assistant keeps its own row, so a model chosen under one is never sent to another.
- **The conversation** folds what it read and thought under one line that counts it, `Read 6 things`, and never folds what it did: every command stands with what it printed, a changed file with its lines added and taken and its **Diff**, a refused step with the reason. **All steps**, in the pane's menu, opens every group and shows every line as it was told. **Stop** asks the turn to end, and it ends once its coding assistant has; a deploy that was under way goes on in the plane, as from a terminal. A turn that does not end can be left: its folder is kept as it lies, and the next message begins a new conversation.
- **Where it works** is a folder of its own on the plane's machine, one for each conversation: every agent of the namespace as it runs, with your drafts in their places, laid again before each message. It reads and changes the sources there, in place, and deploys from there. What it changed and did not deploy comes back as your drafts when the turn ends; a draft that you changed while it worked stays as you left it, and its version stands beside it on the Source tab, with **Diff** and **Take its version**. A draft whose agent was deployed again since it was made, and one the folder cannot hold, stays out of the folder, and the message says why. To have it work in a folder of yours, where your agents are under git, name the folder to the agent that holds the conversation: `cernanto config cernanto/ui/vibe folder=<path>`; the plane still receives your drafts with each message, and writes none of them into your folder.
- **A conversation is one window's**: a reload keeps it, a second window holds one of its own, and **New conversation** begins another.

It acts with no approval, as the user the plane runs as: on your own machine that is you, with every file and every command you have. A delete is for good, a call acts on the world, and a text it reads, a trace or a web page, can steer it; `Auto` is a guard and no wall. A turn is a call of `cernanto/ui/vibe`, kept with that agent's traces, which the pane turns on the first time it opens: what you write and what a command prints are in them, so give a setting's value or a login in the agent's Settings tab, never in the box. Every turn is the coding assistant's work under the login the plane compiles with, and every deploy it starts is a compile, as from a terminal.

## The plane

**Overview** is the whole plane on one screen: the AI cost and the calls active now, what needs a person (a login an agent waits for, an agent that failed), and the agents in the table `cernanto ls` prints, sorted by any column.

![The Overview: the AI cost, the calls active now, and the agents in the table cernanto ls prints](pictures/cernanto-ui-overview-light.webp)

**Settings** holds what belongs to the plane and to no one agent: the plane's kind and your name for it, which stand at the top of every screen so that a call or a delete is not made on the wrong plane; the clock and the look; the coding assistant that compiles here, on its sign-in or a key, or [a model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api) in its place; what answers decisions, the coding assistant or [a decision model](HOW-IT-WORKS.md#decision-models-jev-and-llms); the operator tokens (`cernanto token`); every agent's config and accounts, a list each; the export of all sources; and links to your other planes.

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
- **Notebooks** are a group of their own under the agents': each notebook of the namespace that is not committed, to pull or changed on both sides, with the diff of its text in the main area. One that is not committed has its tick, and a commit takes it with the agents. **Discard the change** in a line's menu writes the notebook again as the commit holds it.
- **Deploy**, under Not fit to land, compiles those agents from the source their commit holds, once a pull has left them as they are. It is the one press of the screen that compiles.
- **History** draws the commits with their branches and tags, and names the namespaces of the plane that are level with each. It opens on the newest commit, and a commit shows what it changed, each agent with its diff. A commit's menu switches the namespace to it, or restores one agent's version from it.
- **The branch**, at the foot of the panel, lists the branches and the tags. Choosing one shows the plan of the switch before anything changes. **New branch** puts the namespace on a branch of its own, and **Merge a branch** takes another branch into this one.

**Settings** has a part named **Repository** for a connected namespace: the repository, the branch and the commit, the name and the email that the commits carry, the login with **Log in again**, how the namespace is kept in sync with the webhook's address, and **Disconnect**. Every agent goes on running after a disconnect.

An agent says where it stands on its own page too. In the list, one that the repository does not hold as it runs says `not committed` on its line. The strip over its Source tab says `level with` the commit, `not committed`, `to pull`, or `changed here and in the repository`. **History**, in the agent's menu, lists the commits that changed it.

On **All namespaces** the screen is one table: each namespace that has a repository, with its branch, its commit, and what waits.

## A file in the send box

The Trace tab and notebook call cells share a form. It opens expanded. In Trace, the chevron beside the function description collapses the form. In a notebook, the chevron sits beside the editable command. Use the arrow beside the action button to choose a function. Fill in the fields or use **{}** to edit JSON. **Add item** adds a row to a list. Press **⌘ Enter** or **Ctrl Enter** to run the call.

On an empty field, click the paperclip and choose **Upload file** or **From URL**. You can also drop a file on the field. Attachment lists accept multiple files. The preview opens inline. Click the filename to collapse or reopen it. The × removes the reference. The [CLI](run/CLI.md#cernanto-call) uses `--file` and the field’s declared type to read text, JSON, bytes or an attachment.

Trace keeps uploads in memory for the current call. A notebook stores uploads beside its Markdown in the workspace. A public HTTP or HTTPS URL stays in the command and the plane reads it when the call runs. When a URL comes from an imported draft, choose **Load preview** to request it.

To reuse a recorded call in a terminal, open its actions menu and choose **Copy as cernanto call**. To edit it in Trace, choose **Load in send box**. If the trace omitted a value such as a large file, the form asks you to replace or remove it before sending.

## A module's function

A module runs inside the agents that use it, so its send box has **In** before the function: `by itself`, or one of the tasks, services and jobs that use it. The first call by itself starts the module as one service, listed as `<module>-standalone`, and the module's menu deletes it. [A module and its user](WRITING-AGENTS.md#a-module-and-its-user) has the rules.

## On a server

Every server serves the UI, at the root of the plane's address. The UI sends no token, so it works for a request made on the server itself: from your machine, open a tunnel to a server's own address, `ssh -o ExitOnForwardFailure=yes -L 7435:127.0.0.1:7434 <server>`, then `http://127.0.0.1:7435/` in your browser. The tunnel takes a local port of its own, since 7434 is the port of a plane on your own machine, and with that option `ssh` stops when it cannot take the port: the screen you open is the server's and never your own plane's. Reached any other way, it shows one screen that says it serves the machine the plane runs on. [Reaching the plane from outside](RUNNING-A-PLANE.md#reaching-the-plane-from-outside) has the rules.

## What the browser asks outside the plane

Four reads, each of a public list and with nothing of the plane in it: the Cernanto registry's packages, at `packages.cernanto.com`, for **From registry** and for the agents a source can name; npm's registry, for the package search in a source's grants, with what was typed there; the MCP Registry, at `registry.modelcontextprotocol.io`, for the search of a server in the same field, with what was typed there; and the list of public OpenAPI documents in Jentic's directory, one file on GitHub at `raw.githubusercontent.com`, read whole and searched in the browser, so nothing typed goes with it. Everything else the UI asks, it asks of the plane it was served by.

The plane asks outside for one thing of its own: the picture that stands for an npm package, an MCP server or an OpenAPI document, wherever a source names one or a search finds one. It looks the package up by its name in npm's registry or in PyPI, and asks for a picture by the name of a site or of whoever publishes the package: of GitHub, of deps.dev, of the icons Google and DuckDuckGo keep by a site's name, and of the site itself. What it finds it keeps, so a thing is looked up once. Nothing of your agents, their calls or their settings goes with it. The name of what a source uses does.

## Where it ends

The UI is a console for one plane, on that plane's machine. A draft is one browser's. A source deployed from here is on the plane until you take it to a folder or commit it from a namespace that has a repository. For a team, git stays the place where agents are written, reviewed and kept. There are two roads to it: a folder in git with `cernanto deploy` from it, which [Writing agents](WRITING-AGENTS.md) has, and [a namespace kept in git](run/GIT.md), where a commit takes what runs and production follows a branch.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
