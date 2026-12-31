# Open-Meteo · Will you need an umbrella in Berlin?

Would you put the tables outside tomorrow? Call a public forecast API, then trace a word in the result back to a numeric code.

## 1. Read the connection

```
$ cernanto deploy examples/connections/open-meteo
$ cernanto map examples/connections/open-meteo
```

Select the circle below **open-meteo** to see the OpenAPI document. Select the agent and choose **Source** to find its four sky labels. Which word should code 85 produce?

## 2. Get the forecast

Run the Berlin call. It sends the coordinates to the public service. No account or model is needed.

```
$ cernanto call examples/connections/open-meteo tomorrowForecast latitude:=52.52 longitude:=13.41
```

Check **Date** against tomorrow in Berlin. The high and low are degrees Celsius. **Rain Chance Percent** is the highest hourly probability of precipitation. Try Sydney by changing the latitude to `-33.87` and longitude to `151.21`. Did the date change?

Open-Meteo returns an array of daily codes. Index 1 means tomorrow.

```ts
const code = daily?.weather_code?.[1];
```

[See the surrounding TypeScript](#/agents/examples/connections/open-meteo?tab=code&file=code/index.ts&line=69)

---

## 3. Where did the word come from?

```
$ cernanto compiled examples/connections/open-meteo
```

Find `SKY_CODES`. Code 85 maps to snow. The service returns a number. The English rule puts each number into a group. The compiled function looks it up directly. A code outside the table produces an error.

> Change both coordinates to try another city. Check **Date** before comparing temperatures. The service supplies the forecast and the program supplies the labels.

---

**[Call a public service by address alone](frankfurter.md)** · [All examples](index.md)
