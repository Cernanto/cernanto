# Frankfurter: a public address, named in a sentence

The simplest connection is a sentence. This agent's source names a public address and says what to ask it, and that is all: no key, no client library, no line of setup. It answers the euro rate of a currency on a date, from the European Central Bank's reference rates. It needs no model and no account, and it reaches the internet.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/frankfurter
```

## 2. Read its source

The address is in the middle of the sentence, with how to ask it: "the date in the path, the currency as the base". One rule is written out too: "a weekend or a holiday answers the last rate before it".

```
$ cernanto source examples/connections/frankfurter
```

## 3. Ask for a Saturday

6 January 2024 was a Saturday. The bank publishes no weekend rate. Which date will the agent put beside the rate?

```
$ cernanto call examples/connections/frankfurter euroRate currency=USD date=2024-01-06
{"rate":0.91567,"date":"2024-01-05T00:00:00.000Z"}
```

Try `2024-01-05` in the date field. Both calls should give Friday’s date and rate. The returned date tells you which published rate the agent actually used.

## 4. See its compiled code

The request and the reading of its answer were written by the compile from that one sentence, and its tests ran against the real service before it shipped.

```
$ cernanto compiled examples/connections/frankfurter
```

## What this shows

- **A public service needs one sentence.** The address, and what to ask it.
- **A caller can reuse a recorded rate.** Once a task records the answer, recovery uses that value. [Which operations can run again after a crash?](https://cernanto.com/docs/writing-agents#reaching-the-outside-world)
- **It is an agent of its own.** Any workflow grants it by its id. Invoice approval uses it for an invoice in another currency.

## Where to go next

- [Open-Meteo](open-meteo.md) connects through a service's OpenAPI document.
- [Invoice approval](invoice-approval.md) uses this agent.
- [Examples](index.md) is the list of every example, with what each one shows.
