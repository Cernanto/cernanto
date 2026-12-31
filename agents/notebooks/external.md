# 6 · Connect to other services

Check the weather, ask about a public project and read two PDFs. Each takes a single connection in your English program. No new accounts required.

[Weather via OpenAPI](#1-openapi-weather) · [Documentation via MCP](#2-mcp-documentation) · [Invoices via npm](#3-npm-invoices)

---

# 1. OpenAPI weather

**Can we set the tables outside tomorrow?** Open-Meteo publishes an OpenAPI document. The compiler reads it to learn which requests the service accepts.

```
$ cernanto deploy examples/connections/open-meteo
```

Ask about Berlin. These two numbers are its latitude and longitude. The website shows a saved forecast. Your own platform asks Open-Meteo for the current one.

<!-- lab manual: sends the sample coordinates to Open-Meteo -->

```
$ cernanto call examples/connections/open-meteo tomorrowForecast latitude:=52.52 longitude:=13.41
```

> **Read the forecast.** Check **Date** and **Sky**. **Rain Chance Percent** is the highest hourly chance of precipitation. Would you put out umbrellas?

### OpenAPI · From English to TypeScript

The compiler gets the forecast function from that document. The English supplies the sky labels. Compare these lines from the generated code.

```ts
import { getV1Forecast } from './openapi/raw.js';
const daily = response.daily;
const code = daily?.weather_code?.[1];
const sky = SKY_CODES.find((entry) => (entry.codes as readonly number[]).includes(code))?.sky;
```

Day `[1]` is tomorrow. Try finding code **80** in [the compiled table](#/agents/examples/connections/open-meteo?tab=code&file=code/index.ts&line=8). It maps to **rain**. No model has to guess.

---

# 2. MCP documentation

**Why does our React app keep fetching the forecast?** A teammate suspects `useEffect`. DeepWiki answers questions about public repositories through an MCP server.

```
$ cernanto deploy examples/connections/deepwiki
```

Send a public question about React. Keep private details out.

<!-- lab manual: sends the repository name and question to DeepWiki -->

```
$ cernanto call examples/connections/deepwiki ask owner=facebook name=react question="In one sentence, when does useEffect run if I omit the dependency array?"
```

> **Read Answer.** It should mention every render that React commits. **Pages** lists the sources DeepWiki returned. It may be empty.

### MCP · From English to TypeScript

The server offers tools. Here are the two calls in the generated code.

```ts
const structure = await readWikiStructure({ repoName });
const reply = await askWikiQuestion({ repoName, question: q });
```

DeepWiki supplied both tools. The English asks for an answer only when a wiki exists. [See the check between the calls](#/agents/examples/connections/deepwiki?tab=code&file=code/index.ts&line=105).

---

# 3. npm invoices

**Did the supplier halve the price or the quantity?** The two bills below have selectable text. A local npm library can read them without sending either PDF to a model.

```
$ cernanto deploy examples/basics/invoice-reader
```

Compare each PDF with its result. Look for **Quantity** and **Total EUR** on the page. Check them against the result.

```
$ cernanto call examples/basics/invoice-reader readInvoice --file invoice=notebooks/data/A.pdf
$ cernanto call examples/basics/invoice-reader readInvoice --file invoice=notebooks/data/H.pdf
```

> **Compare Bags and Total Eur.** A.pdf lists 60 bags for €1,710. H.pdf lists 30 for €855. Each bag still costs €28.50.

### npm · From English to TypeScript

The files arrive with each call. The program names only the library. Here’s how the [compiled reader](#/agents/examples/basics/invoice-reader?tab=code&file=code/index.ts&line=52) gets the text.

```ts
import { PDFParse } from 'pdf-parse';
const parser = new PDFParse({ data: new Uint8Array(invoice.bytes) });
const result = await parser.getText();
```

This reader expects the coffee supplier’s layout. For an image-only PDF, compare [the vision example](claim.md#optional--read-a-scan).

## Which connection stays on your machine?

If you tried all three sections, run this comparison. Each path ends in a slash to select a group. The three programs work independently.

```
$ cernanto map examples/connections/open-meteo/ examples/connections/deepwiki/ examples/basics/invoice-reader/
```

Select the circle under each program to see the connection. Which two need a remote server? Which one can read an invoice offline?

> **open-meteo** uses a weather API. **deepwiki** talks to an MCP server. **invoice-reader** uses the npm library **pdf-parse** on your machine. Select a program and choose **Source** to find the grant in its English.

## Want to connect your own app?

[Follow a call over HTTP or MCP](people.md#3-call-the-counter-from-an-app). For a real integration, use a test account. The following exercises can contact real services. [Open the Examples collection](menu.md#explore-individual-examples) and choose **Slack**, **Gmail** or **Hook**.

---

You can now read a document, call a service and follow a model’s actions. Which project would you like to try next?

**[Continue to 7 · Choose your next project](menu.md)**
