# HubSpot: an OpenAPI document that needs an account

HubSpot publishes the document that describes its API. One line of this agent's source names it, and the compile types its operations. It finds a contact by email, creates or updates a contact, and creates a deal. It needs a HubSpot account of your own. A free one is enough.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/connections/hubspot
```

## 2. Read its source

The line that connects it begins with `openapi:` and is HubSpot's own address for the document. The sentences say what each function answers. They name none of HubSpot's paths.

```
$ cernanto source examples/connections/hubspot
```

## 3. See its functions

```
$ cernanto contract examples/connections/hubspot
```

## 4. Connect your account

The first call asks for the account, and the ask carries the steps: create a service key in HubSpot with the four scopes for contacts and deals, and paste it. The ask has three fields. Paste the key into the token field and leave the other two empty. The ask shows on [the agent's Settings tab](#/agents/examples/connections/hubspot?tab=settings). From a terminal:

```text
cernanto auth login examples/connections/hubspot api.hubapi.com
```

## 5. Use it

Use a test account and a synthetic address you control. The first cell looks up the contact by email and answers `null` if it finds none. The second creates or updates that contact. Use the same address in both cells.

<!-- lab manual: needs your own HubSpot account, connected in step 4 -->

```
$ cernanto call examples/connections/hubspot getContactByEmail email=ada@example.com
```

What happens to an existing phone number when the update supplies only a name? Find the test that updates a contact without a phone in [the compiled tests](#/agents/examples/connections/hubspot?tab=code). The agent leaves the stored number alone. [How the package preserves that rule](https://cernanto.com/docs/the-package#where-it-stops)

<!-- lab manual: writes a contact into your own HubSpot account -->

```
$ cernanto call examples/connections/hubspot upsertContact email=ada@example.com firstName=Ada lastName=Lovelace
```

## What this shows

- **The document is the connection.** The same one line as a public service, and the account is asked for when it is first needed.
- **The key never reaches the code.** The plane keeps it and signs each request.
- **The email selects the contact.** Repeat the lookup after the update and check the returned ID.

## Where to go next

- [Open-Meteo](open-meteo.md) is the same kind of line with no account.
- [Renewal desk](renewal-desk.md) is a workflow whose real form uses a CRM like this one.
- [Examples](index.md) is the list of every example, with what each one shows.
