# Ping · What if every packet is lost?

Send five pings to a public host and compare them with five sent to a reserved address. What should the average time be if nothing answers?

This runs the system’s ping command against a public host. No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start Ping

```
$ cernanto deploy examples/basics/ping
```

## 2. Ping a host that answers

It pings the host five times. Look for the average round trip in milliseconds and the number of lost replies. Some networks block ping, even for a reachable site.

```
$ cernanto call examples/basics/ping ping hostName=one.one.one.one
```

---

## 3. Which program ran?

The agent is a `job`. Its source says "Ping with the system's ping command". The compiler worked out how to start the command and interpret its output.

```
$ cernanto source examples/basics/ping
```

## 4. Ping a host that never answers

This address is reserved for documentation. Expect five lost replies after about fifteen seconds.

```
$ cernanto call examples/basics/ping ping hostName=192.0.2.1
{"averageMs":null,"lost":5}
```

Did the job finish? The tool can finish and report five lost replies. If the process dies halfway through, it can’t report a complete measurement. A job makes one live attempt, so a caller has to decide whether to try again. [What each agent records](https://cernanto.com/docs/agent-types#what-each-journal-keeps-and-for-how-long)

The job can finish successfully even when every packet is lost.

```ts
if (result.replies === 0) return { averageMs: null, lost: 5 };
```

[See the surrounding TypeScript](#/agents/examples/basics/ping?tab=code&file=code/index.ts&line=45)

> A job gets one live attempt. Five lost replies are a complete measurement. An interruption midway can leave the result unknown. Running it again makes a new measurement.

---

**[Compare a job with a worker](clock.md)** · [All examples](index.md)
