# Open-Meteo: a service by its OpenAPI document

Many services publish a document that describes their API. One line of this agent's source names that document, and the compile turns it into typed functions. It answers tomorrow's forecast for a place. It needs no account. It asks a model for one word, the sky, so it needs a coding assistant connected in [Settings](#/settings/assistant).

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/open-meteo
```

## 2. Read its source

The line that connects it begins with `openapi:` and is the address of Open-Meteo's own document. The sentences above it say what to answer, not which operation to call.

```
$ cernanto source examples/connections/open-meteo
```

## 3. Ask for a place

Berlin, by its latitude and longitude. It answers tomorrow's date, the highest and the lowest temperature, the chance of rain, and one word for the sky.

```
$ cernanto call examples/connections/open-meteo tomorrowForecast latitude:=52.52 longitude:=13.41
```

In the conversation, find the forecast operation and then the decision. Which supplies the temperatures? Open **Details** on the decision and look for the weather code. If the model cannot interpret it, the judgment may be inconclusive. [Why the name of a weather table can be insufficient](https://cernanto.com/docs/what-a-model-sees#where-it-stops)

## What this shows

- **The document is the connection.** It is pinned in the agent's package, and its operations are typed, so a wrong parameter is caught at the compile.
- **Each request is recorded.** A replay of a call does not ask the service again.
- **The source asks for one judgment.** The model chooses a sky label from clear, cloudy, rain or snow.

## Where to go next

- [The agent's own screen](#/agents/examples/connections/open-meteo?tab=trace) shows the request to Open-Meteo and the judgment under each call.
- [HubSpot](hubspot.md) uses the same kind of line for a service that needs an account.
- [Examples](index.md) is the list of every example, with what each one shows.
