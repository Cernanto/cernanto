# Orders · Can the shop find your order again?

Place an order, keep its ID and ask for it back. Then try an ID the shop could never have issued. What will the API tell you?

No model or account is needed. Press **Shift+Enter** to step through.

## 1. Start Orders

```
$ cernanto deploy examples/basics/orders
```

## 2. Place an order

The shop sells a €12 mug. The API calls the contents of the request `body`. Look for the new order ID in the result.

```
$ cernanto call examples/basics/orders createOrder body:='{"total":12,"lines":["mug"]}'
```

---

## 3. Which API does the shop serve?

Select the OpenAPI document on **orders**. This agent serves the API. In **Source**, look for **Implements**. Then compare the contract below with the function you just called.

```
$ cernanto map examples/basics/orders
```

```
$ cernanto contract examples/basics/orders
```

## 4. Read it back

Use the ID you just received in the `path` field below. A fresh service starts at `o-1`. If you have run the notebook before, the new order will have a higher number. Compare the returned total and lines with the order you placed.

```
$ cernanto call examples/basics/orders getOrder path:='{"id":"o-1"}'
```

---

## 5. Optional · Ask for an order that is not there

**Expect a red “no order o-0” error.** The service starts at 1, so it can never issue this ID. Look for the missing ID in the error and check the declared response in the contract.

<!-- lab manual: intentionally requests a missing order to inspect the error -->

```
$ cernanto call examples/basics/orders getOrder path:='{"id":"o-0"}'
```

> **Expected failure.** A missing order should report the invalid ID. Try your real order ID again to verify the service still has it.

---

**[Use another service’s OpenAPI document](open-meteo.md)** · [All examples](index.md)
