# Team notes · How much holiday do you get?

You’ve just joined the company. Ask how much holiday you get and how to connect to Wi-Fi. Which answer can you trace to a file?

Your [connected assistant](#/settings/assistant) has three notes from a fictional company to work with. Press **Shift+Enter** to step through.

## 1. Start Team notes

The agent includes three fictional company documents. Look for `file:team-notes/notes/` in the source below.

```
$ cernanto deploy examples/basics/team-notes
```

## 2. Ask what the notes answer

After the reply, check both the number of days and the file named under **Notes**.

```
$ cernanto call examples/basics/team-notes ask question="How many days of leave do I get a year?"
```

> **25 days a year.** Look for `holidays.md`. A plausible number alone gives you nothing to verify.

---

## 3. Where did the answer come from?

Read the three dependencies below. The first grants access to the notes. The other two let a model select the relevant pages and write the answer.

```markdown
Uses:

- file:team-notes/notes/
- cernanto/decision
- cernanto/llm
```

What should happen when a note mentions a topic but leaves out the answer?

```
$ cernanto source examples/basics/team-notes
```

A question with no supporting notes can stop here.

```ts
if (bearing.length === 0) return { answered: false, answer: NOT_FOUND, notes: [] };
```

[See the surrounding TypeScript](#/agents/examples/basics/team-notes?tab=code&file=code/index.ts&line=69)

## 4. Ask what they do not answer

No note holds a wifi password. It answers `"answered":false` and names no note.

```
$ cernanto call examples/basics/team-notes ask question="What is the office wifi password?"
```

A deploy includes changed files in the next version. [How a file reaches the code](https://cernanto.com/docs/settings-and-files#how-a-file-reaches-the-code)

> Compare **Notes** in the two replies. Change the allowance in `holidays.md` in a copy to update the fact. Change the English to alter how the agent handles missing evidence.

---

**[Give the handbook a chat bot](helpdesk.md)** · [All examples](index.md)
