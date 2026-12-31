# Why did the uploads fail?

You’re on duty at the IT desk. People can open tickets but cannot attach files. Would you change a gateway setting, buy more storage or do neither?

**Start with code.** The desk checks the file size against the published limit. When that rule cannot explain a failure, it calls a loop to investigate. Only an engineer sees the findings. Neither agent can change the system or reply to a user.

These are fictional tickets. Use a fresh examples namespace and connect a coding assistant that supports loops in [Settings](#/settings/assistant). Run the first case on its own or follow all four. The investigations in sections 2, 4 and 5 each use a model. The record lookups and the first ticket need no runtime model calls.

## 1. Resolve a routine ticket in code

```
$ cernanto deploy examples/workflows/it-desk
$ cernanto source examples/workflows/it-desk
$ cernanto call examples/workflows/it-desk triage ticketId=IT-41
```

Follow the calls the desk made.

```
$ cernanto trace examples/workflows/it-desk
```

A 12 MiB recording exceeds the 10 MiB limit. The desk returns `over-limit`. Check the trace. It read the ticket and stopped. Asking a model to compare two numbers would add cost without helping the user.

Only a ticket that survives the file-size check reaches the investigator.

```ts
const result = await investigate(id);
```

[See the surrounding TypeScript](#/agents/examples/workflows/it-desk?tab=code&file=code/index.ts&line=62)

## 2. Investigate an unfamiliar failure

```
$ cernanto source examples/workflows/incident-records
$ cernanto call examples/workflows/incident-records getTicket ticketId=IT-42
```

The screenshot is small enough. The same account works from home. Two offices started seeing failures on Tuesday. What would you check first?

Open the investigator on its own to see what the desk can ask it. Its only tools read the tickets and their evidence. Read its source and contract before you run it.

```
$ cernanto source examples/workflows/incident-investigation
$ cernanto contract examples/workflows/incident-investigation
```

Now let the model choose which evidence to inspect.

```
$ cernanto call examples/workflows/incident-investigation investigate ticketId=IT-42
```

Watch the trace under the running cell. A `said` line is an assistant message. A `thought` line can contain a summary or indicate that the provider withheld its reasoning. Read the trace again to check the tool calls. Which finding changed the next question?

```
$ cernanto trace examples/workflows/incident-investigation
```

---

Which records could the investigator read? Run the Map and compare the connections with the records named in the trace.

```
$ cernanto map examples/workflows/incident-investigation
```

## 3. Check the proposed cause yourself

```
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-42 recordId=U12
$ cernanto call examples/workflows/incident-records searchRecords ticketId=IT-42 phrase=G2
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-42 recordId=N8
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-42 recordId=C18
```

The failing requests share gateway G2. A small upload went through. The same larger file worked from home through G5. At 09:04 UTC on Tuesday, G2's limit dropped to 1 MiB. Rejections began two minutes later. The evidence supports a gateway limit change. A nearby portal release changed only footer links.

Check that the report cites records you can open and proposes a way to verify the cause. A finding alone never authorizes a configuration change.

## 4. Same symptom, different trail

Now call the compiled desk. The file passes the size check, so the desk asks the investigator for a report with a defined return type. Compare the two traces. Which records did the loop choose to read? What did the desk do with the report?

```
$ cernanto call examples/workflows/it-desk triage ticketId=IT-43
$ cernanto trace examples/workflows/it-desk
$ cernanto trace examples/workflows/incident-investigation
```

```
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-43 recordId=U51
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-43 recordId=K2
$ cernanto call examples/workflows/incident-records getRecord ticketId=IT-43 recordId=Q7
```

This time the upload reached storage. The same file succeeded in another project. Code CAP-7 points to a project quota, and the ledger shows Atlas used every byte. Raising the gateway limit would have done nothing.

---

## 5. When the evidence runs out

```
$ cernanto call examples/workflows/it-desk triage ticketId=IT-44
$ cernanto trace examples/workflows/incident-investigation
```

The logs have expired and the time of the failure is unknown. Expect a null cause, a description of the missing evidence and a useful next check. A confident diagnosis is a mistake here. The contract checks the shape of the result. The engineer checks its substance.

## What should become code?

If these two faults recur, add the gateway and quota checks to the compiled desk and test them. Keep the loop for unfamiliar failures. A customer-facing desk can keep a short list of supported topics and send unresolved cases to a person, as [Case answers](case-answers.md) does.

> Compare IT-41 with IT-44. Which result can code establish immediately, and which needs more evidence?

---

**[Give a support desk a fixed list of topics](case-answers.md)** · [All examples](index.md)
