# The Map: every agent and what it uses on one screen, drawn from the sources that run

[Documentation](../README.md) · [Project README](../../README.md)

Say you take over a support desk's agents on a Monday. Eleven of them run, three people wrote them, and the one drawing of how they fit is a photo of a whiteboard from October. On Friday night a customer's question went unanswered. Which agent follows the support channel? What does it ask, and of whom? Did Friday's change give an agent a use that nobody meant it to have?

A drawing kept by hand can't answer that, because nothing holds it to what runs. I'd rather read the picture off the agents themselves. The plane's web UI has one: the Map. It draws a namespace on one screen, every agent a block and every use a line, from the sources of the agents that run there. Nobody places a block, so the same agents always make the same picture, and a picture that nobody draws can't fall behind.

Cernanto is a new programming language with sources in plain English. An agent is one file, `<id>.cern.md`, and a line of that file under `Uses:` names what the agent may reach: another agent, an MCP server, an OpenAPI document, an npm package or a file. A compile writes the TypeScript from the source and holds its imports to what those lines name ([Writing agents](../WRITING-AGENTS.md#what-an-agent-works-with)); Node's own modules are the exception ([The security model](../inside/SECURITY-MODEL.md)). So a line on the Map is a grant somebody wrote in a source, and a missing line is an agent, a server, a document or a package that agent's code does not import.

## A small namespace, read off the screen

The helpdesk bot takes a question in chat and asks the helpdesk to answer it. We gave the bot and its providers a namespace of their own, one copy of a project on a plane ([Namespaces](../NAMESPACES.md)).

The five blocks in the `helpdesk` namespace below are the bot, the helpdesk, the chat interface and two agents that implement it. The sandbox handles this conversation.

![The Map of a namespace with five agents: the helpdesk's bot, the helpdesk, the chat interface and its two implementors, with the call the bot holds painted on its lines](../pictures/cernanto-ui-map-light.webp)

Read it from the top. The bot is a worker, which is why its block is round at both ends, and the words under its name are the first sentence of its source. Its [source](../../agents/examples/workflows/helpdesk/bot.cern.md) names three things:

```md
Uses:

- examples/workflows/helpdesk
- interfaces/chat
- cernanto/config
```

Each is on the picture. A line runs from the bot down to the helpdesk and another to the chat interface, and `cernanto/config`, one of the platform's own agents, is a circle under the bot. The interface is the hollow block with the dashed edge. Under it stand the agents that implement it, the sandbox chat and the Slack example, each joined to it from a small diamond.

The helpdesk's three circles are its own `Uses:` lines: the folder of handbook pages, `cernanto/llm` and `cernanto/decision`. Under the Slack example, one circle carries Slack's own logo. That is the npm package `@slack/web-api`, with the picture of whoever publishes it, which the plane looks for by itself. The small **Tests** blocks with a check say that the deployed package passed its tests ([Testing](TESTING.md)).

The orange path is a call. The bot waits on the chat for the next message, so it holds one call for as long as it runs, and the Map paints the lines that call runs on: from the bot, through the interface, to the sandbox chat that answers behind it. The `1` on the two blocks is the count of the calls each one holds. Nobody pressed anything for that.

## Follow an invoice to the person who can approve it

The supplier billed €1,860 against a €1,710 order for 60 kilos of coffee. The goods arrived. The price changed. In the [Invoice approval notebook](../../agents/examples/notebooks/invoice-approval.md#4-an-invoice-that-does-not-match), deliver `HK-77812.pdf` and stop when Lior has the question. Switch to **Map** in that namespace.

![Invoice approval has an active call through the chat interface to sandbox chat. Gmail and Slack also implement the email and chat interfaces.](../pictures/cernanto-ui-map-invoice-light.webp)

Follow the orange line from `invoice-approval` to `interfaces/chat` and then to `sandbox/chat`. Slack implements that same interface. The line tells you which provider got this particular call. Select the line to inspect its calls and the contract they use.

We captured this run in a demo namespace called `billing`, with scripted model replies and sandbox providers. The Stripe, HubSpot and PostgreSQL examples are deployed in the same namespace. The invoice desk used none of them. [How to connect the desk to Gmail, Slack and PostgreSQL](../../agents/examples/workflows/invoice-approval/README.md#the-real-form)

Return to the notebook, answer as Lior, then run the `ledgerEntries` cell. Compare the new entry’s ID with the one in the desk’s reply. In our fresh sandbox the desk posted €1,860 as `AP-3004`. Your ID depends on the bills already posted. In Trace, check that the approval came first.

## If you come from n8n, Make, Zapier or Power Automate

On those canvases a block is one step of a run, and a line is what runs next. Here a block is a whole agent, and a line says that one agent uses another. The steps are inside the agent, as the sentences of its source. So the Map has no canvas of steps to wire. It's the picture of a system, closer to what Make calls Make Grid, "a dependency map" that the product draws by itself ([Make](https://help.make.com/introduction-to-make-grid)).

Two things differ from a map you only look at. A line here is what the code is allowed to call, since the compile holds the code to the `Uses:` lines. And the picture is where those lines are changed, as the next part shows.

## Make a system on it

The picture is edited with the mouse, and every change is a draft of a source, the same draft the Source tab keeps ([Writing an agent here](../UI.md#writing-an-agent-here)).

- **A new agent.** Press **+** at the canvas's top right and choose **New agent**. Its block appears in the middle, and the column at the right takes its kind and, in English, what it does.
- **A use.** Pull the **+** on a block's lower edge onto another block, and the first agent uses the second. That is one more `Uses:` line in its draft.
- **Something that is no agent.** Press the same **+**, and a field opens under its block. It lists the plane's agents and the registry's, and it searches the MCP Registry, a directory of public OpenAPI documents and npm for a name you type ([Search and the registry](SEARCH-AND-REGISTRY.md)). Each thing it finds comes with its own picture:

![The Uses field of a source after the word stripe was typed: npm's packages of that name, each with the picture of its publisher](../pictures/cernanto-ui-uses-search-light.webp)

Nothing has reached the plane yet. A draft is this browser's alone, and its agent, where it has one, goes on serving the deployed version. **Deploy n drafts**, at the top right while drafts stand, sends every draft that can go as one deploy. That deploy is a compile like any other: the plane's coding assistant writes the code, a second session writes the tests, and they run live before anything ships ([Inside a compile](../inside/INSIDE-A-COMPILE.md)). So making agents on the Map needs what every compile needs, a coding assistant signed in on the plane.

## Watch it run

The Map follows the calls of the whole namespace over one stream, and paints them as they happen.

- **A line streams** while a call runs on it, and stops when the call ends.
- **A block that holds a call** has an orange edge and the count of its calls, as the bot and the sandbox chat do above.
- **A line whose newest call failed** is red.
- **A call you open**, in a list of calls or in a conversation, lights its route: each line it ran on, with its place in the order and its time.

The **Activity** button turns the layer off. When the connection that tells the calls breaks, as when a laptop slept, the Map takes it up again by itself, and the button says **Reconnecting…** until it has.

A click on a line opens the connection in the column: who uses whom, which agent answered where an interface stands between them, the calls on that line, and the contract of what is used ([Contracts](../inside/CONTRACTS.md)):

![A line chosen on the Map: the bot uses the chat interface, with the calls on that line and the interface's contract in the column](../pictures/cernanto-ui-map-connection-light.webp)

The Map shows what runs now and what the page last read. It keeps no history of its own: a call's record is its trace, kept as [Traces](../run/TRACES.md) says, and an agent whose traces are off, as the platform's own are, tells the Map nothing.

Try the [Helpdesk notebook](../../agents/examples/notebooks/helpdesk.md) with the sandbox chat. The bot is already waiting when you open the Map. Send Noa’s question from the notebook and follow the bot’s call to the helpdesk in Trace. When the answer is in chat, the line to the chat service is active again. The bot is waiting for the next question.

## Read a large namespace

The namespace below holds forty-one of our examples. A picture of more than twelve agents is drawn compact, the agents and their lines alone:

![The Map of a namespace of forty-one agents, drawn compact, with the Prefix card and the legend beside it](../pictures/cernanto-ui-map-namespace-light.webp)

The column beside the picture holds the legend: every shape, line and mark of the Map with its name. It stands open until you close it at its head, and **Legend** in the Map's menu opens it again.

Three things make a large namespace readable.

**The filters** at the top left light the agents they count: Active, Failed, Waiting and Drafts.

**Prefix**, the card under the filters, narrows the picture to the agents you work on. It lists the prefixes the agents' ids share. Tick `connections`, and the Map draws the agents under `examples/connections/` and no other block, in full again:

![The Map narrowed to the examples on real services: each npm package, OpenAPI document and MCP server an agent uses, with the logo of its own site](../pictures/cernanto-ui-map-connections-light.webp)

What is ticked is part of the page's address, so a link you copy opens the same picture for a colleague.

**A click** on a block opens the agent in the column: its kind, what it does, written where it is read, and its newest calls. The agent you choose is drawn in full even on a compact picture:

![An agent chosen on the Map: the helpdesk's block with what it uses, and its source's words in the column](../pictures/cernanto-ui-map-agent-light.webp)

## Where it stops

The Map draws one namespace, and no id reaches another namespace, so the page of every namespace has none. A block can't be dragged or placed: the layout is the Map's, which is what keeps two people looking at the same picture. And it draws agents, never the steps inside one. To see what an agent did on one call, open the call: its Trace reads as a conversation ([Watching and debugging](../run/WATCHING-AND-DEBUGGING.md)).

## Try it

With a plane running ([Quickstart](../../README.md#quickstart)) and a clone of the examples, from its `agents` folder:

```sh
cernanto namespace create support
cernanto deploy examples/workflows/helpdesk/bot -n support
cernanto ui
```

In the UI, choose `support` in the top bar, then **Map** in the rail. Click the line from the bot to the chat interface, and read which agent answered behind it. Then tick and untick `interfaces` in the Prefix card. To see a line stream, [put the helpdesk in your chat](../../agents/examples/workflows/helpdesk/README.md) and ask it a question.

## The screen, rule by rule

**Map**, the first button of the rail, draws one namespace on one screen. Every agent is a block. A line runs from each agent down to each agent it uses, and from each interface down to the agents that implement it. Nothing is placed by hand: the same agents and lines always make the same picture. It shows at a glance what `cernanto ls`, `calls`, `contract` and `source` say in words: a connection that should be there and is not, one that should not be there and is, and an agent that nothing uses.

- **A block** carries its agent's picture, its name and its kind. Three kinds have a shape of their own: a worker's block is round at both ends, an interface's is hollow with a dashed edge, and a module's has a bar inside each end. A picture of twelve agents or fewer is drawn in full, where it fits the screen at a size you can read: each block says what its agent does, everything an agent uses that is no agent of the namespace (an MCP server, an OpenAPI document, an npm package, a file, a platform agent) is a circle under it, with the logo of its own site or of whoever publishes it where the plane finds one, the mark of its kind then standing before its name, and where its source has a `## Tests` part its tests are a small block at its right, **Tests**, with a check once the deployed package passed them. An agent whose source says nothing of its tests has no such block: a small mark with a plus at its edge, there under the pointer and on the chosen agent, opens the tests to write, and their block comes with their first words. Every other picture is drawn compact, the agents and their lines alone, and the agent you choose is drawn in full there too: its tests beside it and its circles in its own row, laid over the picture, so nothing moves. **Compact**, in the menu at the canvas's top right, switches between the two.
- **An agent's tests are drawn as the agent is.** What the `## Tests` part of a source uses leaves the lower edge of the **Tests** block: a line of round dots down to each agent the tests use, and a circle under the tests for what is no agent. An agent that the tests replace with a mock (`Mocks:`) is one the agent itself uses, so a mock is no block of its own: the agent's own line to it carries the word `mock`, and so does the circle of a platform agent.
- **A line** is a grant: it is there because a `Uses:` or an `Implements:` line names the agent. Each line has a point of its own at both ends. A line from an interface leaves from a small diamond: filled, with the word `default` beside it, for the implementor the interface's `default` setting names, and hollow for every other. With no such setting no agent is the default.
- **The calls paint the lines, as they happen.** The Map follows the calls of the whole namespace: a line streams while a call runs on it, a block has an orange edge that breathes and the count of its calls while its agent holds one, and both stop when the call ends. The count rises and falls with the calls where the agent's traces are kept; for an agent whose traces are off it is the count of the last reading. Nothing is pressed for it. An agent that was not running when a call reached it is followed from the moment its copy serves, and the platform's own agents, whose traces are off, tell nothing. A line whose newest call failed is red, and a line that carried a call when the page was last read keeps a still band. The lists and the counts in the column are of that reading, whose moment the top bar tells: a press on that time reads again. When the connection that tells the calls breaks, as when a laptop slept or the plane was started again, the Map takes it up again by itself and reads the calls again, and the **Activity** button says **Reconnecting…** until it has. The **Activity** button turns the layer off.
- **A click chooses**, and the right column shows what was chosen. The column stays where it is, and its button stays in the top bar: with nothing chosen it holds the namespace, its agents and connections in a few figures, and the legend, which stands open until you close it. An agent opens its panel: its kind and what it does, written where it is read, its newest calls, and a press that leads to the agent's own screen, where its tabs are. A line opens the connection: who uses whom, which agent answered where an interface stands between them, the calls on that line among the calls that were read, the contract of the agent used, with the functions called on this connection marked, and one box, **Tests mock this agent**. An agent's tests open with how the deployed package's tests stand, and with their own text. A call that you open, in a list of calls or in a conversation, lights its route on the Map: each line it ran on with its place in the order and its time, red where a call failed. A second click, a click on the ground, or `Esc` lets go. What is chosen is kept in sight, clear of the small map and the card at the canvas's corners: a block you pressed is moved the least that shows it whole, and one that stood out of sight, an agent you just made or one opened from a list, is brought to the middle.
- **The filters** at the top left light the agents they count: Active, Failed, Waiting and Drafts. The list of agents has the same filters.
- **Prefix**, the card under the filters, narrows a large namespace to the agents you work on. It lists the prefixes the agents' ids share, each with the number of agents under it, and a prefix under another stands indented below it. Tick `payments`, and the Map draws the agent `payments` and every agent under `payments/` as blocks, and no other block; tick as many as you need, and untick them all for the whole namespace. An agent outside the ticked prefixes that a drawn agent uses is a circle under that agent, with its own picture and nothing below it, as a platform agent is: a click on it opens the connection, it is taken away and put back as any use is, and a line pulled onto it is a use of that agent, as on its block. A block that agents outside the ticked prefixes use says how many, at its upper edge, and names them under the pointer. An agent you open from the top bar's field or from a link is drawn while it is chosen, whatever is ticked. The card shows eight lines and scrolls for the rest, and its arrow folds it to a small button that still counts the ticks; a namespace with nothing to choose between has no card, unless a prefix is ticked in it. What is ticked is part of the page's address, so a copied link opens the same picture, and an address that names no prefix is the whole namespace. The browser keeps what the Map was left with for each namespace, and the page's own ways to the Map, the rail's button and the namespace chooser, open on it.
- **The picture is edited with the mouse**, and every change is a draft of a source, the draft the Source tab keeps. What a source uses and implements, and what its tests use and mock, is changed on the picture and nowhere else on this screen: the column writes the text. Pull the **+** on a block's lower edge onto another block, and the first agent uses the second. Let it go over the ground, and the field that adds opens there, **New agent** first. Press it, and the same field opens under its block, or over it where the canvas ends under it, with **Implement an OpenAPI document** among its first lines; the document an agent implements is a small mark on its block, which a click chooses. The **+** under an agent's **Tests** does the same for the tests: pulled onto a block, the tests use that agent, and pressed, it adds what the tests use. A file is added by choosing it on the computer, and the panel of a file opens it, replaces it and gives it another path. A chosen line carries an **×** that takes the use away, and a chosen block a bin: a draft that was never deployed is discarded and leaves the picture at once, and a line at the canvas's top offers **Put back** until it is closed, the next deploy or the Map is left, and an agent of the plane is deleted through the same window its menu opens (`cernanto delete`). A block that cannot take a pulled line is dimmed and says why under the pointer, a circle among the sources included, which a compile refuses.
- **Deploy n drafts**, at the top right while drafts stand, sends every draft that can go as one deploy, as `cernanto deploy` of several agents does: the sources and the files they name go up together. A deploy carries one file at a place: two lines that name the same file, of two drafts or of one source and its tests, send it once where the bytes are the same, a file you chose stands over the copy a package carries, and two different files you chose hold the deploy until you choose one for both. A folder goes as its line holds it, so two drafts that hold one folder with different files in it wait until they agree. A draft written as a new agent waits where an agent of the plane holds its id. A draft that waits says why in its own panel. Two acts of the page reach the plane at once and are no drafts: the delete of a deployed agent, and **Make default now** on a line from an interface (`cernanto config`).
- **The keys** act while the picture has the focus, which a click on it gives: `Tab` goes through the blocks and their own buttons, `Enter` chooses a block and presses a button, the arrows walk from the chosen block to the first agent it uses, the first that uses it and its neighbours in the row, and `Delete` does what the × and the bin do. **Legend**, in the canvas's menu, opens the legend in the namespace's panel: every shape, line and mark with its name.

The agent's menu gains **Duplicate** on every screen: a new draft with the same source and the files it names, under the first free id. The page of every namespace has no Map, since no id reaches another namespace.

## Where to go next

- [The web UI](../UI.md), for every other screen, each beside the command that does the same.
- [Watching and debugging](../run/WATCHING-AND-DEBUGGING.md), for one call read step by step.
- [Interfaces](INTERFACES.md), for the hollow block and the diamonds under it.
- [Testing](TESTING.md), for the **Tests** block and a mock on a line.
- [Namespaces](../NAMESPACES.md), for the copies of a project that each have a Map of their own.
- [A namespace kept in git](../run/GIT.md), for committing what the Map shows.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
