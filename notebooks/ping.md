# Ping: a job runs a command-line tool

An agent can run a real program on the machine it runs on. This one runs the system's `ping`. It needs no model and no account, and its first call reaches a public host on the internet.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/ping
```

## 2. Read its source

Its kind is `job`, and one sentence names the tool: "Ping with the system's ping command". Nobody wrote how to start it or how to read what it prints.

```
$ cernanto source examples/basics/ping
```

## 3. Ping a host that answers

It pings the host five times. Look for the average round trip in milliseconds and the number of lost replies. Some networks block ping, even for a reachable site.

```
$ cernanto call examples/basics/ping ping hostName=one.one.one.one
```

## 4. Ping a host that never answers

This address is reserved for documentation. Expect five lost replies after about fifteen seconds.

```
$ cernanto call examples/basics/ping ping hostName=192.0.2.1
{"averageMs":null,"lost":5}
```

Did the job finish? Five lost replies are a result the tool measured. If the process died halfway through, there would be no complete measurement. A job makes one live attempt, so a caller has to decide whether to try again. [What each agent records](https://cernanto.com/docs/agent-types#what-each-journal-keeps-and-for-how-long)

## What this shows

- **A job makes one live attempt.** It runs the tool once and answers what the tool said.
- **A retry is a new measurement.** A second ping can take a different time.
- **The tool is the machine's own.** The same sentence runs a backup script, a converter or a company's own command.

## Where to go next

- [The ping's own screen](#/agents/examples/basics/ping?tab=trace) keeps both calls, each with the command it ran.
- [Examples](index.md) is the list of every example, with what each one shows.
