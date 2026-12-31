# Frankfurter · What’s the exchange rate on a Saturday?

Your expense is dated Saturday, January 6. Ask for that day’s dollar rate and check the date you get back.

This call reaches a public service. You don’t need a Cernanto model connection or an account. Press **Shift+Enter** to step through.

## 1. Start Frankfurter

```
$ cernanto deploy examples/connections/frankfurter
```

## 2. Ask for a Saturday

6 January 2024 was a Saturday. The bank publishes no weekend rate. Which date will the agent put beside the rate?

```
$ cernanto call examples/connections/frankfurter euroRate currency=USD date=2024-01-06
{"rate":0.91567,"date":"2024-01-05T00:00:00.000Z"}
```

Try `2024-01-05` in the date field. Both calls should give Friday’s date and rate. The returned date tells you which published rate the agent actually used.

---

## 3. Where does the rate come from?

Find the API address in the source. The request uses "the date in the path, the currency as the base". The rule that explains Saturday’s result says "a weekend or a holiday answers the last rate before it".

```
$ cernanto source examples/connections/frankfurter
```

## 4. See its compiled code

From that sentence, the compiler generated the code that sends the request and reads the response. The tests ran against the live service before deployment.

```
$ cernanto compiled examples/connections/frankfurter
```

The service expects the date in its path. The requested currency becomes the base.

```ts
const url = `${BASE}/${day}?base=${code}&symbols=EUR`;
```

[See the surrounding TypeScript](#/agents/examples/connections/frankfurter?tab=code&file=code/index.ts&line=47)

> Use the returned date on an expense report. A Saturday purchase can use Friday’s published rate. A new call can fetch a fresh result, while recovery reuses a recorded reply.

---

**[Follow a rate into a supplier payment](invoice-approval.md)** · [All examples](index.md)
