# Counter: a service keeps its memory between calls

A service is an agent with memory: what one call leaves is there for the next. The counter hands out queue numbers from one count, so it shows this in two calls. It needs nothing else: no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

The line under the cell will say `installed from the registry`, or `runs already` if you had it.

```
$ cernanto deploy examples/basics/counter
```

## 2. Read its source

Its kind is on the `Type:` line: `service`. The words "one count this agent keeps for everyone who calls it" are why: the count has to outlive each call.

```
$ cernanto source examples/basics/counter
```

## 3. Call it twice

Each call answers the next number. A counter that was just installed answers `1`, then `2`.

```
$ cernanto call examples/basics/counter next
$ cernanto call examples/basics/counter next
```

## 4. Crash the counter

Remember the last number. Run the crash cell yourself. **Run all** pauses here because the process will end without warning. Wait for the new process to report ready on the same version, then ask for another number.

```
$ cernanto crash examples/basics/counter
$ cernanto call examples/basics/counter next
```

If you saw `2` before the crash, expect `3` now. The service recovered its count from its journal. Other callers share this counter, so use a quiet namespace to see consecutive numbers.

## 5. Would a counter starting at 42 pass?

The source promises both a starting number and a sequence. Look for the first number the tests require. Then find what happens when five calls arrive together.

```
$ cernanto tests examples/basics/counter
```

Both tests could pass starting at `42`. The first checks for positive integers and increments of one. The second checks that five simultaneous calls get distinct, consecutive numbers. Neither requires the first call to return `1`. [What a passing test can miss](https://cernanto.com/docs/testing#where-the-proof-stops)

## What this shows

- **Memory needs no database.** The count is a variable of the program, kept for as long as this version of the agent runs.
- **A service serves its calls side by side.** Five calls at once got five different numbers.
- **The kind is one word of the source.** A task, the kind an agent is when its source names none, keeps nothing between calls.

## Where to go next

- [The counter's own screen](#/agents/examples/basics/counter?tab=trace) keeps every call you made here, as conversations.
- [Greeting](greeting.md) uses this counter to give each visitor a number.
- [Examples](index.md) is the list of every example, with what each one shows.
