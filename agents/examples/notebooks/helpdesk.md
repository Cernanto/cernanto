# Helpdesk · What if the handbook has no answer?

Noa wants to know how much leave she gets and how to get on the office Wi-Fi. Only one answer is in the handbook. What will happen to the second question?

Use a [connected assistant](#/settings/assistant) and simulated chat. The bot starts listening when you install it. Press **Shift+Enter** to step through.

## 1. Start the bot

Installing the bot brings the agent that answers, and starts the bot on the channel `#support`.

```
$ cernanto deploy examples/sandbox/chat examples/workflows/helpdesk/bot
```

## 2. Ask in the channel, as a person

Run the Map. The trailing slash brings the desk and its bot into one view. Which one waits for messages? Which one can read the handbook?

```
$ cernanto map examples/workflows/helpdesk/
```

Send Noa’s question once. **Transcript** waits up to a minute for the question and reply. Look for 25 days and `holidays.md`. If the model needs longer, rerun only Transcript.

```
$ cernanto call examples/sandbox/chat send account=noa chat="#support" text="@acme how many days of leave do I get a year?"
$ cernanto call examples/sandbox/chat transcript chat="#support" minMessages:=2
```

---

## 3. Who reads the handbook?

The first program answers questions from the handbook. The second watches the chat and sends each question to the first.

```markdown
Uses:

- file:helpdesk/docs/
- cernanto/decision
- cernanto/llm
```

The model picks pages and drafts the answer. The program handles an empty selection and passes the unanswered question to a person.

```
$ cernanto source examples/workflows/helpdesk
$ cernanto source examples/workflows/helpdesk/bot
```

When no handbook page answers a question, the desk can decline it.

```ts
if (chosen.length === 0) return unanswered();
```

[See the surrounding TypeScript](#/agents/examples/workflows/helpdesk?tab=code&file=code/index.ts&line=57)

---

## 4. Crash the bot between questions

Will Noa get the leave answer twice? Check [the bot’s trace](#/agents/examples/workflows/helpdesk/bot?tab=trace) for the next wait after its reply. **Run all** pauses before the crash. Run that cell yourself, then wait for the replacement to be ready on the same version.

```
$ cernanto crash examples/workflows/helpdesk/bot
$ cernanto call examples/sandbox/chat send account=noa chat="#support" text="@acme what is the wifi password in the Berlin office?"
$ cernanto call examples/sandbox/chat transcript chat="#support" minMessages:=4
$ cernanto call examples/sandbox/chat transcript chat="#triage" minMessages:=1
```

Send the Wi-Fi question once. Check for two questions and two replies in `#support`. Only the Wi-Fi question should reach `#triage`. If the model takes longer than a minute, repeat just the transcript cells.

The worker records its position after each message. After the crash, the replacement picks up there and reuses the recorded result of the send. Check the messages in the chat service to see whether anyone got a duplicate.

---

## 5. Which pages did the model see?

Ask the underlying helpdesk directly. For the first question, look for Dana Swope and `expenses.md`. For the second, look for `answered: false` and a null page.

```
$ cernanto call examples/workflows/helpdesk ask question="Who approves an expense above five thousand euros?"
$ cernanto call examples/workflows/helpdesk ask question="What is the Wi-Fi password in the Berlin office?"
```

Open [the helpdesk’s calls](#/agents/examples/workflows/helpdesk?tab=calls) and select each question. In **Details**, compare the pages the filter considered with the pages it passed to the answer writer. When the filter selects nothing, the code can answer immediately. Did the second call reach the writer? [How the code chooses the model’s context](https://cernanto.com/docs/what-a-model-sees#what-the-code-hands-a-judgment)

---

## Make it yours

In a separate editable checkout, place your handbook in `examples/workflows/helpdesk/docs/`. To shorten replies, add “in at most two sentences” to the rule for answering. Deploy the task. The running worker can use the new policy on the next question.

<!-- lab edit examples/workflows/helpdesk.cern.md
the answer from those pages and name that page.
=>
the answer from those pages, in at most two sentences, and name
that page.
-->

```
$ cernanto deploy examples/workflows/helpdesk
$ cernanto call examples/workflows/helpdesk ask question="How do I book leave?"
{"answered":true,"answer":"Book it in the calendar, in whole or half days, and your manager approves it.","page":"holidays.md"}
```

> Try an expense question in your own words. Check which page the desk cites. Then look for the message in **#triage** when the handbook has no answer.

---

**[Let a router choose between desks](chat-router.md)** · [All examples](index.md)
