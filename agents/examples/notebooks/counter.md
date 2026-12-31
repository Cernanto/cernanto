# Counter · Could the first ticket be 42?

Suppose the first customer got ticket 42. Would a test for consecutive numbers and duplicate tickets catch the mistake?

Use a quiet demo namespace. You’ll stop one process, including any other calls it serves. No model or account is needed.

## Take two tickets

Press **Shift+Enter** to move through the cells. The first command installs the counter if needed. Then run both calls. If the counter has served other people, remember the last number you get.

```
$ cernanto deploy examples/basics/counter
$ cernanto call examples/basics/counter next
$ cernanto call examples/basics/counter next
```

Run the table and find **Calls in**. Keep the last ticket number in mind. The row updates while you watch.

```
$ cernanto ls examples/basics/counter
```

## Crash the counter

**Run all** pauses here. Run the crash cell yourself. Once a new process is ready on the same version, ask for another ticket.

```
$ cernanto crash examples/basics/counter
$ cernanto call examples/basics/counter next
```

If you left it at **2** and nobody else called it, you should get **3**. A **Restart** from the agent menu would start a new version with a fresh count.

## Where did the number live?

Read the three sentences the author wrote. What must the counter remember?

```
$ cernanto source examples/basics/counter
```

Find `let issued = 0` in the TypeScript. Can you find any code to save a ticket number?

```
$ cernanto compiled examples/basics/counter
```

The counter stores the last ticket number in one variable and increments it once per request.

```ts
issued += 1;
```

[See the surrounding TypeScript](#/agents/examples/basics/counter?tab=code&file=code/index.ts&line=16)

The count is an ordinary variable. Cernanto recovered the service’s state from its [journal](https://cernanto.com/docs/journal-and-snapshots#what-the-journal-holds-and-nothing-else). Your last call asked for a **new** ticket. To resume the very same call, [interrupt a waiting approval](approval.md).

## Would a counter starting at 42 pass?

This command displays the generated tests. It doesn’t run them. Find the first comparison with `1`.

```
$ cernanto tests examples/basics/counter
```

**Yes.** The tests check for positive, consecutive numbers and no duplicates. No assertion checks that the first ticket is exactly `1`. [What a passing test can miss](https://cernanto.com/docs/testing#where-the-proof-stops)

> Two tellers can ask at the same time. Find the five simultaneous requests in [Tests](#/agents/examples/basics/counter?tab=code&file=tests/). Which assertion would you add to catch a counter that starts at 42?

---

**[Recover a call while it waits](approval.md)** · [All examples](index.md)
