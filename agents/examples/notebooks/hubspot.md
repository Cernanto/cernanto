# HubSpot · Does Ada already have a contact record?

Look up Ada by email before writing anything. Compare the result with the contact the HubSpot agent returns after an update.

Use a test HubSpot account in a separate namespace. The write below can create a contact or change an existing one. Press **Shift+Enter** to step through.

## 1. Start HubSpot

```
$ cernanto deploy examples/connections/hubspot
```

## 2. Read the English

Find the line that starts with `openapi:`. It points to HubSpot's own API document. The English describes what each function returns without listing HubSpot's API paths.

```
$ cernanto source examples/connections/hubspot
```

---

## 3. Inspect the contract

```
$ cernanto contract examples/connections/hubspot
```

A search uses a typed operation from HubSpot’s OpenAPI document.

```ts
const result = await postCrmV3ObjectsObjectTypeSearchDoSearch(args, account);
```

[See the surrounding TypeScript](#/agents/examples/connections/hubspot?tab=code&file=code/index.ts&line=65)

## 4. Check access

The first lookup opens a sign-in request if needed. Follow the instructions in [HubSpot settings](#/agents/examples/connections/hubspot?tab=settings). Use an account that can create a service key. Only enter it in the sign-in form.

---

## 5. Try the test account

Use a test account. Enter the same synthetic address you control in both cells. The first cell looks up the contact by email and returns `null` if it finds none. The second cell creates or updates that contact.

<!-- lab manual: needs your own HubSpot account, connected in step 4 -->

```
$ cernanto call examples/connections/hubspot getContactByEmail email=ada@example.com
```

What happens to an existing phone number when the update supplies only a name? Find the test that updates a contact without a phone in [the compiled tests](#/agents/examples/connections/hubspot?tab=code). The agent leaves the stored number alone. [How the package preserves that rule](https://cernanto.com/docs/the-package#where-it-stops)

<!-- lab manual: writes a contact into your own HubSpot account -->

```
$ cernanto call examples/connections/hubspot upsertContact email=ada@example.com firstName=Ada lastName=Lovelace
```

> After creating the test contact, repeat the lookup. Check that its ID stays the same after a second update. Use a disposable address unique to your test account.

## Verify an edit

**Only if you recompile.** The live tests create and remove sample contacts. They also create a deal that stays in the default pipeline. Use a disposable test account.

---

**[Compare a parameterized database query](postgres.md)** · [All examples](index.md)
