# Support follow-up · One alert or a duplicate?

Maren’s browser crashes when she exports a report. She opens ticket T-7005. Crash the desk after it posts to Engineering, then count the messages when it comes back.

Use your connected model and simulated chat in a fresh namespace. Leave the ticket unanswered. The experiment takes about a minute. A crash interrupts other calls to this desk.

## 1. Read the rule

> If nobody responds within the response window, send the team one reminder on the same channel.

```
$ cernanto deploy examples/sandbox/chat examples/workflows/support-follow-up
$ cernanto source examples/workflows/support-follow-up
```

In the program, `Uses:` lists what the desk can access. Here are three of those lines.

```markdown
- cernanto/decision
- file:support-follow-up/teams.json
- interfaces/chat
```

The model picks a category. The file `teams.json` maps **technical** to **Engineering**. The chat interface delivers the message. Code controls the wait and reminder.

---

# 2. Interrupt the desk

Locate **Crash** before starting. Step through with **Shift+Enter**. Run all pauses before the crash. The live answer appears in the first cell. **Should show** is an example for comparison.

1. Run the first **Follow up** cell once. Leave it running while you work. In a terminal the `&` runs it in the background.
2. Check which team the model picked. If it didn’t pick Engineering, replace `#engineering` with the channel shown in the call. Run **Transcript** to see the first alert.
3. As soon as the post appears, run **Crash**. You have one minute from that post. Wait for the original cell to finish on its own.
4. Run the last **Transcript** and **Trace** cells. If you missed the window, the call may already have finished. A fresh namespace gives you an empty channel.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=1 &
$ cernanto call examples/sandbox/chat transcript chat="#engineering" minMessages:=1
$ cernanto crash examples/workflows/support-follow-up
$ # the original call completes
{"category":"technical","team":"Engineering","channel":"#engineering","outcome":"reminder"}
$ cernanto call examples/sandbox/chat transcript chat="#engineering" minMessages:=2
$ cernanto trace examples/workflows/support-follow-up
```

**Read the last Transcript.** Look for a post starting with “New technical ticket” and a second post starting with “Reminder”. Two original alerts would mean the desk repeated its work.

| Check                          | Expected after recovery |
| ------------------------------ | ----------------------- |
| Original alert                 | 1                       |
| Reminder                       | 1                       |
| Model classifications in Trace | 1                       |

**Where is the crash?** Look for “A new process is ready” in the Crash cell. Trace shows the work of the original call, so it can look uninterrupted. Find one **Decide which** request there. Running the `followUp` cell again starts a separate call.

In one recorded trial the original request took 71 seconds. The replacement reused the recorded classification and post. If an external service acts but its reply never reaches the journal, the receiving service needs its own duplicate protection.

---

# 3. Answer before the reminder

Rami handles a different ticket, **T-7004**, about a double charge. Start Follow up, then act as Rami with **Record response**. Go back to the waiting cell and check **Outcome**.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7004 responseWindowMinutes:=5 &
$ cernanto call examples/sandbox/crm recordResponse ticketId=T-7004 responder=rami message="The second payment is being refunded."
$ # original request
{"category":"billing","team":"Finance","channel":"#finance","outcome":"response"}
$ cernanto call examples/sandbox/crm getTicket id=T-7004
```

**Expect response.** The ticket already has Rami’s reply. An early reply counts, so a new follow-up can finish immediately.

The compiled check reads the ticket before opening a new wait.

```ts
if (ticket.responses.length > 0) return { ...result, outcome: 'response' };
```

[See the surrounding TypeScript](#/agents/examples/workflows/support-follow-up?tab=code&file=code/index.ts&line=156)

## Did both calls finish?

Find **Active in**. If a call is still waiting, open the desk from its row and check the latest call before you start another.

```
$ cernanto ls examples/workflows/support-follow-up
```

## 4. Check the response window

```
$ cernanto config examples/workflows/support-follow-up response-window-minutes
```

An empty setting means two days. The one-minute argument in Maren’s call took precedence for that call alone. [Follow the setting into the program](https://cernanto.com/docs/settings-and-files#one-agent-three-places).

---

## Make it yours

In [a practice copy](index.md#make-a-recipe-your-own), try adding “and tell the triage channel that the ticket is still open” to the reminder sentence. Deploy your copy with a model and use an unanswered ticket. The following terminal commands assume an editable checkout in the current workspace. Check for the additional message in `#triage`.

<!-- lab edit examples/workflows/support-follow-up.cern.md
window, send the team one reminder on the same channel.
=>
window, send the team one reminder on the same channel and tell the
triage channel that the ticket is still open.
-->

```
$ cernanto deploy examples/workflows/support-follow-up
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=1
{"category":"technical","team":"Engineering","channel":"#engineering","outcome":"reminder"}
$ cernanto call examples/sandbox/chat read chat="#triage"
[... {"from":{"id":"@acme"},"text":"Ticket T-7005 is still open: Engineering was reminded on #engineering."}]
```

---

**[Find out who enforces a refund deadline](refund-desk.md)** · [All examples](index.md)
