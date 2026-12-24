# Orders: an agent that serves an API of its own

Sometimes the API is already fixed: a document says its paths, its bodies and its answers. This agent implements such a document, and the plane serves it at the agent's own address. It needs no model and no account.

Press `Shift Enter` to go down the page: each press runs the command it reaches.

## 1. Install it

```
$ cernanto deploy examples/basics/orders
```

## 2. Read its source

The `Implements:` line names the OpenAPI document. The rest says what to keep. The paths and the shapes are the document's, so the source does not repeat them.

```
$ cernanto source examples/basics/orders
```

## 3. Place an order

The document's operation `createOrder` takes a body. It answers the order with the id the agent gave it, `o-1` for the first.

```
$ cernanto call examples/basics/orders createOrder body:='{"total":12,"lines":["a"]}'
```

## 4. Read it back

Use the ID you just received in the `path` field below. A fresh service starts at `o-1`. If you have run the notebook before, the new order will have a higher number. Compare the returned total and lines with the order you placed.

```
$ cernanto call examples/basics/orders getOrder path:='{"id":"o-1"}'
```

## 5. Ask for an order that is not there

Try `o-0`. The service starts at 1, so it can never issue that ID. This call should fail. Look for the missing ID in the error and check the declared response in the contract.

```
$ cernanto call examples/basics/orders getOrder path:='{"id":"o-0"}'
```

## What this shows

- **The document is the contract.** The compile made the typed functions from it, and the coding assistant filled in what each one does.
- **The agent answers HTTP at its own address.** It names no port and opens no server: the plane serves the document. On the plane’s machine, open `http://127.0.0.1:7434/api/<namespace>/examples/basics/orders/orders/o-1` with this page's namespace and your order ID. [Compare a missing order with an invalid request](https://cernanto.com/docs/serving-an-api#try-it).
- **A request the document refuses never reaches the code.** A body without its `total` is answered 400 before any function is called.

## Where to go next

- [The orders' own screen](#/agents/examples/basics/orders?tab=contract) shows the two operations as its contract.
- [Examples](index.md) is the list of every example, with what each one shows.
