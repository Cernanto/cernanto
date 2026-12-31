# Notice · Can you test an alert without posting it?

A test announces “Database down”. You want to check the alert without telling the world. Would the same test catch two identical posts?

The tests use a mock. The deployed agent can publish to a real public board. Leave the sample at low severity. No model or account needed. Press **Shift+Enter** to step through.

## 1. Start Notice

Notice announces through another example, `ntfy`, which posts to a public board. Installing notice brings it.

```
$ cernanto deploy examples/basics/notice
```

## 2. Read the English

Find the agent that sends the alert on the `Uses:` line. Under `## Tests`, the `Mocks:` line replaces that agent during tests. The sentences below it describe what the tests should check.

```
$ cernanto source examples/basics/notice
```

---

## 3. Would two alerts pass the test?

The source says a high-severity incident should be announced **once**. Would the tests catch two identical posts? Read the test and the mock’s `publish` function. This cell displays both files without running them.

```
$ cernanto tests examples/basics/notice
```

The mock checks the topic and the words “Database down” on each post. The test checks the returned boolean, but the mock never counts the posts. Two identical posts could pass. To prove “once”, the test would need to count posts for the incident. [When to replace a dependency with a mock](https://cernanto.com/docs/testing#mocks-when-a-dependency-must-not-act)

The live code checks severity before reaching the public board.

```ts
if (incidentSeverity.trim().toLowerCase() !== 'high') {
  debug('notice decision: %s', inspect({ announced: false }, { depth: null }));
  return false;
}
```

[See the surrounding TypeScript](#/agents/examples/basics/notice?tab=code&file=code/index.ts&line=27)

## 4. Call it with a low severity

The deployed agent reaches the real board. Keep `severity=low` to get `false` without publishing. Changing it to `high` would post the title publicly on ntfy.sh.

```
$ cernanto call examples/basics/notice notice title="Database down" severity=low
false
```

> **Expect false.** Open [Tests](#/agents/examples/basics/notice?tab=code&file=tests/) and look for a count of calls to the mock. A check on each post alone would miss duplicates.

---

**[Decide which incident deserves a page](severity.md)** · [All examples](index.md)
