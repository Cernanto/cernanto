# Clock: a worker runs on its own schedule

Not every agent waits to be called. A worker is a program that starts when it is installed and keeps its own time. This notebook installs one and reads what it did. It needs nothing else: no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

The clock announces the time every five seconds and finishes after thirty. Nobody calls it: installing it starts it.

```
$ cernanto deploy examples/basics/clock
```

## 2. Read its source

Its kind is on the `Type:` line: `worker`. The two sentences under it are the whole program.

```
$ cernanto source examples/basics/clock
```

## 3. See what it did

A worker is not called, so it has no answer to read. Its trace is the record: a line with the time, then `slept 5.0s`, six times over. If the thirty seconds are not over yet, the trace shows the run so far, and running this cell again shows the rest.

```
$ cernanto trace examples/basics/clock
```

Find two announcements five seconds apart. What triggered the second one? The worker’s own timer woke it. If the worker had already finished when you opened this page, the trace shows its earlier run. [Compare the six kinds of agent](https://cernanto.com/docs/agent-types#the-six-kinds-side-by-side)

## What this shows

- **A worker has no caller.** It starts with its version and stops with it.
- **Its waiting is recorded.** Each `slept` line is a wait the plane kept, and a wait costs nothing while it lasts.
- **Real workers have this shape.** One that reports the open requests every morning, or one that follows a mailbox, is this program with other sentences.

## Where to go next

- [The clock's own screen](#/agents/examples/basics/clock?tab=trace) shows the same run.
- [Helpdesk](helpdesk.md) uses a worker that waits for a message instead of a timer.
- From a terminal, `cernanto restart examples/basics/clock` runs it again.
- [Examples](index.md) is the list of every example, with what each one shows.
