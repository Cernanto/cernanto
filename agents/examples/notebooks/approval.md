# Approval: a call that waits for a person

A call can wait for a person to answer it, for a minute or for a week. This notebook asks for an approval, leaves the request waiting, and answers it. It needs nothing else: no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

The approval agent takes a request with a name and a time limit, and waits for a person to approve or reject it by that name. The line under the cell will say `installed from the registry`, or `runs already` if you had it.

```
$ cernanto deploy examples/basics/approval
```

## 2. Read its source

The waiting is in its first sentence: "wait for a person to approve or reject it by name". The source says what should happen, and nobody wrote how to wait.

```
$ cernanto source examples/basics/approval
```

## 3. Ask for an approval, then give it

The first command asks for the approval of `deploy-42` and allows five minutes. Its cell stays open and waits, as it would for a person. The second command is that person's answer: when it runs, the waiting request answers `approved`.

```
$ cernanto call examples/basics/approval requestApproval name=deploy-42 timeLimitMinutes:=5 &
$ cernanto call examples/basics/approval approve name=deploy-42
$                                                       # the request answers
"approved"
```

## 4. Crash the service while it waits

Start a new request. Once the first cell is waiting, run the crash cell yourself. **Run all** pauses here. When a new process is ready, approve the same request before the five minutes pass.

```
$ cernanto call examples/basics/approval requestApproval name=deploy-43 timeLimitMinutes:=5 &
$ cernanto crash examples/basics/approval
$ cernanto call examples/basics/approval approve name=deploy-43
$                                                       # the original request answers
"approved"
```

Only one request was made. The replacement recovered the waiting request and matched your decision to it.

## 5. Can you approve a request before it exists?

Reverse the order from step 3. Use a name with no pending request. Approve it first, then give the new request a tenth of a minute. Will the approval count?

```
$ cernanto call examples/basics/approval approve name=a-pony
$ cernanto call examples/basics/approval requestApproval name=a-pony timeLimitMinutes:=0.1
"expired"
```

The decision had no request to settle. The new request waits six seconds and expires. If two requests are waiting under one name, a decision settles only the earliest. [How the service matches a decision to a request](https://cernanto.com/docs/waiting#the-sentence-and-the-code-it-became)

## What this shows

- **A waiting call is an ordinary call.** The code that asks gets its answer when the person decides. It asks once and is told.
- **The agent is a service.** The waiting request lives in its memory, and the person's call has to reach that same memory.
- **`reject` is the other answer.** A request that is rejected answers `rejected`.

## Where to go next

- [The approval's own screen](#/agents/examples/basics/approval?tab=trace) keeps every call you made here, as conversations.
- [Examples](index.md) is the list of every example, with what each one shows.
- [Invoice approval](invoice-approval.md) puts a person in the middle of a purchase decision.
