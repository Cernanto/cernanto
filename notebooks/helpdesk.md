# Helpdesk: a bot in the team's chat that answers from your handbook

Two agents. One answers a question from the pages of a handbook and names the page, or says that the handbook does not answer it. The other follows the support channel and answers every message that addresses it. They run on the sandbox's chat, so they need no account. They ask a model, so they need a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install them

Installing the bot brings the agent that answers, and starts the bot on the channel `#support`.

```
$ cernanto deploy examples/workflows/helpdesk/bot
```

## 2. Read the two sources

The first is the one that answers: the handbook is a folder of files it is granted. The second is the bot, a worker: it follows the channel for as long as it runs.

```
$ cernanto source examples/workflows/helpdesk
$ cernanto source examples/workflows/helpdesk/bot
```

## 3. Ask in the channel, as a person

Use a disposable examples namespace with sandbox chat. Open [the bot on the Map](#/map?agent=examples/workflows/helpdesk/bot) and follow the active line through the chat interface to `examples/sandbox/chat`. The worker is waiting for a mention. If you see another provider, switch to a fresh demo before continuing.

Send Noa’s question once. Note the message ID, then repeat just the read until you see the bot’s reply under that ID. Look for 25 days and `holidays.md`.

```
$ cernanto call examples/sandbox/chat send account=noa chat="#support" text="@acme how many days of leave do I get a year?"
$ cernanto call examples/sandbox/chat read chat="#support"
```

## 4. Crash the bot between questions

Will Noa get the leave answer twice? Check [the bot’s trace](#/agents/examples/workflows/helpdesk/bot?tab=trace) for the next wait after its reply. **Run all** pauses before the crash. Run that cell yourself, then wait for the replacement to be ready on the same version.

```
$ cernanto crash examples/workflows/helpdesk/bot
$ cernanto call examples/sandbox/chat send account=noa chat="#support" text="@acme what is the wifi password in the Berlin office?"
$ cernanto call examples/sandbox/chat read chat="#support"
$ cernanto call examples/sandbox/chat read chat="#triage"
```

Send the Wi-Fi question once. Repeat only the reads while the bot works. Check the two message IDs in `#support`. Each should have one reply. Only the Wi-Fi question should reach `#triage`.

The worker remembers its position after each message. Its journal lets the replacement recover that position and reuse the completed send. The chat service kept the messages, so you can check the result independently.

## 5. Which pages did the model see?

Ask the underlying helpdesk directly. For the first question, look for Dana Swope and `expenses.md`. For the second, look for `answered: false` and a null page.

```
$ cernanto call examples/workflows/helpdesk ask question="Who approves an expense above five thousand euros?"
$ cernanto call examples/workflows/helpdesk ask question="What is the Wi-Fi password in the Berlin office?"
```

Open [the helpdesk’s calls](#/agents/examples/workflows/helpdesk?tab=calls) and select each question. In **Details**, compare the pages offered to the filter with the pages handed to the answer writer. When the filter selects nothing, the code can answer immediately. Did the second call reach the writer? [How the code chooses the model’s context](https://cernanto.com/docs/what-a-model-sees#what-the-code-hands-a-judgment)

## What this shows

- **The answers come from your files.** The handbook is a folder beside the source. Change the pages and deploy, and the answers change.
- **The bot is a worker on a feed.** It waits for the next message that addresses it. Nothing looks at the channel on a clock.
- **It knows when to hand over.** A question the handbook does not answer goes to a person, and the asker is told so.

## Where to go next

- [The bot's own screen](#/agents/examples/workflows/helpdesk/bot?tab=trace) shows its run: a wait, a message, the answer, the next wait.
- [Chat router](chat-router.md) puts this helpdesk behind one front desk with two other handlers.
- [Examples](index.md) is the list of every example, with what each one shows.
