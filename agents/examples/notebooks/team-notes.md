# Team notes: answers from files of its own

An agent can carry files and answer from them alone. This one carries three notes about a fictional company and answers a question from them, or says that they do not hold the answer. It asks a model, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

The three notes ride with the agent, so installing it brings them.

```
$ cernanto deploy examples/basics/team-notes
```

## 2. Read its source

The line `file:team-notes/notes/` grants the folder of notes. One rule matters most: "If the notes do not contain the answer, say so".

```
$ cernanto source examples/basics/team-notes
```

## 3. Ask what the notes answer

It takes about twenty seconds. It answers the days of leave, and under `notes` the one file the answer rests on, `holidays.md`.

```
$ cernanto call examples/basics/team-notes ask question="How many days of leave do I get a year?"
```

## 4. Ask what they do not answer

No note holds a wifi password. It answers `"answered":false` and names no note.

```
$ cernanto call examples/basics/team-notes ask question="What is the office wifi password?"
```

Compare `notes` in the two answers. If the leave allowance changes, which file should you edit? The allowance lives in `holidays.md`. The rule for a missing answer lives in the source. A deploy brings changed files into the next version. [How a file reaches the code](https://cernanto.com/docs/settings-and-files#how-a-file-reaches-the-code)

## What this shows

- **The answer comes from the files.** The model writes it from the notes it was handed, not from what it knows of the world.
- **It names its evidence.** Each answer lists the notes it rests on.
- **It says when it does not know.** That rule is one sentence of the source.

## Where to go next

- [Helpdesk](helpdesk.md) shows how a chat bot handles an unanswered question.
- [The agent's own screen](#/agents/examples/basics/team-notes?tab=trace) shows each question with the notes it chose and the answer it wrote.
- [Examples](index.md) is the list of every example, with what each one shows.
