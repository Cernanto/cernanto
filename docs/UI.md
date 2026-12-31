# The web UI

[Documentation](README.md) · [Project README](../README.md)

You can do all your work from an IDE and the CLI. When you want to see an agent run, open the web UI that the runtime serves. A call you made in the terminal is already there.

- In [Agents](#an-agents-tabs), choose a function, fill in the fields and read its reply in Trace. The Source tab is an editor for the English you’d keep in a `.cern.md` file.
- On [the Map](#the-map), see who calls whom, follow a call while it runs or draw a connection to edit an agent’s dependencies.
- In [Notebooks](#notebooks), run a sequence of calls, change an input and save the steps for the next person.

<a id="open-it"></a>

## Open the web UI

Follow the [Quickstart](../README.md#quickstart) to install Cernanto and start a local plane. Then run this command to open the UI in your default browser.

```bash
cernanto ui
```

The plane address printed by `cernanto dev` also opens the UI. The first successful start lists the terminal commands and `cernanto ui`. Later starts show the address in a shorter summary.

```text
Cernanto <version> is ready.
Gateway    http://127.0.0.1:7434
Assistant  Claude Code (verified)
```

If you followed the terminal [Quickstart](../README.md#quickstart), select `examples/basics/counter` in the list of agents. The call you made is there, read as a conversation. Press **Next** at the foot of that conversation and read the reply under it. [On a server](#on-a-server) covers a plane on another machine.

If you haven’t deployed an agent yet, your first visit opens the **Welcome** notebook. Otherwise, the UI opens the last agent you called. When you return, the browser remembers which screen you were using, including the Map, Overview or Git. If you were on the Agents screen, it reopens the same agent.

<a id="a-plane-with-no-agent-yet"></a>

## Before you deploy your first agent

On a first visit to an empty **default** namespace, [Welcome](../agents/notebooks/index.md) opens automatically. The browser remembers your screen and notebook for each namespace. A local runtime reset leaves those browser preferences intact.

1. **Start the counter.** Read its English program. The `Type: service` line lets it keep one count for everyone. Select the `deploy` command and press **Shift+Enter** to install the counter.
2. **Take two tickets.** Run both `next` calls. A fresh counter answers `1` and `2`.
3. **Crash the ticket machine.** Use a counter nobody else needs. Run `crash`, wait for the replacement process and call `next` again. If you left it at `2` and no one else called it, expect `3`.
4. **See what survived.** Run `ls` and find **Calls in**. The new process recovered the count from the calls in its journal.
5. **Look inside.** Read the contract of `next`. Then find `issued += 1` in the generated TypeScript.

Follow the **Continue** links to price a bakery order, check a supplier’s invoice, try a loop agent and recover a refund. After **6 · Connect to other services**, **7 · Choose your next project** lists the other lessons.

![Welcome on a fresh installation, with the first command ready to run](pictures/cernanto-ui-first-steps-light.webp)

If you’ve already deployed an agent, select **default** at the top, then **Notebooks → Welcome**. For a longer exercise, [choose a lesson or a business case](write/NOTEBOOKS.md#choose-a-notebook).

To install a published agent, press **+**, choose **From registry**, enter its name (for example, `examples/workflows/helpdesk`) and press **Install**. You can run the published version as it is. If you want to deploy a local copy with the same ID, read [Adding an agent](#adding-an-agent) first.

## An agent's tabs

The list shows each agent's ID, the first sentence of its source, its type and its current state. Select an agent to open its six tabs. The table shows the equivalent command for each tab.

| Tab      | What it shows                                                       | The command                                           |
| -------- | ------------------------------------------------------------------- | ----------------------------------------------------- |
| Trace    | A call as a conversation, and the box that calls a function         | `cernanto trace`, `cernanto call`                     |
| Calls    | The recent calls                                                    | `cernanto calls`                                      |
| Source   | The source the agent was compiled from, read and edited, and Deploy | `cernanto source`, `cernanto deploy`                  |
| Settings | Config, Auth and Traces                                             | `cernanto config`, `cernanto auth`, `cernanto traces` |
| Contract | What the agent does, and how to call each function                  | `cernanto contract`                                   |
| Compiled | The code and the tests the compile wrote                            | `cernanto compiled`, `cernanto tests`                 |

The Trace and Calls tabs show debug lines when debug tracing is enabled. If tracing is off, both tabs tell you how to turn it on in Settings. The menu at the top of the agent's page offers Restart for a service or job and Run for a worker (`cernanto restart`), along with Deploy again, the two export options below and Delete (`cernanto delete`).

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

You can read, call and monitor a registry agent as published. Deploying from source lets you change it. You can have only one of these versions under a given ID at a time.

To switch between them under the same ID, first remove the agent from its menu or run `cernanto delete <id>`. **Deleting the agent also removes its memory and traces.** The replacement starts fresh. If you just want to inspect the published files, `cernanto registry get <name>` copies them into a folder without deleting anything.

<a id="writing-an-agent-here"></a>

## Write an agent in the browser

Choose **New agent** to start a draft. Give the agent an ID, select its type and describe its job in English. Use the dependency field to choose agents from the plane or the registry. You can also search the MCP Registry for servers, Jentic's public directory for OpenAPI documents and npm for packages. You can enter an address, command or path directly. When available, the results include the site's or publisher's logo.

Until you deploy, the draft belongs to this browser. Other browsers can't see it. If you send the draft to [the coding assistant](#the-coding-assistant), it goes to the assistant's working folder on the plane.

Choose **Deploy** below the draft to compile it with the plane's coding assistant, run the tests and deploy the agent. The log appears below the source. The arrow next to Deploy offers other options (`--no-verify`, `cernanto compile`, `--recompile`, `--new-contract`, `--fail-fast`).

For an existing agent, **Diff** compares your draft with the deployed source line by line. **Discard changes** restores the deployed source. You can undo that with **Restore draft** until you edit the source again or leave it. For a new agent, **Discard the draft** removes the draft.

While you edit, **Draft** appears on every tab. The Trace tab reminds you that calls still run the deployed version until you deploy your changes.

A source deployed from here lives on the plane and in no repository. To keep it in git, take it to a folder:

- `cernanto source <id> --to <folder>` saves the source at the path given by the agent's ID and copies the files it references. The folder is a workspace. It contains no compiled package, so the next deployment from that folder compiles the agent.
- **Export source**, in the agent's menu, saves one file, `<name>.cern.md`. The files the source names are not in it.
- **Export package**, in the same menu, saves `<name>.cern`: the compiled package as it runs.
- **Export**, in the plane's Settings, saves one archive of every source of your agents, each at the path its id names. A source that names files is not whole without them.

Once a source is in a folder, change it there and deploy from there. The plane does not record where a source is kept, so keep one place for it.

If the namespace is [connected to a repository](#git), you can commit directly. The commit includes the running agent's source, the files it references and its package, and pushes them to the repository.

![A new agent's draft and the bar that deploys it](pictures/cernanto-ui-new-agent-light.webp)

## The Map

Open **Map** in the sidebar to see one namespace. Each block represents an agent. Lines connect agents to their dependencies and interfaces to their implementations. Circles below an agent represent MCP servers, OpenAPI documents, npm packages, files and platform agents. Where available, they show the site's or publisher's logo. The layout is automatic and stays the same for the same set of agents and connections.

![The Map of a namespace with five agents: the helpdesk's bot, the helpdesk, the chat interface and its two implementors, with the call the bot holds painted on its lines](pictures/cernanto-ui-map-light.webp)

Lines light up as calls pass between agents. Click a block to see the agent's description and recent calls on the right. Click a line to see the calls on that connection and the dependency's contract. Use the filters or the **Prefix** card to narrow a large namespace.

Drag a line from one block to another to draft a `Uses:` entry. Choose **Deploy n drafts** to deploy all eligible drafts together, just as you would with `cernanto deploy` for several agents.

[The Map](write/THE-MAP.md) is its guide: making a system on it, watching it run and reading a large namespace, with every rule of the screen.

Choose **Duplicate** from an agent's menu on any screen to create a draft with the same source and files under the first available ID. The All namespaces view has no Map because agent IDs don't link separate namespaces.

## Notebooks

When you run an investigation, watch the assistant's updates under the running cell. A provider may keep its reasoning private. Use the loop's **Trace** tab or run its trace cell to revisit the lookups. A compiled desk's trace shows where it asked for research. Open that child call to inspect the investigation. [When to use a loop agent](write/LOOP-AGENTS.md)

Choose **Notebooks** in the rail under Agents. Search by title, name or description using the magnifying glass. The panel button hides the list or brings it back. Opening a notebook runs nothing. In [Welcome](../agents/notebooks/index.md), run through **Take two tickets**. Each number appears below the call that issued it.

![Welcome shows the counter’s English source, the call to next and its first reply, 1](pictures/cernanto-ui-notebook-welcome-light.webp)

To investigate an answer, open the agent in **Agents → Trace** in the same namespace. Select the call by its time and inputs. Use Back to return to the notebook and change the input. On the Map, select the agent to see what else it can call. [Try the sequence with the helpdesk](write/NOTEBOOKS.md#debug-an-answer).

On your first visit to **Notebooks** in a namespace, the first notebook opens. If the collection has a [root index](write/NOTEBOOKS.md#the-file) at `notebooks/index.md`, it appears first with an orange home icon and a black **INDEX** badge. When you return, the notebook you left open reopens. A direct link always opens the notebook it names.

- **Command cells** run the same commands you'd type in a terminal, such as `cernanto call examples/basics/counter next`. They run in the selected namespace. Each result uses the same view as the corresponding agent tab. A call appears as a conversation, source appears in sections, a contract lists its functions and a setting appears on one line. Expand **Raw** to see the underlying text, such as a JSON response or the source file. Package code is already plain text, so it appears only once. If the author supplied an expected result, you'll find it under **Should show**.
- **Cell controls.** A bar on the left marks the selected cell. Use the toolbar to save, add a cell, cut, copy, paste, run (the orange button), stop, clear results, run all or switch between **Code** and **Markdown**. The controls on the right let you duplicate, move up or down, insert above or below, or delete the selected cell. A command shows `[ ]:` before it runs, `[…]:` while queued, `[*]:` while running and its run number afterward. Its result appears below with the same number, status, start time and duration. Click the left edge to put long output in a scrolling box. Click again to expand it.
- **Keyboard shortcuts.** Press `Shift Enter` to run a cell and move to the next one, `Cmd Enter` (`Ctrl Enter`) to run it in place or `Alt Enter` to run it and open a new cell below. Press `Enter` to edit and `Escape` to leave the editor. Outside the editor, use the arrows to select a cell, `A` or `B` to insert one above or below, and `D` twice to delete it. Use `Z` to undo and `Shift Z` to redo. Use `X`, `C` and `V` to cut, copy and paste. Switch to text with `M` or to a command with `Y`. Hold `Ctrl Shift` and press an arrow to move the cell. Save with `Cmd S` (`Ctrl S`).
- **The commands it runs** are `deploy`, `compile`, `call`, `crash`, `trace`, `source`, `contract`, `map`, `ls`, `compiled`, `tests`, `config` and `git clone`. An `ls` cell shows [live resource usage](write/NOTEBOOKS.md#check-agent-usage) in the Overview table. A `map` cell shows [live connections](write/NOTEBOOKS.md#follow-a-call-on-the-map) for one agent, one or more groups such as `shop/ billing/`, or the whole namespace. A `deploy` cell with only agent IDs leaves running agents alone and installs missing ones from the registry. You can also [write the source in a cell](write/NOTEBOOKS.md#write-an-agent-in-a-cell) and compile or deploy it. A `crash` cell ends a process without warning and shows when a replacement is ready on the same version. Try it in **Welcome**. Lines outside the CLI are text, and an unsupported command says why.
- **Run all** starts immediately in the current namespace on every platform. The blue bar moves to the last cell and scrolls it into view once. You can select another cell while the notebook runs. The runner skips empty inputs, renders Markdown and stops at the first error. The failing cell shows the reason. After fixing it, use **Run → Run selected cell and all below** to avoid repeating earlier operations. Review the commands before running a notebook. Each run can interrupt live processes, contact external services or change platform settings.
- **Run** also runs selected cells, all cells above the active cell or the active cell and everything below it. Running above keeps the active cell. Running below selects the last cell. Hold `Shift` and press the up or down arrow to extend a selection. Use `Shift M` to merge adjacent Markdown cells or group plain commands. Grouped commands run together and keep separate results. Use `Ctrl Shift -` to split Markdown at the cursor or separate a group.
- **A call that waits** stays open while the cells after it run. The notebook watches for progress in the trace and collects the answer where the author placed the result marker. If the platform supplies no recognizable signal, check the call before choosing **Continue now**.
- **Stop** drops queued cells and requests cancellation of active work. Completed effects remain. Reloading the page restores each cell's status and fetches available answers without sending the commands again. If the outcome is unknown, check what the agent did before choosing **Run again** or **Count it as made**.
- **File arguments** use the paperclip on an empty call field. Choose **Upload file** to store a shared workspace file beside the Markdown or **From URL** to reference a public HTTP or HTTPS file. Previews start expanded across the cell. Click the filename or its chevron to collapse or reopen a preview. PDF pages scroll with the notebook. The × removes only the reference. Import and export use Markdown alone.
- **Links** appear in blue and underline when you hover. They can open an agent, a tab, the Map with an agent selected, another notebook, a heading, Settings or a notebook file. External sites open in a new tab. Internal links stay in the current namespace. Use Back to return to the notebook with your results intact. A dotted underline marks a link with no destination.
- **Editing a cell.** Click a command to edit it. As you type, the field suggests commands, agents in this namespace, functions and arguments. A call cell uses the [same form as Trace](#a-file-in-the-send-box). Required and populated arguments appear under the command. **More arguments** reveals the remaining optional fields. Editing a field updates the command. File arguments also appear for calls that use `--from`. Double-click a text cell to edit its Markdown. Press `Shift Enter` to render it again. Run the last cell or click the line below the sheet to add a new one. Results stay with their cells when you move them or add and remove adjacent cells. Changes stay in this browser, marked **Draft**, until you click **Save**. If you edit a notebook that came with Cernanto, the browser saves a copy in your namespace and leaves the original intact. The plus at the top of the list creates a notebook or imports Markdown from files or a public URL.
- **Copy** on a code block, command, compiled file or expanded **Raw** output copies its text to the system clipboard. The toolbar still copies whole cells for pasting in the notebook.
- **Clear the results** removes finished outputs. You can also clear just the selected outputs from **Run**. This preserves agent state, pending calls and unresolved outcomes.

A notebook belongs to the namespace it was saved in: the list shows that namespace's own, and in `default` the ones that came with Cernanto before them. A copy saved under the name of one of those stands in its place, and the original is back once the copy is removed. A namespace that is kept in a git repository keeps its notebooks there too, and a cell of a notebook can bring a whole repository into a namespace of its own (`cernanto git clone <address> -n <namespace>`). What a cell did is kept by this browser, and the calls themselves are on the agents' own screens, as every call is. From a terminal: `cernanto notebook ls`, `get`, `put` and `rm`. [Write your own notebook](write/NOTEBOOKS.md#reproduce-a-bug) to share a case with another person.

## The coding assistant

Each turn sends a saved session ID only to the coding assistant that
issued it. Switching assistants starts a fresh session on the next turn.
A conversation saved without an assistant identifier also starts fresh
on first use.

The **Coding assistant** button opens a conversation with the plane's configured assistant. Use `⌘.` or `Ctrl+.` to open the pane. It can inspect a failure, edit a source, deploy changes and call agents using the CLI.

**Check permissions before sending a message.** A turn can run commands and change the plane without asking you. When the selected model supports **Auto**, the UI defaults to it unless you have a saved choice. If the only offered mode is **Bypass permissions**, the UI selects it automatically. Some assistants show no mode selector. Codex operator turns always run in bypass mode with the operator's access. Treat requests and any content the assistant reads as potentially able to trigger actions.

The pane shares its place with **Agent info**, whose button is beside it while an agent is open. Press either button to switch panes. Press the active button again or the mark in the pane's head to close it.

Under **Address**, copy the agent's [MCP or API address](write/MCP-AND-API.md). Choose **Connect to…** under the MCP address for [setup steps for your client](write/CONNECT-MCP.md). The Map's **Namespace** panel offers the same actions for every agent in the namespace together.

- **What the assistant can see.** The line above the box identifies the current agent and tab, the open call or the text you selected in a source file. You can ask "why did it answer this?" without typing an ID. If your question is about something else, remove that line. Choose **Ask the coding assistant** in an agent’s menu or a call’s menu to open the pane with that context. The same option appears on a failed call, compile or agent.
- **The box** accepts a message and text files up to 256 KB each. Press **Attach** or drop the files on the box. With Claude Code or a model API, type `/` at the start of a message to list the assistant’s commands and your own. Codex, Antigravity and Grok Build don’t list commands.
- **Model, effort and mode** apply to the next turn. Each assistant keeps its own choices. Under Codex you can enter a model name or leave it blank. For a model API, **Auto** refuses a step that would wait for a person. Bypass can approve ordinary prompts while respecting explicit denials and mandatory checks. Other assistants apply their own checks when Auto is available. These checks do not isolate the operator session from your files or the network.
- **The conversation** groups what the assistant read and thought under a line such as `Read 6 things`. Actions stay visible. You can see each command and its output, the lines added or removed in each changed file, its **Diff** and the reason for any refusal. To expand every group and see every line, choose **All steps** in the pane’s menu.
- **Stop** asks the coding assistant to end its turn. The turn ends when the assistant stops. A deployment already in progress continues on the plane, just as it does from a terminal. If the turn won’t end, you can leave it. Its folder stays as it is, and your next message starts a new conversation.
- **Where it works.** Each conversation has a folder on the plane’s machine. Before each message, the plane refreshes the folder with the running version of each agent in the namespace and substitutes your drafts. The assistant reads, edits and deploys the sources from that folder.
- **Your drafts.** When the turn ends, changes the assistant didn’t deploy come back as drafts. If you edited a draft during the turn, you keep your version. The Source tab shows the assistant’s version alongside yours, with **Diff** and **Use assistant's version**. The plane leaves a draft out of the folder if the agent was redeployed after you started the draft or if the folder can’t hold it. The message explains why.
- **Using your own folder.** To work in a folder where you keep your agents in Git, run `cernanto config cernanto/ui/vibe folder=<path>`. The plane still receives your drafts with each message. It never writes them into that folder.
- **Each window has its own conversation.** Reloading the window keeps it. To start another one, choose **New conversation**.

The pane can turn on traces for `cernanto/ui/vibe` the first time it opens. Conversation text and command output can appear in those traces. Enter logins and secret settings in **Settings**, outside the conversation. Check [what leaves your machines](inside/SECURITY-MODEL.md#what-leaves-your-machines) before attaching private information.

## The plane

**Overview** shows the plane's AI costs, active calls and items that need attention, such as a failed agent or a pending login. It also shows the agent table from `cernanto ls`. Click any column to sort it.

![The Overview: the AI cost, the calls active now, and the agents in the table cernanto ls prints](pictures/cernanto-ui-overview-light.webp)

**Settings** applies to the whole plane. Every screen shows the plane’s kind and the name you gave it. Check both before making a call or deleting anything.

In Settings you can change the clock and appearance, manage operator tokens (`cernanto token`), and link to other planes. You can also review each agent’s configuration and accounts and export all sources.

For compilation, choose a coding assistant with a sign-in or key, or use [a model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api). For decisions, choose the coding assistant or [a decision model](HOW-IT-WORKS.md#decision-models-jev-and-llms).

## Namespaces

Use [namespaces](NAMESPACES.md) to run separate copies of a project, such as staging and production, with the same agent IDs. The UI shows one namespace at a time, just as a `cernanto` command normally acts in one namespace. Select its name beside the plane in the top bar to see the list (`cernanto namespace`). Your namespaces appear first, followed by the platform's `cernanto` namespace, **All namespaces** and **New namespace** (`cernanto namespace create`).

The selected namespace determines what you see in the agent list and Overview, which settings and logins you edit, where you deploy drafts and where the coding assistant keeps its conversation and files. A link includes the namespace so a colleague opens the same view. Terminal commands from the UI include `-n`. You start in `default`.

- **All namespaces** lists the whole plane, a part for each namespace (`cernanto ls -A`). An agent chosen there opens in its own namespace. That page reads and acts in no namespace: it has no coding assistant, which works in one namespace's own folder, and nothing is ever sent to `default` because the page named none.
- **An address that names no namespace of the plane**, a name mistyped or one removed since the address was kept, opens a page that says so and sends nothing; the bar's list leads on.
- **A platform agent** your agent called, such as the model agent in a conversation, opens in the namespace `cernanto`, and the browser's Back returns to where you were.
- **Deleting a namespace** removes its agents, their settings and logins, and the namespace name. You can’t delete `default` or `cernanto`. If the namespace has a Git repository, disconnect it in Settings first. Switch to the namespace you want to delete. Open the list in the top bar and choose **Delete** followed by its name, just above **New namespace**. The confirmation shows how many agents you’ll remove. Confirm once. The CLI command is `cernanto namespace delete`.
- **The plane's kind** is kept for each namespace once you choose one in Settings, so production can ask before a call or a delete while staging does not.

## Git

The Git screen provides the same operations as the `cernanto git` commands. Git runs on the plane's machine, so you don't need to install anything in your browser. See [Deploy a namespace from Git](run/GIT.md).

The **Git** button in the sidebar shows the number of uncommitted changes. The namespace menu in the top bar shows the current branch and how many agents are waiting to be pulled.

**Connect a repository.** Open Git, enter the repository address and choose **Continue**. The plane checks the repository.

- **If the repository requires a login**, choose one of the methods its host offers. You can sign in through a browser, use a token or, for an SSH address, use the plane’s own key. The sign-in card appears below the choices. If the repository rejects your login, you’ll see its message and another prompt. Choose **Stop** to end the wait.
- **Branch** lists the branches once the plane reads them from the repository. It selects the repository’s default branch.
- **Keep in sync** makes the namespace mirror the branch. The plane automatically deploys every new commit, and you can’t commit from that namespace. If you plan to work in the namespace, leave this option unchecked.
- **Clone** connects the namespace and deploys what the branch holds, with nothing compiled.

Once connected, the Git screen shows a side panel and a main area. The panel has two tabs, **Changes** and **History**. The Changes tab shows the number of agents that differ.

- **Changes** groups agents by status. **Not committed** means the version running here differs from the repository. **To pull** means the repository has a version the namespace isn't running yet. **In both** means the agent changed on both sides. Pulling keeps the running version until you choose **Ours** or **Theirs**. **Not fit to land** means the commit lacks a matching package for the source. Each row shows whether the agent is new, changed or removed, the lines added and deleted, and a checkbox on the right.
- **The main area** shows each agent's changes to its source and files. Select a row to jump to the corresponding diff. You can review incoming changes before pulling. If both sides changed, you'll see both versions.
- **Fetch** checks the repository for updates. It sits at the bottom of the panel beside the branch, commit message and current commit. When the remote branch advances, the button changes to **Pull** and shows how many agents are waiting. You may still need to pull when the count is zero. This lets you resolve changes on both sides or pick up a commit that changed no agents before you commit. If the repository removed an agent, pulling deletes it locally only when you select `remove` on that row.
- **Commit** pushes the selected agents with your message. In the message box, press Command and Enter or Ctrl and Enter to commit. Use the arrow beside the button to commit to a new branch. The first time, Git asks for the name and email address to record on your commits.
- **Notebooks** appear below the agents, grouped by uncommitted, incoming and conflicting changes. Select a notebook to see its text diff. You can commit selected notebooks with the agents. **Discard the change** in the row menu restores the notebook from the commit.
- **Deploy** under Not fit to land compiles agents that a pull left unchanged. It uses the source in their commit. This is the only action on the Git screen that compiles code.
- **History** opens on the newest commit. It shows branches, tags and the namespaces that match each commit. Select a commit to see the changes for each agent. From the commit’s menu, you can switch the whole namespace to that commit or restore a single agent from it.
- **The branch** at the bottom of the panel lists branches and tags. Select one to preview the switch before anything changes. Use **New branch** to give the namespace its own branch. To merge another branch into the current one, choose **Merge a branch**.

If the namespace is connected, open **Settings** and find **Repository**. It shows the repository, branch and commit, the name and email on commits, the login, the sync settings and the webhook address. Use **Log in again** to renew the login. If you choose **Disconnect**, all agents keep running.

If the running version differs from the repository, the agent list shows `not committed`. On the agent’s page, look above the Source tab for `level with` the commit, `not committed`, `to pull` or `changed here and in the repository`. To see the commits that changed this agent, choose **History** from its menu.

On **All namespaces** the screen is one table: each namespace that has a repository, with its branch, its commit, and what waits.

## A file in the send box

The Trace tab and notebook call cells share a form. It opens expanded. In Trace, the chevron beside the function description collapses the form. Use the arrow beside the action button to choose a function, or **{}** to edit the arguments as JSON.

In a notebook, the chevron to the left of the command collapses the form. Edit the fields or the command above them. If the agent offers several functions, use the arrow at the bottom of the form to choose one. In both views, **Add item** adds a row to a list. Press **⌘ Enter** or **Ctrl Enter** to run the call.

On an empty field, click the paperclip and choose **Upload file** or **From URL**. You can also drop a file on the field. Attachment lists accept multiple files. The preview opens inline. Click the filename to collapse or reopen it. The × removes the reference. The [CLI](run/CLI.md#cernanto-call) uses `--file` and the field’s declared type to read text, JSON, bytes or an attachment.

A message with an attachment shows the picture or the first PDF page. Click to enlarge it. Open a CSV by its filename to read the table. Trace keeps uploads in memory for the current call. A notebook stores uploads beside its Markdown in the workspace. A public HTTP or HTTPS URL stays in the command and the plane reads it when the call runs. When a URL comes from an imported draft, choose **Load preview** to request it.

To reuse a recorded call in a terminal, open its actions menu and choose **Copy as cernanto call**. To edit it in Trace, choose **Load in send box**. If the trace omitted a value such as a large file, the form asks you to replace or remove it before sending.

## A module's function

A module runs inside the agents that use it. In the send box, choose where to run it under **In**, before the function. You can select a task, service or job that uses the module, or choose `by itself`. The first call by itself starts a single service listed as `<module>-standalone`. To delete that service, use the module’s menu. See [A module and its user](WRITING-AGENTS.md#a-module-and-its-user).

## On a server

To use a server's plane from the UI on your own computer, select the platform's name in the top bar and choose **Add platform**. Enter the plane's HTTPS address and an operator token. Create the token on the server with `cernanto token create <name>`. It gives full access to that plane, so keep it private.

Every server also serves the UI, at the root of the plane's address. Opened there, the UI sends no token, so it works for a request made on the server itself: from your machine, open a tunnel to a server's own address, `ssh -o ExitOnForwardFailure=yes -L 7435:127.0.0.1:7434 <server>`, then `http://127.0.0.1:7435/` in your browser. The tunnel takes a local port of its own, since 7434 is the port of a plane on your own machine, and with that option `ssh` stops when it cannot take the port: the screen you open is the server's and never your own plane's. Reached any other way, it shows one screen that says it serves the machine the plane runs on. [Reaching the plane from outside](RUNNING-A-PLANE.md#reaching-the-plane-from-outside) has the rules.

<a id="what-the-browser-asks-outside-the-plane"></a>

## Which external services does the browser contact?

The browser reads the Cernanto package list from `packages.cernanto.com` for **From registry** and the source editor. It sends your search terms to npm and the MCP Registry when you search those lists. It fetches Jentic's public OpenAPI directory from `raw.githubusercontent.com` and searches it locally. Avoid entering private terms in a public search. The plane handles requests for URL imports.

The plane also looks up icons for npm packages, MCP servers and OpenAPI documents that appear in your source or search results. It checks npm or PyPI for the package name and requests a picture using the site or publisher name. Sources include GitHub, deps.dev, the icon services from Google and DuckDuckGo, and the site itself. The plane caches the result. These requests disclose the dependency's name without sending your agents, their calls or their settings.

<a id="where-it-ends"></a>

## Where your changes are saved

The UI works with one plane at a time. Your draft stays in your browser. Once deployed, the source lives on the plane until you copy it to a folder or commit it from a connected namespace. To review changes with your team in Git, you can [deploy from a local folder](WRITING-AGENTS.md) with `cernanto deploy` or [connect a namespace to Git](run/GIT.md), commit what's running and have production follow a branch.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
