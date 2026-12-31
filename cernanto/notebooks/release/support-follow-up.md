# 16 · Interrupt a support call

Maren opens ticket T-7005 because her browser crashes when she exports a report. The desk alerts Engineering and waits. If the desk itself crashes, does Engineering get the alert twice?

The browser demo runs a compiled copy of the desk with simulated chat and sample model replies. On your own platform, use a practice workspace with simulated chat and connect a model. You need a coding assistant for the final edit. A crash interrupts other calls to this desk.

## 1. Read the rule

```
$ cernanto deploy examples/sandbox/chat examples/workflows/support-follow-up
$ cernanto source examples/workflows/support-follow-up
```

The model classifies the ticket. The team file maps a technical problem to Engineering. The program decides how long to wait and when to send a reminder.

## 2. Interrupt the desk

Leave Maren’s ticket unanswered. In this exercise the desk waits twelve seconds for a reply. If you step through the cells, run **Crash** as soon as the first post appears in **Transcript**. If you choose **Run → Run all cells**, the notebook interrupts the desk for you.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=0.2 &
$ cernanto call examples/sandbox/chat transcript chat="#engineering" minMessages:=1
$ cernanto crash examples/workflows/support-follow-up
$ # the original call completes
$ cernanto call examples/sandbox/chat transcript chat="#engineering" minMessages:=2
$ cernanto trace examples/workflows/support-follow-up
```

Look for one alert and one reminder in the last transcript. Find the single classification in the trace. The desk recorded the alert before the crash, so it could resume the wait.

If you repeat the exercise, the channel keeps earlier messages. Compare the latest messages with the first transcript from this run.

## 3. Answer before the reminder

Rami handles ticket T-7004 about a double charge. Start **Follow up**, then reply as Rami with **Record response**. Read the original result and the ticket.

```
$ cernanto call examples/workflows/support-follow-up followUp ticketId=T-7004 responseWindowMinutes:=5 &
$ cernanto call examples/sandbox/crm recordResponse ticketId=T-7004 responder=rami message="The second payment is being refunded."
$ # the original call completes
$ cernanto call examples/sandbox/crm getTicket id=T-7004
```

Look for **response**. Once the ticket has a reply, a new call can finish immediately.

## 4. Read the default wait

```
$ cernanto config examples/workflows/support-follow-up response-window-minutes
```

If the setting is empty, the desk uses two days. The response window in a call overrides that setting for that call alone.

## Make it yours

The team also wants a notice in the triage channel. In the practice copy below, find the eleven words after “on the same channel”. Deploy the copy, run the next cell and leave T-7005 unanswered for six seconds. Then read both channels.

```
$ cernanto deploy practice/support-follow-up --source $'# Support follow-up\n\nUses:\n\n- examples/sandbox/crm\n- cernanto/decision\n- file:/notebooks/data/teams.json\n- interfaces/chat\n- cernanto/config\n\nFollow up on a new support ticket, given its id: tell the team that\nhandles it, and remind that team once when nobody responds in time.\nRead the ticket and classify its message\nas billing, technical or account access. When the message does not say\nwhich, post it to the triage channel for a person to sort, and stop\nthere. Otherwise record the category and the team on the ticket, tell\nthe team assigned to that category on its channel, and wait for a\nperson to respond on the ticket; a response on the ticket counts\nwhether it was already there when the ticket was read or was recorded\nany time after, however soon. The teams by category and their channels\nare in the teams file. If nobody responds within the response\nwindow, send the team one reminder on the same channel and tell the\ntriage channel that the ticket is still open.\nAnswer the category, the team and its channel, and how it ended: a\nresponse, a reminder, or triage.\n\nTell the teams on the plane\'s chat provider, with the sandbox chat, `examples/sandbox/chat`, as the fallback when the plane binds none. The response window is the minutes\ngiven with the request, else the minutes the configuration names under\n`response-window-minutes`, else two days.\n\n## Tests\n\nUses:\n\n- examples/sandbox/crm\n- examples/sandbox/chat\n- cernanto/config\n\nTo prove the desk, open each ticket the way a customer would and follow\nthe desk on the team\'s channel: it shows the post; a response recorded\non the ticket, even one recorded before the team was told, ends the\nwait as a response, with no reminder; a ticket nobody responds to\nbrings one reminder on the channel after the window, which the tests\ngive with the request, a minute; a message that says nothing about\nbilling, technical or account access goes to the triage channel.\n\n## License\n\nCopyright: 2026 Cernanto\n\nLicense: Apache-2.0\n'
$ cernanto call practice/support-follow-up followUp ticketId=T-7005 responseWindowMinutes:=0.1
$ cernanto call examples/sandbox/chat read chat="#engineering"
$ cernanto call examples/sandbox/chat read chat="#triage"
```

The result still says `reminder`. Look for a message about T-7005 in `#triage`. The original desk still follows its old rule.

**[Continue to 17 · Approve a supplier invoice](invoice-approval.md)**
