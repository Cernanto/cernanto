# Notebooks for running and debugging agents

[Documentation](../README.md) · [Project README](../../README.md)

At 13:00:10 the approval call for `deploy-17` said **Done**. Seven seconds later the request expired. Look at [the two calls](#reproduce-a-bug). The request didn’t arrive until 13:00:11.

In a Cernanto notebook you can send a colleague both calls, the order to run them in and the answer to check. Open the file on GitHub and it reads as Markdown. Open it in Cernanto and the commands are cells you can run. A colleague working in a terminal can type the same commands.

## Choose a notebook

After [setup](../../README.md#quickstart), run `cernanto ui`. A namespace is one copy of a project. Check the name at the top of the window before you run a cell. The cell acts on that copy.

- **Your first program.** Choose **default → Notebooks → [Welcome](../../agents/notebooks/index.md)**. Step through the English source, two calls, the generated TypeScript and a crash with **Shift+Enter**. Follow **Continue** to test a price, check a €6,000 invoice and investigate a failed upload. Later, [call your counter over HTTP and MCP](../../agents/notebooks/people.md#3-call-the-counter-from-an-app).
- **One thing to learn.** [39 example notebooks](../../agents/examples/notebooks/index.md) are grouped by what you’ll need, from a timer to a test account. To try just one, [import](#import-a-notebook) `agents/examples/notebooks/approval.md` from a checkout into a disposable namespace. Its first command installs the example. For the collection, use **Explore individual examples** in **7 · Choose your next project**. Its clone cell depends on the public `examples` branch.
- **A whole business process.** [Set up a fresh simulation](../../agents/solutions/README.md#local-setup) and open **Notebooks → [Solutions](../../agents/solutions/notebooks/index.md)** there. In [Mira’s refund](../../agents/solutions/notebooks/returns.md), answer as the buyer and check the payment service’s own receipt. The eleven simulations use scripted readers and simulated accounts. Keep that copy separate from any company connections.

## Reproduce a bug

Try this with the [Approval agent](../../agents/examples/basics/approval.cern.md) installed in your demo namespace. Choose **Notebooks → + → New notebook**. Name it `early` and press **Begin**. In **Raw**, replace the starting text with the Markdown below. Switch to **Rendered**. You can also save it as `notebooks/early.md` in a workspace and [put it from a terminal](#from-a-terminal).

````markdown
# Can an old approval count for a new request?

The release manager clicked Approve before anyone asked. Send the decision first, then give the request six seconds.

```
$ cernanto call examples/basics/approval approve name=deploy-17
$ cernanto call examples/basics/approval requestApproval name=deploy-17 timeLimitMinutes:=0.1
"expired"
```
````

Run each cell once. The first says **Done**. That tells you the call finished. Did it approve anything? The second call waits six seconds, then answers `expired`. The service only accepts a decision while a request is open.

![The early approval finishes, then the request for deploy-17 expires six seconds later](../pictures/cernanto-ui-notebook-early-light.webp)

**Should show** still says `"expired"`. That’s the note you wrote for the first experiment. Keep the first pair as it was. Append this second pair in **Raw**. The time limit of `1` gives you a minute. The `&` leaves the request [waiting](#a-call-that-waits) while you run the next cell.

````markdown
```
$ cernanto call examples/basics/approval requestApproval name=deploy-18 timeLimitMinutes:=1 &
$ cernanto call examples/basics/approval approve name=deploy-18
$                                                       # the request answers
"approved"
```
````

Switch to **Rendered**. Run the new `requestApproval` cell first, then run the `approve` cell before the minute ends. Both calls must use the same name. Look for `approved` in the waiting cell.

Now you can send both cases to the person who’s changing the agent. If this is a rule every future version has to obey, [put it in the agent’s tests](TESTING.md#what-a-tests-section-changes).

## Interrupt a waiting call

Open [Crash the service while it waits](../../agents/examples/notebooks/approval.md#4-crash-the-service-while-it-waits) in the Approval notebook. The first cell asks for permission for `deploy-43`. Leave it open. Run the crash cell yourself in the disposable namespace, wait for the replacement process and approve `deploy-43` before the five minutes are up.

![Request deploy-43 answers approved in the first cell after the second cell crashes the service and the third approves the request](../pictures/cernanto-ui-notebook-approval-light.webp)

Read the first cell again. It holds the answer even though you gave it in the third. If you see two requests in Trace, you’ve asked twice. Count requests as well as replies when you demonstrate recovery.

## Debug an answer

A colleague says the helpdesk cited the wrong handbook page. Start from the [Helpdesk notebook](../../agents/examples/notebooks/helpdesk.md) in a demo with the sandbox chat and a coding assistant connected.

1. Ask who approves an expense above €5,000. Look for `expenses.md`. Then ask for the Berlin office’s Wi-Fi password. The handbook has no answer to that one.
2. Follow the link to the helpdesk’s calls. In **Details**, compare the pages the model considered with the ones the agent sent to the answer writer. Check whether the second question reached the writer at all.
3. Open the bot on [the Map](THE-MAP.md#watch-it-run) to see which chat service it uses. Return to the notebook, change one phrase of the first question and run only that cell again.
4. Save the two wordings and the page each should cite. [Commit the notebook](#in-a-repository) beside the fix so the reviewer can ask the same questions.

## Share a demonstration or a runbook

For a demonstration, give the reader a decision to make. In [Supplier invoices](../../agents/solutions/notebooks/supplier-invoices.md) both proposed bills are €855. Open each PDF before running the cell. One supplier document says €1,710. The other really does say €855. Now forward the second one and count postings.

For a diagnostic runbook, start with reads such as `cernanto contract` and `cernanto trace` for the agent in question. Write down what to look for and when to stop. Separate any step that changes records. **Clear the results** clears the display. It leaves the agent’s state and any messages or payments alone. Use a fresh simulation when you need the same starting records.

## The file

A notebook lives in the folder `notebooks` of a workspace, and its name is its path under that folder:

```text
notebooks/refunds.md                 the notebook "refunds"
notebooks/data/claim.json           a shared workspace file
notebooks/team/returns.md            the notebook "team/returns"
```

Its first heading is its title, and the first paragraph under it is the description that the list of notebooks shows.

To give the collection a starting point, name one notebook `notebooks/index.md`. Give it a heading such as `# Examples` and link to the other notebooks with ordinary Markdown links such as `[Counter](counter.md)`. The list puts it first and marks it **INDEX**. A file deeper in the tree, such as `notebooks/team/index.md`, keeps its usual place in the list.

## A cell

A command is written in a fenced block with no tag, after a `$`, as a README writes one. The lines after it, up to the next `$`, are what the command should show:

````markdown
Each call gets the next number.

```
$ cernanto call examples/basics/counter next
1
```
````

The page shows the paragraph, then a cell with the command. Select the cell and press **Shift+Enter** or click the play button in the notebook toolbar. The answer appears below the command, beside **Should show** and the expected value `1`.

A block tagged `sh` or `bash` holds commands too, one on each line with no `$`. A block with any other tag, `json`, `text`, `ts`, is shown as it is, and nothing in it runs.

## What a cell runs

The page runs each cell in the current namespace. A command can omit the namespace.

| The command                                                | What the cell does                                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `cernanto deploy <agent>...`                               | Makes sure the agents run: one that runs is left as it is, one that does not is installed from the registry by its id |
| `cernanto compile <agent> --instructions <text>`           | Compiles the source in the cell into a package. The running agent stays as it is.                                     |
| `cernanto deploy <agent> --instructions <text>`            | Compiles, tests and deploys the source in the cell, even if the agent already runs.                                   |
| `cernanto ls`, `ls <agent>`, `ls shop/ billing/`           | Shows live status, calls, RAM, CPU, AI tokens and cost in the Overview table                                          |
| `cernanto map`, `map <agent>`, `map shop/ billing/`        | Shows the whole namespace, one agent’s direct connections or the groups you name on a live Map                        |
| `cernanto call <agent> <function> ...`                     | Shows the request, the conversation and the answer under the command                                                  |
| `cernanto crash <agent>`                                   | Ends the process without warning and shows the version, copy and time to recover                                      |
| `cernanto trace <agent>`                                   | Shows the agent's newest call                                                                                         |
| `cernanto source`, `contract`, `compiled`, `tests <agent>` | Shows that part of the agent                                                                                          |
| `cernanto config <agent>`, with `name` or `name=value`     | Shows the agent's settings, or sets one                                                                               |
| `cernanto git clone <address>`, with `-n <namespace>`      | Brings a git repository into a namespace: its agents and its notebooks                                                |

A call's arguments are read exactly as the terminal's `cernanto call` reads them: `name=value`, `name:=<json>`, `--args`, `--from`, and the options that give a file. A line that is no `cernanto` command, a `curl` or a pipe, is text of the notebook with nothing to press. A command the page does not run, `cernanto dev` or a deploy of a folder, says why under its cell. A walkthrough that needs a shell stays a README.

**Run all** executes a crash without asking for confirmation. Use a practice namespace with just one running copy of the agent. Platform agents are protected. For a waiting call, place the crash between the command ending in `&` and the line where its answer is due, in the same block. The [Approval notebook](../../agents/examples/notebooks/approval.md) shows how to wake the original call after recovery.

Give the reader something to check before and after the crash. In [Renewal desk](../../agents/examples/notebooks/renewal-desk.md), the reader finds the counteroffer in sent mail before interrupting the desk, then checks the same message ID after the contract is renewed. A worker already runs on its own. In [Helpdesk](../../agents/examples/notebooks/helpdesk.md), the reader crashes the bot between two messages and checks for one reply in each thread.

## Check agent usage

Run these cells one at a time. Watch **CALLS IN** on the counter row change when you run the last cell again.

```sh
cernanto deploy examples/basics/counter
cernanto ls examples/basics/counter
cernanto call examples/basics/counter next
```

Use `cernanto ls` for the whole namespace. End a path with a slash for a group. For example, `cernanto ls shop/ billing/` includes `shop`, `shop/cart` and `billing/pay`. It skips `shopping`. Overlapping groups show each agent once. Use an exact ID to include the agent’s functions. An exact interface also lists its implementors. An exact module lists the agents that run it.

The table refreshes while it’s in view. In a terminal, use `--watch` for updates. Click a column to sort, type part of an ID to filter, or download the visible rows as CSV. Each cell keeps its own sort order and filter. **Open full Overview** takes you to the namespace. **Raw** shows the latest API response.

RAM, CPU and active calls describe the current sample. Input and output tokens and reported AI cost accumulate over time. Check the start time above the rows. A dash means the platform has no figure to show. An interface row repeats its implementors’ figures, so a summary with multiple rows skips interfaces to avoid counting the same work twice.

## Follow a call on the Map

```sh
cernanto deploy examples/basics/usher examples/basics/welcome
cernanto map examples/basics/greeting
cernanto call examples/basics/welcome welcome name=Ada greeterId=examples/basics/usher
```

The Map starts with **Greeting**, the agent that uses it and the two agents that implement it. Select **Usher** and choose **Expand** to see the counter it uses. **Focus here** centers the map on the agent you selected. **Reset** returns to the agent in the command.

To try a function, select its agent and choose **Add call**. The notebook inserts an editable call below the map. It waits for you to run the cell.

Activity is always on in a notebook. Run another cell and watch the call move through the map. Select a line to inspect the connection. To see the functions and their inputs, run `cernanto contract examples/basics/greeting` in its own cell.

To change the view, edit the command and run it again. Try `cernanto map examples/basics/` for one group, `cernanto map examples/basics/ interfaces/` for two, or `cernanto map` for the whole namespace. Each group ends with a slash.

**Open full Map** opens the same namespace with the selected agent in view. There you can filter by prefix or turn activity off. Use Back to return to your results. The [Map guide](THE-MAP.md) explains the symbols and colors.

## Write an agent in a cell

Choose a new ID in a practice namespace. Both commands use your coding assistant. A deployment can replace an agent that someone else changed.

```sh
cernanto compile pickup --type task --uses cernanto/decision \
  --instructions 'Given a bakery message, classify it as an order or a pickup.' \
  --tests 'Classify "I am here for my cake" as a pickup.'
```

The cell opens the same editor as the agent’s **Source** tab. Change a field to update the command, or choose **Raw** to edit the Markdown. Each cell keeps its own source in the notebook. To deploy your edit, change `compile` to `deploy` in that cell and run it again.

You can also pass the complete Markdown with `--source`. The editor uses this form when the individual fields cannot preserve the exact text. For a file in the notebook workspace, use a path such as `--uses file:/notebooks/data/prices.csv`. See the [CLI reference](../run/CLI.md#cernanto-compile) for all source fields.

## Files

Each notebook is one Markdown document. A call can read an independent
workspace file or a public HTTP or HTTPS URL. In the terminal a relative
path starts in the current directory. Run these examples from the workspace
root. In a notebook use a path under `notebooks/` from that root.

```
$ cernanto call shop/mail deliverMail address=billing@shop.example --file mail=notebooks/data/claim.json --file mail.attachments.0=notebooks/data/invoice.pdf
```

Use `--file argument=source` for each input. The declared argument type
determines whether the file supplies text, bytes, parsed JSON, a scalar or
an attachment with a filename, content type and bytes. An argument declared
as `anything` receives an attachment. Use `--from source` to read the whole
JSON arguments document. Remote sources work in both options. Use direct
download links and quote URLs with shell punctuation.

```text
--file 'mail.attachments.0=https://example.org/invoice.pdf?version=2&lang=en'
--from https://example.org/arguments.json
```

Click the paperclip on an empty field and choose **Upload file** or **From URL**.
An upload saves a shared file beside the Markdown immediately. The URL option
keeps a link in the command. Anyone with access to the notebook can see it,
so keep secrets out of the URL. Use HTTPS when available. The UI downloads
only public addresses, on preview or execution. Downloads are limited to
64 MiB and 30 seconds. For reproducible examples use a URL pinned to a commit.

File previews start expanded below the argument. Click the filename or
its chevron to collapse or reopen one. PDF pages fit the available space and scroll with
the notebook. Click a page margin to switch between fitting the page and
fitting its width. In an imported draft, choose **Load preview** before
contacting an external file server. A relative
Markdown link such as `[the invoice](data/invoice.pdf)` opens the preview
under the text. The × removes only the argument. The file stays available
to other cells and notebooks. If a file is missing, remove the reference and
choose another source or edit the path directly. **Run all** stops at the cell that needs the missing file.
After fixing the input, use **Run → Run selected cell and all below**.

## Links

A link in the text is plain markdown, `[the words](the address)`, and the page shows it in blue. Where it leads goes by its address:

| The address                          | Leads to                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `#/agents/shop/mail`                 | The agent's page                                                                                                         |
| `#/agents/shop/mail?tab=trace`       | One of its tabs: `trace`, `calls`, `source`, `settings`, `contract`, or `code` for the Compiled tab                      |
| `#/map?agent=shop/mail`              | The Map with the agent chosen                                                                                            |
| `#/settings/auth`                    | A part of Settings: `plane`, `you`, `assistant`, `tokens`, `config`, `auth`, `repository`, `export`, `planes` or `about` |
| `#/overview`, `#/git`, `#/notebooks` | A screen                                                                                                                 |
| `returns.md`                         | Another notebook, by the path of its file from this one's                                                                |
| `#clean-up`                          | A heading of this notebook; `returns.md#clean-up` is a heading of another                                                |
| `data/invoice.pdf`                   | A workspace file, previewed in the cell                                                                                  |
| `https://example.com`                | A site, in a new tab                                                                                                     |

An address that begins with `#/` is a place of the web UI: what the browser's address shows after the `#` on any screen, so the way to write one is to open the screen and copy it. It carries no namespace, so the link opens in the namespace its reader stands in, and one notebook serves every namespace.

A heading's anchor is its words in lowercase, with a hyphen for each space and no other mark, as a site that shows the file as a page makes it. A link to a heading or to another notebook therefore works there too. A link to a place of the web UI leads nowhere outside it.

An address that leads nowhere has dots under it in the page and is not followed: a tab or a part by a word that is none, a heading or a notebook that is not there.

## A call that waits

A command that ends with ` &` waits while the commands after it run, as in a terminal. A line that holds only `$` and a remark says where its answer is due, and the lines under it what that answer should show:

```
$ cernanto call shop/mail waitForMail account=billing hasAttachment:=true &
$ cernanto call shop/mail deliverMail address=billing@shop.example --file mail=notebooks/data/claim.json
$                                                       # the wait answers the mail
```

**Run all** starts the background call once. It watches the trace for the start of a wait or the completion of parallel calls before a timed pause. It then runs the companion cells in order. At the `$ #` line, it waits for the original answer. A call with no recognizable wait signal may require you to check the trace and choose **Continue now**. Use **Stop** to interrupt the run.

## A cell that is the reader's own

Put commands that require a reader's account under the heading `## The real form`. Use placeholders for private values. The heading applies until the next heading of the same level.

````markdown
## The real form

```
$ cernanto config shop/mail mailbox=YOUR_MAILBOX
```
````

**Run all** includes these cells. A placeholder such as `YOUR_MAILBOX` must be replaced first. The reader can edit the command for a single run. That edit stays out of the saved notebook and its export. The command itself can still change settings on the plane. Use the account sign-in controls for credentials.

A cell that names a platform agent, `cernanto config cernanto/decision default=...`, acts for the whole plane and every namespace on it. The cell explains that effect inline.

## A cell that brings a repository

One cell brings a whole set of agents and notebooks into a namespace of their own:

```
$ cernanto git clone https://github.com/acme/desk -n desk --follow
```

If `desk` doesn’t exist, the command creates that namespace. It connects the namespace to the repository, deploys every agent in it and saves every notebook from the repository’s `notebooks/` folder.

This is the only notebook command that can name a namespace other than the one on the page. If you omit `-n`, the command uses the current namespace. Use `--branch <name>` to choose a branch. With `--follow`, the namespace can’t write to the repository. Sign in and set up sync in a terminal or on the namespace’s Git screen.

Check the destination namespace before pressing **Run all**. The clone starts when the run reaches this cell. As the operation progresses, the cell shows a line for each agent and notebook, then a button to open the namespace.

## In a repository

A namespace that is connected to a git repository keeps its notebooks there with its agents, in the folder `notebooks` at the repository's root: Markdown at `notebooks/<name>.md` and independent files anywhere under `notebooks/`. Git tracks an input separately as `file:notebooks/data/invoice.pdf`, so select it too when committing a new example. A clone, a pull and a sync bring them into the namespace. When you save a notebook in the namespace, the Git screen shows its uncommitted changes. Review the diff there before committing. `cernanto git status` lists the notebooks under the agents, and `cernanto git commit`, `diff` and `restore` take `--notebook <name>`.

In Git **History**, select a commit to see the notebook text it changed and the input files it added, changed or removed. The comparison uses the commit's first parent. The first commit shows everything it added. In a terminal, use `cernanto git diff --commit <commit> --notebook <name>` for one notebook or use a file key such as `file:notebooks/data/invoice.pdf` in place of the name.

A notebook that was changed both here and in the repository is left as the namespace holds it, and holds no pull up: commit yours, or bring the repository's back with **Discard the change** and pull.

If you cloned the namespace with `--follow`, the next sync replaces your saved notebook with the repository’s version, just as it does for an agent. The cell results stay in your browser. To keep your edits, export the notebook before the next sync and load it into a namespace that doesn’t follow a branch.

## From a terminal

A notebook belongs to one namespace: the one it was saved in. The notebooks that came with the release are the namespace `default`'s. Four commands reach a namespace's notebooks, each in the namespace that `-n` names, as every command of the cli:

```sh
cernanto notebook ls                          # the notebooks of the namespace
cernanto notebook ls -n staging               # the notebooks of another namespace
cernanto notebook get refunds                 # writes notebooks/refunds.md and prints its revision
cernanto notebook put notebooks/refunds.md    # saves it as the namespace's own; creates
cernanto notebook put notebooks/refunds.md --over <revision>   # over the revision that get printed
cernanto notebook rm refunds
```

`get --release` brings a notebook that came with the release. A save names the revision it was made from, so two people who change one notebook do not write over each other without a word: the second is told to read it again.

## Import a notebook

Choose **Notebooks → + → Import notebook…**. Use **Upload files** to drop
or select Markdown files, or **From URL** for a single public HTTP or
HTTPS link. Paste a direct file URL or a GitHub file page. You can
change the suggested name before importing a single file.

The notebook opens as a draft in your browser. Importing runs no commands.
A relative link to an existing notebook opens it. If a linked notebook
is missing and you imported this document by URL, clicking its link
offers to import it from the same site. The browser keeps that location
outside the Markdown. Each import reads one file once. Local file paths
still refer to this workspace. Use Git for a whole collection, private
repositories or ongoing synchronization.

```sh
cernanto notebook put https://example.org/notebooks/refunds.md
```

The CLI saves the Markdown directly in the chosen namespace, with the
same revision check as a local `put`. The example creates `refunds`.
The UI keeps edits in your browser until **Save**. Saving an edit of a
release notebook creates a namespace copy. **Export** downloads only
the Markdown.

## What a notebook is not

The Markdown holds your instructions and commands. Your browser keeps the results, and the agents keep their own traces according to the runtime’s retention settings. A **Should show** line is a comparison for the reader. To enforce an expectation on every deploy, put the case in the agent’s [automated tests](TESTING.md). Cells use the web UI’s supported Cernanto commands and can change real records. Read imported commands before running them.

Start with [Welcome](../../agents/notebooks/index.md). The six guided lessons lead to a project menu and ten optional workshops. You can [recover a waiting approval](../../agents/notebooks/sandbox.md#2-ask-the-manager), [compare refund receipts](../../agents/notebooks/refund-desk.md), [interrupt a support call](../../agents/notebooks/support-follow-up.md) or [approve a supplier invoice](../../agents/notebooks/invoice-approval.md). Their source is in `agents/notebooks/`. The [Solutions index](../../agents/solutions/notebooks/index.md) travels with the simulated agents in a separate namespace. See [local setup](../../agents/solutions/README.md#local-setup) to try them from a checkout.
