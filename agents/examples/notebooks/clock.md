# Clock · Who called the clock?

A clock announces the time six times, then stops. Does someone have to call it every five seconds?

No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start Clock

Cernanto starts the worker when you deploy it. In Trace, the first caller appears as **The plane**. The worker’s own timer schedules the rest.

Here’s the complete file, `examples/basics/clock.cern.md`.

```markdown
# Clock

Type: worker

Five seconds after it starts, and every five seconds after that,
announce the time. After thirty seconds, finish.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
```

```
$ cernanto deploy examples/basics/clock
$ cernanto ls examples/basics/clock
```

Watch **Status**. A fresh worker starts on its own and finishes after its last announcement. You write “every five seconds”. The worker sleeps between announcements.

```ts
await sleep(5000);
```

[See the surrounding TypeScript](#/agents/examples/basics/clock?tab=code&file=code/index.ts&line=18)

## 2. See what it did

**Already ran Clock?** Deploy can leave the original version in place. Trace will show that earlier run. For a new worker, wait five seconds before the next cell. Run Trace again after thirty seconds. Compare the gaps between announcements. The left margin uses local time and the timestamps ending in `Z` use UTC.

```
$ cernanto trace examples/basics/clock
```

Find six entries marked `slept 5.0s`. Cernanto starts the worker once. The worker schedules each announcement. [Compare agent types](https://cernanto.com/docs/agent-types#the-six-kinds-side-by-side)

---

## 3. Where is the schedule?

The `Type:` line identifies this agent as a `worker`. The two sentences below it are the whole program.

```
$ cernanto source examples/basics/clock
```

> **Try a different interval.** In [a practice copy](index.md#make-a-recipe-your-own), change five seconds to ten and keep the thirty-second finish. Expect three announcements. To repeat the original run, use Restart in the Clock menu. That starts a fresh version.

---

**[Wake a worker with a message](helpdesk.md)** · [All examples](index.md)
