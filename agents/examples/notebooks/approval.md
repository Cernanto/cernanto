# Approval · Can you approve a deployment too early?

A release manager clicks Approve. The call says Done, yet the request expires. Recreate the timing, then interrupt a request while it’s waiting for you.

Use a quiet demo namespace. A crash interrupts the service and its other calls. No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start the approval service

Use a new request name if someone else has already started this exercise. Each decision goes to the earliest open request with that name.

```
$ cernanto deploy examples/basics/approval
```

## 2. What counts as a decision?

The English says “wait for a person to approve or reject it by name”. What should happen when two people share a request name?

```
$ cernanto source examples/basics/approval
```

If two requests share a name, the service applies the decision to the one that has been waiting longer.

```ts
const waiter = queue?.shift();
```

[See the surrounding TypeScript](#/agents/examples/basics/approval?tab=code&file=code/index.ts&line=20)

---

## 3. Ask for an approval, then give it

Start the request for `deploy-42`. It waits up to five minutes. Run the table and find one call under **Active in**. Approve it. What changes in the table?

```
$ cernanto call examples/basics/approval requestApproval name=deploy-42 timeLimitMinutes:=5 &
$ cernanto ls examples/basics/approval
$ cernanto call examples/basics/approval approve name=deploy-42
$                                                       # the request answers
"approved"
```

---

## 4. Crash the service while it waits

Start a new request. Once the first cell is waiting, run the crash cell yourself. **Run all** pauses here. When a new process is ready, approve the same request before the five minutes pass.

```
$ cernanto call examples/basics/approval requestApproval name=deploy-43 timeLimitMinutes:=5 &
$ cernanto crash examples/basics/approval
$ cernanto call examples/basics/approval approve name=deploy-43
$                                                       # the original request answers
"approved"
```

You sent only one request. After the crash, the new process recovered that request and applied your decision to it.

---

## 5. Can you approve a request before it exists?

Reverse the order from step 3. Use a name with no pending request. Approve it first, then give the new request a tenth of a minute. Will the approval count?

```
$ cernanto call examples/basics/approval approve name=a-pony
$ cernanto call examples/basics/approval requestApproval name=a-pony timeLimitMinutes:=0.1
"expired"
```

You approved before there was a request, so the new request waits six seconds and expires. If two requests are waiting under one name, a decision applies only to the earliest one. [How the service matches a decision to a request](https://cernanto.com/docs/waiting#the-sentence-and-the-code-it-became)

> Try a rejection instead. The name on the decision must match an open request.

---

**[Decide whether a supplier gets paid](invoice-approval.md)** · [All examples](index.md)
