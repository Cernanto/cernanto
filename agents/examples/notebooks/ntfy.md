# Ntfy: publish to a public board

Like Frankfurter, this agent reaches a public address that its source names in a sentence. The difference is that it writes: it publishes a message to a topic on ntfy.sh, a public notification board. It needs no model and no account. What it publishes can be read by anyone who knows the topic's name, so its call here is yours to run.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/ntfy
```

## 2. Read its source

One sentence: the address, what goes in the body and what in the header, and what to answer.

```
$ cernanto source examples/connections/ntfy
```

## 3. See how it was tested

Its tests publish to a topic with a fresh random name and read the topic back from the board. That is the real service, with nothing put in its place.

```
$ cernanto tests examples/connections/ntfy
```

## 4. Publish a message

Choose a topic name of your own in place of `my-topic`, one that nobody would guess. Open `https://ntfy.sh/<your topic>` in a browser first, and the message appears there when the cell runs.

<!-- lab manual: publishes to a public board; put a topic name of your own -->

```
$ cernanto call examples/connections/ntfy publish topic=my-topic title="Hello" message="Sent by a Cernanto agent."
```

## What this shows

- **Writing to the world is one sentence too.** The agent posts, and answers the id the board gave the message.
- **A lost reply matters.** A caller can reuse a recorded answer. If the board accepted the message before a crash and the answer was never recorded, another attempt could post it twice. [Where recovery stops](https://cernanto.com/docs/journal-and-snapshots#where-it-stops)
- **Other agents use it by its id.** [Notice](notice.md) announces incidents through it, and puts a mock in its place for its tests.

## Where to go next

- [Notice](notice.md) shows how an agent that uses this one is tested without posting.
- [Examples](index.md) is the list of every example, with what each one shows.
