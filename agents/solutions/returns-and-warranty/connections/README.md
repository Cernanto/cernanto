# Connect a test shop

The [walkthrough](../../notebooks/returns.md) excludes this directory. These optional
source drafts await individual deployment and account verification. Use a
separate namespace with synthetic records for each payment route.
The pilot's full agent ids start with `solutions/returns-and-warranty/connections/`.

| Agent                                          | Kind | System                          | First proof                                                                  |
| ---------------------------------------------- | ---- | ------------------------------- | ---------------------------------------------------------------------------- |
| [merchant-remedies](merchant-remedies.cern.md) | task | Merchant reservation service    | Verify simultaneous refund and repair requests on one unit.                  |
| [shopify-client](shopify-client.cern.md)       | task | Development store sign-in       | Verify the installed app's store identity and permissions.                   |
| [shopify](shopify.cern.md)                     | task | Orders and fulfillment          | Check a partial delivery and distinguish a missing signature.                |
| [shopify-returns](shopify-returns.cern.md)     | task | Returns and remedy reservations | Reject a different buyer. Require one reservation authority across channels. |
| [shopify-refunds](shopify-refunds.cern.md)     | task | Store-managed payments          | Match the original transaction and final outcome on a test order.            |
| [stripe-refunds](stripe-refunds.cern.md)       | task | Direct merchant charges         | Recover two independent refund receipts on one sandbox payment.              |
| [salesforce](salesforce.cern.md)               | task | Customer cases                  | Keep a reply to a clarification off the intake feed.                         |
| [messages](messages.cern.md)                   | task | Buyer email and staff chat      | Resolve the verified ticket address and send staff only the case reference.  |

The [merchant remedies draft](merchant-remedies.cern.md) is for a merchant with a shared cross-channel reservation service. It implements the same [retail returns interface](../interfaces/retail-returns.cern.md) as the simulated orders and the Shopify provider. Use the [company endpoint requirements](../../connections/company/README.md) for this alternative. A storefront alone cannot exclude a separate repair channel.

## Deployment order

Run from a Cernanto workspace containing this folder at
`solutions/returns-and-warranty/`. The shared email and chat interfaces
are `interfaces/email` and `interfaces/chat`. Reuse the providers
`examples/connections/google/gmail`, `examples/connections/slack` and
`examples/connections/stripe` from the agents workspace or the corresponding
registry packages. Use the Stripe revision with refund history and operation
lookup. Only the optional messaging and merchant providers require these
general dependencies. No shared solution directory is required.

1. Create an isolated test namespace. Deploy one id at a time. Complete
   sign-in in the deployment terminal or in **Settings → Auth** when
   prompted. Put only nonsecret fixture references under the agent's
   `/tests` settings.
2. Deploy the Shopify client, then the order reader with the test
   `order`. Use a development store and installed app in the same
   organization. Verify line quantities, the buyer and original route.
3. Test returns with `order` and `unit`. The merchant must supply the
   source of inspections and an operation that excludes competing
   remedies across channels. Keep automatic refunds off without it.
4. Choose one payment route below. Verify a repeat by operation and
   receipt against the actual test payment history.
5. Test Salesforce with a dedicated integration user, a synthetic
   `case` and `message`, verified identity mappings, a unique reply
   reference and case change events. Bind the same provider for case
   arrivals and conversations.
6. Set up a private email account and staff channel. Bind the standard
   email and chat providers and configure `staff-chat` on the messages
   agent. Test a missing route and an uncertain send before connecting Care.

## Two payment routes

**Store.** Use a Shopify test purchase and its original sale or capture.
Check `order` and `payment` before using a reserved `operation`.
The write tests for Shopify require a disposable fixture and
`allow-writes`. A pending transaction stays pending.

**Merchant.** Use a separate Stripe sandbox PaymentIntent with matching
`order_id` metadata. The generic provider and the merchant test each
refund two minor units per fresh run. Set the generic provider's test
`payment`, then the merchant provider's `payment` and `order`.

```sh
cernanto namespace create shop-merchant
cernanto config -n shop-merchant examples/connections/stripe/tests payment=TEST_PAYMENT_ID
cernanto deploy -n shop-merchant examples/connections/stripe
cernanto config -n shop-merchant solutions/returns-and-warranty/connections/stripe-refunds/tests payment=TEST_PAYMENT_ID
cernanto config -n shop-merchant solutions/returns-and-warranty/connections/stripe-refunds/tests order=TEST_ORDER_ID
cernanto deploy -n shop-merchant solutions/returns-and-warranty/connections/stripe-refunds
cernanto config -n shop-merchant solutions/returns-and-warranty/interfaces/refund-operations default=solutions/returns-and-warranty/connections/stripe-refunds
cernanto contract -n shop-merchant solutions/returns-and-warranty/interfaces/refund-operations
```

Replace the capitalized identifiers with test references. Repeat the
binding pattern for the other [interfaces](../interfaces/README.md).
A change of provider does not transfer an existing reservation or
receipt. Never switch the route of an outstanding refund. Verify all
bindings and delivery guarantees before enabling intake.
