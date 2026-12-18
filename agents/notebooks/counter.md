# The counter

Three sentences of English that became a service: it hands out queue numbers from one count it keeps for everyone who calls it.

This is the smallest agent of the examples, and the quickest way to see that a plane works. The first cell makes sure the counter runs here. An agent that already runs is left as it is.

```
$ cernanto deploy examples/basics/counter
```

Its source is all there is to it.

```
$ cernanto source examples/basics/counter
```

Run the two calls. A fresh counter starts at `1`. If you used it before, remember the last number you see.

```
$ cernanto call examples/basics/counter next
$ cernanto call examples/basics/counter next
```

## Crash the counter

If you came from Welcome, you’ve already taken a number. Run the two calls above if you need to see the current count. What number should come next if the process dies?

Use a counter that nobody else depends on. **Run all** pauses here. Run the crash cell yourself to end the process without warning. Wait for a new process to serve the same version, then ask for the next number.

```
$ cernanto crash examples/basics/counter
$ cernanto call examples/basics/counter next
```

If you saw `2` before the crash and nobody else called the counter, you should see `3`. The service recovered its count from its journal. A **Restart** from the agent’s menu starts a new version with a fresh count. [How recovery works](https://cernanto.com/docs/journal-and-snapshots#what-the-journal-holds-and-nothing-else)

## What did the tests check?

The compile wrote the counter's tests from the same three sentences. One calls it three times in a row, the other five times at once.

```
$ cernanto tests examples/basics/counter
```

Would a counter starting at `42` pass both tests? Look for the first comparison. It checks that the number is positive. The other checks look for consecutive numbers and duplicates. None requires the first number to be exactly `1`.

The contract tells another agent how to call the counter. The trace shows what happened on its last call.

```
$ cernanto contract examples/basics/counter
$ cernanto trace examples/basics/counter
```

Return to [Welcome](index.md#change-one-sentence) to try changing the starting number in a copy.
