# Support follow-up: tell the team, wait for a person, remind once

A support ticket comes in. Someone has to read it, tell the right team, and check later that a person answered. This agent does those three things. It runs on the sandbox, so it needs no account. It asks a model once for each ticket, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Installing it brings what it works on: the sandbox's customer records, which hold the tickets, and the sandbox's chat, which holds the teams' channels.

```
$ cernanto deploy examples/workflows/support-follow-up
```

## 2. Read its source

Find the sentence about a response that was already on the ticket. Would that still count if it arrived before the team was told?

```
$ cernanto source examples/workflows/support-follow-up
```

## 3. A ticket that a person answers

The first call follows ticket T-7004, a customer charged twice. It tells the Finance team on its channel and waits, so its cell stays open. The second call is a person answering on the ticket. The first then answers how it ended.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7004 responseWindowMinutes:=5 &
$ cernanto call examples/sandbox/crm recordResponse ticketId=T-7004 responder=rami message="Refund of the second charge is on its way, sorry about that."
$                                                       # the desk answers how it ended
{"category":"billing","team":"Finance","channel":"#finance","outcome":"response"}
```

Read the ticket back from the CRM. Find Rami’s reply under `responses`. If you run this exercise again, the desk can see that reply immediately and skip the wait.

```
$ cernanto call examples/sandbox/crm getTicket id=T-7004
```

## 4. Which response window wins?

Read the desk’s setting. If it’s empty, the default is two days. The next call gives one minute. How long will the team have?

```
$ cernanto config examples/workflows/support-follow-up response-window-minutes
```

Leave `T-7003` unanswered and look for the original post and a single reminder in the channel.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7003 responseWindowMinutes:=1
$ cernanto call examples/sandbox/chat read chat="#support"
```

The request’s minute wins. It applies to this call alone. The code checks the setting only when a call leaves out the window, then uses two days if neither gives one. [Where the desk keeps its rules, teams and settings](https://cernanto.com/docs/settings-and-files#one-agent-three-places)

## 5. Crash the desk after it posts

Start ticket `T-7005` in the sandbox. The `&` keeps the call open. Read `#engineering` until you see the post for this ticket. While the desk is waiting for a response, run the crash cell yourself. **Run all** pauses before the crash.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=1 &
$ cernanto call examples/sandbox/chat read chat="#engineering"
$ cernanto crash examples/workflows/support-follow-up
$                                                       # the original call answers
{"category":"technical","team":"Engineering","channel":"#engineering","outcome":"reminder"}
$ cernanto call examples/sandbox/chat read chat="#engineering"
$ cernanto trace examples/workflows/support-follow-up
```

Leave the ticket unanswered. When the original call finishes, look for one new post and one reminder for `T-7005`. The trace should show a single classification. The new process reused the recorded answer and the first post.

## What this shows

- **The source reads like the job.** Classify, tell the team, wait, remind once.
- **A wait of two days is one sentence.** While it waits nothing runs, and a restart of the plane in the middle changes nothing: the call goes on from where it was.
- **The model is asked for one thing.** Which of three categories the ticket is. The team for a category comes from a table in a file, `teams.json`, that the code reads.
- **The team is told through an interface.** Here the sandbox's chat answers it. A setting moves it to Slack.

## Where to go next

- [The desk's own screen](#/agents/examples/workflows/support-follow-up?tab=trace) shows each ticket as a conversation: the ticket read, the judgment, the post, the wait.
- [Helpdesk](helpdesk.md) answers questions in the same chat from a handbook.
- [Examples](index.md) is the list of every example, with what each one shows.
