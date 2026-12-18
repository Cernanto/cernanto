# Notebooks for running and debugging agents

[Documentation](../README.md) · [Project README](../../README.md)

At 13:00:10 the approval call for `deploy-17` said **Done**. Seven seconds later the request expired. Look at [the two calls](#reproduce-a-bug). The request didn’t arrive until 13:00:11.

In a Cernanto notebook you can send a colleague both calls, the order to run them in and the answer to check. Open the file on GitHub and it reads as Markdown. Open it in Cernanto and the commands are cells you can run. A colleague working in a terminal can type the same commands.

## Choose a notebook

After [setup](../../README.md#quickstart), run `cernanto ui`. A namespace is one copy of a project. Check the name at the top of the window before you run a cell. The cell acts on that copy.

- **Your first agent.** In `default`, choose **Notebooks → [Welcome](../../agents/notebooks/index.md)**. Press **Shift+Enter** to run a cell and move on. Read the counter’s English, call it twice and inspect its compiled code and tests. The first five steps use a precompiled agent and make no model calls. Then [crash your own counter](../../agents/notebooks/counter.md#crash-the-counter) and ask for the next number.
- **One thing to learn.** [34 example notebooks](../../agents/examples/notebooks/index.md) are grouped by what you’ll need, from a timer to a test account. To try just one, [import](#import-a-notebook) `agents/examples/notebooks/approval.md` from a checkout into a disposable namespace. Its first command installs the example. For the collection, see **Get the other examples** in Welcome. Its clone cell depends on the public `examples` branch. Use a trusted machine with ports 8080 and 8085 free. Two example servers listen on all interfaces.
- **A whole business process.** [Set up a fresh simulation](../../agents/solutions/README.md#local-setup) and open **Notebooks → [Solutions](../../agents/solutions/notebooks/index.md)** there. In [Mira’s refund](../../agents/solutions/notebooks/solutions/returns.md), answer as the buyer and check the payment service’s own receipt. The ten simulations use scripted readers and simulated accounts. Keep that copy separate from any company connections.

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

Give yourself a full minute by changing the time limit to `1` in the form. Now run the request first and press **Approve** before it expires. Keep the name the same in both cells. The waiting request should answer `approved`.

**Should show** still says `"expired"`. That’s the note you wrote for the first experiment. The notebook leaves it alone. Keep the first pair as it was. Append this second pair in **Raw**. The `&` leaves the request [waiting](#a-call-that-waits) while you run the next cell.

````markdown
```
$ cernanto call examples/basics/approval requestApproval name=deploy-18 timeLimitMinutes:=1 &
$ cernanto call examples/basics/approval approve name=deploy-18
$                                                       # the request answers
"approved"
```
````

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

For a demonstration, give the reader a decision to make. In [Supplier invoices](../../agents/solutions/notebooks/solutions/supplier-invoices.md) both proposed bills are €855. Open each PDF before running the cell. One supplier document says €1,710. The other really does say €855. Now forward the second one and count postings.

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

The page shows the paragraph, then a cell with the command and a mark that runs it. After a run the answer stands under the command, with **Should show** and the `1` beside it.

A block tagged `sh` or `bash` holds commands too, one on each line with no `$`. A block with any other tag, `json`, `text`, `ts`, is shown as it is, and nothing in it runs.

## What a cell runs

The page runs each cell in the current namespace. A command can omit the namespace.

| The command                                                | What the cell does                                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `cernanto deploy <agent>...`                               | Makes sure the agents run: one that runs is left as it is, one that does not is installed from the registry by its id |
| `cernanto call <agent> <function> ...`                     | Makes the call and shows its answer and its conversation                                                              |
| `cernanto crash <agent>`                                   | Ends the process without warning and shows the version, copy and time to recover                                      |
| `cernanto trace <agent>`                                   | Shows the agent's newest call                                                                                         |
| `cernanto source`, `contract`, `compiled`, `tests <agent>` | Shows that part of the agent                                                                                          |
| `cernanto config <agent>`, with `name` or `name=value`     | Shows the agent's settings, or sets one                                                                               |
| `cernanto git clone <address>`, with `-n <namespace>`      | Brings a git repository into a namespace: its agents and its notebooks                                                |

A call's arguments are read exactly as the terminal's `cernanto call` reads them: `name=value`, `name:=<json>`, `--args`, `--from`, and the options that give a file. A line that is no `cernanto` command, a `curl` or a pipe, is text of the notebook with nothing to press. A command the page does not run, `cernanto dev` or a deploy of a folder, says why under its cell. A walkthrough that needs a shell stays a README.

**Run all** pauses before a crash. Run that cell yourself in a demo namespace with just one running copy of the agent. Platform agents are protected. For a waiting call, place the crash between the command ending in `&` and the line where its answer is due, in the same block. The [Approval notebook](../../agents/examples/notebooks/approval.md) shows how to wake the original call after recovery.

Give the reader something to check before and after the crash. In [Renewal desk](../../agents/examples/notebooks/renewal-desk.md), the reader finds the counteroffer in sent mail before interrupting the desk, then checks the same message ID after the contract is renewed. A worker already runs on its own. In [Helpdesk](../../agents/examples/notebooks/helpdesk.md), the reader crashes the bot between two messages and checks for one reply in each thread.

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
choose another source or edit the path directly. **Run all** checks local
references before starting.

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

**Run all** sends the waiting call and stops, so that its reader sees it reach its wait before the next cell wakes it. A wait of a notebook is woken by a cell of the notebook.

## A cell that is the reader's own

A command that needs a key or an account of the reader's own stands under a mark:

````markdown
<!-- lab manual: needs your own API key -->

```
$ cernanto config examples/connections/stripe key=YOUR_KEY
```
````

The cell shows the reason and a field with the command. What the reader types there is used for that one run and is kept nowhere: not in the notebook, not in its export, not in the browser. **Run all** stops at such a cell. A command under the heading `## The real form` is the reader's own in the same way.

A cell that names a platform agent, `cernanto config cernanto/decision default=...`, acts for the whole plane and every namespace on it. It says so, and it runs at the reader's own press alone.

## A cell that brings a repository

One cell brings a whole set of agents and notebooks into a namespace of their own:

```
$ cernanto git clone https://github.com/acme/desk -n desk --follow
```

It makes the namespace `desk` where the plane has none of that name, connects it to the repository, deploys every agent that the repository holds and saves every notebook under the repository's `notebooks/` folder. It is the one command of a cell that may name another namespace than the page's; with no `-n` it acts in the page's own. It takes `--branch <name>` and `--follow`, which keeps the namespace from ever writing the repository. A login, and how a namespace is kept in sync, are given in a terminal or on that namespace's Git screen.

The cell runs at its reader's own press alone, and **Run all** stops at it. It shows a line for each agent and each notebook as the act tells it, and then a button that opens the namespace.

## In a repository

A namespace that is connected to a git repository keeps its notebooks there with its agents, in the folder `notebooks` at the repository's root: Markdown at `notebooks/<name>.md` and independent files anywhere under `notebooks/`. Git tracks an input separately as `file:notebooks/data/invoice.pdf`, so select it too when committing a new example. A clone, a pull and a sync bring them into the namespace. A notebook that you save in the namespace shows on the Git screen as not committed, with the diff of its text, and a commit takes it. `cernanto git status` lists the notebooks under the agents, and `cernanto git commit`, `diff` and `restore` take `--notebook <name>`.

In Git **History**, select a commit to see the notebook text it changed and the input files it added, changed or removed. The comparison uses the commit's first parent. The first commit shows everything it added. In a terminal, use `cernanto git diff --commit <commit> --notebook <name>` for one notebook or use a file key such as `file:notebooks/data/invoice.pdf` in place of the name.

A notebook that was changed both here and in the repository is left as the namespace holds it, and holds no pull up: commit yours, or bring the repository's back with **Discard the change** and pull.

A namespace that follows its branch, one cloned with `--follow`, is kept as the branch holds it: a notebook that you change and save there is written again as the repository holds it at the next sync, as an agent is. What its cells answered stays in your browser. To keep a change of your own, export the notebook and load it into a namespace that does not follow.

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

The release carries Welcome, the counter and the sandbox mail exercise in the default namespace. Their source is in `agents/notebooks/`. The [Solutions index](../../agents/solutions/notebooks/index.md) and ten walkthroughs travel with the simulated agents in a separate namespace. See [local setup](../../agents/solutions/README.md#local-setup) to try them from a checkout.
