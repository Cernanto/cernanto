# Notice: tests that must not do the real thing

Some things an agent does must not happen while it is tested. Notice announces an incident on a public board, so its tests put a mock in the board's place. This notebook needs no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

Notice announces through another example, `ntfy`, which posts to a public board. Installing notice brings it.

```
$ cernanto deploy examples/basics/notice
```

## 2. Read its source

Two lines matter. `Uses:` grants the agent it announces with. Under `## Tests`, `Mocks:` names that same agent: the tests replace it, and the sentences after it say what to prove.

```
$ cernanto source examples/basics/notice
```

## 3. Read the tests and the mock

The source says a high-severity incident should be announced **once**. Would the tests catch two identical posts? Read the test and the mock’s `publish` function. This cell displays both files without running them.

```
$ cernanto tests examples/basics/notice
```

The mock checks the topic and the words “Database down” on each post. It keeps no count, and the test checks the returned boolean. Two valid posts could pass. To prove “once”, the test would need to count posts for the incident. [When to replace a dependency with a mock](https://cernanto.com/docs/testing#mocks-when-a-dependency-must-not-act)

## 4. Call it with a low severity

The deployed agent reaches the real board. Leave `severity=low` to get `false` without publishing. Changing it to `high` would post the title publicly on ntfy.sh.

```
$ cernanto call examples/basics/notice notice title="Database down" severity=low
false
```

## What this shows

- **The tests replace one dependency.** The `Mocks:` line names the public board.
- **The agent's code does not know.** It calls the board as it always does. Only the copy under test is linked to the mock.

## Where to go next

- [The notice's own screen](#/agents/examples/basics/notice?tab=source) shows its source with the mock on its Tests part.
- [Severity](severity.md) computes whether an incident should page someone without sending a message.
- [Examples](index.md) is the list of every example, with what each one shows.
