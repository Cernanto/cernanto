# The Map: every agent and what it uses on one screen, drawn from the sources that run

[Documentation](../README.md) · [Project README](../../README.md)

Say you take over a support desk's agents on a Monday. Three people wrote the eleven agents now running. Your only diagram is a photo of a whiteboard from October. On Friday night a customer's question went unanswered. Which agent follows the support channel? Which other agents does it call? Did Friday's change give it access to something it shouldn't use?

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

We captured this run in a demo namespace called `billing`, with scripted model replies and sandbox providers. The Stripe, HubSpot and PostgreSQL examples are deployed in the same namespace. The invoice desk used none of them. [How to connect the desk to Gmail, Slack and PostgreSQL](../../agents/examples/workflows/PROVIDERS.md#invoice-approval)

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

## Choose what to show

Run `cernanto map` in a terminal or a [notebook cell](NOTEBOOKS.md#follow-a-call-on-the-map). The terminal lists connections. A notebook draws them on the same live canvas as the full Map.

| Command                                        | What you see                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------- |
| `cernanto map examples/basics/greeting`        | Greeting, its direct callers, the agents it uses and the agents that implement it |
| `cernanto map examples/workflows/`             | Every agent under that path                                                       |
| `cernanto map examples/workflows/ interfaces/` | Both groups, with each agent shown once                                           |
| `cernanto map`                                 | The whole namespace                                                               |

A trailing slash selects a group. For example, `shop/` includes `shop` and `shop/cart`. It skips `shopping`. Give one exact ID or end every path with a slash. In a terminal, add `-n <namespace>` to choose the namespace.

- **Uses** lists the agents and external resources the agent can use. **Used by** lists the agents that depend on it directly.
- **Implements** names the interfaces or API documents the agent implements. **Implemented by** lists the agents that implement an interface.
- **Links** lists the modules that run inside this agent. For a module, **Composed into** lists the agents whose latest deployed versions contain it. A host can include a module through an interface without naming the module directly.

Add `-o json` to get the deployed agents and edges. If an edge crosses the selection boundary, `outside` tells you which end lies outside the group, `from` or `to`. For functions, inputs, results and TypeScript declarations, use `cernanto contract <agent-id>`.

The API serves the same graph at `GET /v1/map`. Use `?agent=examples%2Fbasics%2Fgreeting` for one agent or repeat the prefix parameter for groups, as in `?prefix=examples%2Fworkflows&prefix=interfaces`. The API takes each prefix without the trailing slash. Use `GET /v1/agents/{agentId}/contract` for the contract and `GET /v1/agents/{agentId}` for the deployed agent’s identity.

## Read a large namespace

The Map opens in full view. To see just the agents and their connections, open the menu in the upper right and select **Compact**. The browser remembers your choice for each namespace.

![Compact Map of the example agents with the Prefix card and namespace legend](../pictures/cernanto-ui-map-namespace-light.webp)

The column beside the picture holds the legend: every shape, line and mark of the Map with its name. It stands open until you close it at its head, and **Legend** in the Map's menu opens it again.

Three things make a large namespace readable.

**The filters** at the top left light the agents they count: Active, Failed, Waiting and Drafts.

Use **Prefix** under the filters to focus on one part of the system. Select `connections` to show only the agents under `examples/connections/`. If Compact is on, turn it off to see the dependencies shown below.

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

In the UI, choose `support` in the top bar, then **Map** in the rail. Click the line from the bot to the chat interface, and read which agent answered behind it. Then tick and untick `interfaces` in the Prefix card. To see a line stream, [put the helpdesk in your chat](../../agents/examples/notebooks/helpdesk.md) and ask it a question.

## The screen, rule by rule

Choose **Map**, the first button on the rail, to see one namespace. Each agent appears as a block. Lines run down from an agent to the agents it uses, and from an interface to its implementors. The layout is automatic. The same agents and connections always appear in the same places.

The Map shows the information you can get from `cernanto map`, `ls`, `calls`, `contract` and `source`. Use it to spot a missing connection, an unexpected one or an agent that nothing uses.

- **Read a block.** Each block shows the agent’s picture, name and type. Workers have rounded ends. An interface is hollow with a dashed edge. A module has a bar inside each end.
- **Full view.** By default, each block also describes what the agent does. Circles below it show dependencies outside the namespace, including MCP servers, OpenAPI documents, npm packages, files and platform agents. If the plane finds a site or publisher logo, the circle shows it and the symbol for the dependency type appears before the name.
- **Compact view.** Choose **Compact** in the upper-right menu to show just the agents and their lines. Select an agent to see its tests and dependencies. They appear over the diagram so nothing else moves.
- **Tests.** An agent with a `## Tests` section has a **Tests** block on its right. A check mark means the deployed package passed those tests. If the agent has no tests, point to it or select it and click the small plus on its edge. The tests appear as soon as you start writing.
- **Test dependencies.** Dotted lines run from the lower edge of **Tests** to the agents named as dependencies in `## Tests`. Circles below the tests show other dependencies. If the tests replace an agent with a mock (`Mocks:`), look for `mock` on the existing line to that agent or on the circle for a platform agent. A mock has no separate block.
- **Connections.** Each line corresponds to a `Uses:` or `Implements:` entry and has its own point at each end. Lines from an interface start at a diamond. A filled diamond labeled `default` marks the implementor named by the interface’s `default` setting. Other diamonds are hollow. If the setting is empty, there’s no default.
- **Live calls.** The Map follows the whole namespace automatically. While a call runs, its line moves and the agent’s orange border pulses. Both stop when the call ends. If an agent wasn’t running, the Map starts following it when its copy begins serving. The call count on each agent updates live when tracing is on. With tracing off, you see the count from the last refresh. Platform agents with tracing off send no live updates.
- **Activity.** A red line means the most recent call failed. A stationary band marks a line that carried a call at the last refresh. The lists and counts in the side panel also reflect that refresh. Click the time in the top bar to refresh them. If the connection drops, for example after your laptop sleeps, the Map reconnects and reloads the calls. **Activity** shows **Reconnecting…** until it finishes. Click **Activity** to turn off this layer.
- **Select an item.** The right panel stays in place, with its button in the top bar. With nothing selected, it shows namespace totals for agents and connections, plus the legend. The legend stays open until you close it. Select an agent to see its type, description, recent calls and a link to its tabs. Select its tests to read their text and the results for the deployed package.
- **Inspect a connection.** Click a line to see who calls whom and, for an interface, which agent answered. The panel shows the calls on that line from the last refresh and the contract of the agent being called. It marks the functions used on this connection and includes the **Tests mock this agent** checkbox.
- **Follow a call.** Open it in a list or conversation to highlight its route. Each line shows its place in the call sequence and its duration. Failures appear in red. To clear the selection, click again, click empty space or press `Esc`. The Map moves a selected block just enough to keep it visible and clear of the corner controls. The Map centers a newly created agent or one you open from a list if it was off screen.
- **Filters.** At the top left, Active, Failed, Waiting and Drafts highlight the agents they count. The agent list has the same filters.
- **Prefix.** The card below the filters groups agents by the prefixes in their IDs. Each prefix shows an agent count. Nested prefixes are indented. Select `payments` to show just `payments` and the agents under `payments/`. Select as many prefixes as you need. Clear them all to see the whole namespace.
- **Outside the selected prefixes.** If an agent uses another agent outside the selection, that dependency appears as a circle with its own picture and nothing below it, just like a platform agent. Click the circle to inspect the connection. You can remove or restore it like any other dependency, or drag a line onto the circle to use the agent. The top edge of a block counts callers outside the selection. Hover there to see their names. An agent you open from the top bar or a link stays visible while selected, regardless of the filters.
- **Keep or share a view.** The Prefix card shows eight lines at a time. Scroll for more. Its arrow collapses it to a button that still shows the number selected. If there’s no choice of prefixes, the card appears only when a prefix is selected. A copied URL includes the selected prefixes. A URL without prefixes opens the whole namespace. The browser remembers your last view for each namespace when you return through the rail or namespace chooser.
- **Edit the Map.** The Map and the Source tab share the same draft. On the Map, use the canvas to change what an agent uses and implements, what its tests use and what they mock. Use the side column to edit the text.
- **Connect agents.** Drag the **+** on the lower edge of one block to another block. The first agent now uses the second. If a block can’t accept a connection, it dims. Hold the pointer over it to see why. One possible reason is a cycle between sources, which the compiler rejects.
- **Add an agent or an API.** Drop the **+** on empty space to open the field there, with **New agent** first. You can also click the **+** to open the field below that block, or above it if there’s no room below. **Implement an OpenAPI document** is near the top. If an agent implements a document, click the small mark on its block to select the document.
- **Connect tests.** Drag the **+** under **Tests** to another block to let the tests use that agent. Click the **+** to choose what to add.
- **Add a file.** Choose a file on your computer. Use its panel to open it, replace it or change its path.
- **Remove a connection or block.** Select a line and click **×** to remove the dependency. Select a block to see its bin. If you discard a draft you never deployed, its block disappears immediately. You can choose **Put back** at the top of the canvas until you close the notice, deploy again or leave the Map.
- **Two actions take effect immediately.** Deleting a deployed agent opens the same confirmation as its menu (`cernanto delete`). Choosing **Make default now** on an interface line changes the configuration (`cernanto config`). Neither action waits for a draft deployment.
- **Deploy n drafts** appears at the top right when you have drafts. It sends all ready drafts together, including their sources and files, just like `cernanto deploy` with several agents. If a draft has to wait, its panel explains why.
  - If two drafts, or a source and its tests, use identical bytes at the same path, the deploy sends the file once. A file you choose takes precedence over the packaged copy.
  - If you choose different files for the same path, select one file for both uses before deploying. If two drafts include the same folder, its contents must match.
  - If a new agent’s ID already belongs to a deployed agent, the draft waits.
- **Use the keyboard.** Click the canvas to give it focus. Use `Tab` to move through blocks and buttons. Press `Enter` to select a block or activate a button. The arrows move to the first agent the selected block uses, the first agent that uses it or its neighbors in the row. `Delete` works like the × or the bin.
- **Legend** in the canvas menu opens a key to every shape, line and mark in the namespace panel.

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
