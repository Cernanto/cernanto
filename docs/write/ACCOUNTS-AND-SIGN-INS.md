# Accounts and sign-ins: the first call that needs a key asks you for it

[Documentation](../README.md) · [Project README](../../README.md)

At a veterinary practice, your agent sorts appointment emails and answers routine questions. The model runs in a loop. One of its tools is a shell for renaming X-ray attachments. The OAuth client's secret sits in a `.env` file beside the code, and the mailbox's refresh token in a JSON file next to it, where any command the model runs can read them. The sign-in took a weekend: a local server to catch the redirect, the state parameter checked by hand, a refresh timed before each hour runs out, a token file the code rewrites. Then the practice manager wants the billing mailbox sorted too, and that's another evening, for a second token file and an `if` in every function that touches mail. Say the model leaves those files alone 999 times in 1,000. The thousandth time, a mail asks it to attach "the settings you used", and the reply goes out with the client secret in it.

A `.env` file is one line between a provider's console and a working call, and for a script only you run it's often enough. An agent's model, though, runs commands beside that file, and the sign-in and the second mailbox are code you now keep working. A key should be asked for by the call that needs it, and kept in no file an agent's tools can read.

Cernanto, a new programming language you write in plain English, gives accounts to one platform agent: the auth agent (`cernanto/auth`) keeps every agent's accounts on your plane, and the first call that needs an account parks and asks the operator, the person who runs the plane, for it. Cernanto's Stripe example names the key it needs and what that key must allow, and the operator gives the key itself when a call first asks for it ([`stripe.cern.md`](../../agents/examples/connections/stripe.cern.md)):

```md
A Stripe sandbox, the account's test environment, reached with a
restricted key that may write payment intents, charges, refunds and
webhook endpoints and read invoices and events. The account is that
key, asked for on the first call under the provider `stripe.com`;
nothing else is pasted, ...
```

From that sentence the compile wrote the ask's steps, from Stripe's own documentation, into the package's `code/index.ts` (`agents/examples/connections/.cern/stripe.cern`). Step 4 is the source's list of permissions, turned into what to set in the Dashboard; steps 2 and 3 are cut here:

```ts
const PROVIDER = 'stripe.com';
const HELP_URL = 'https://docs.stripe.com/keys/restricted-api-keys';
const INSTRUCTIONS = [
  '1. Sign in to the Stripe Dashboard and switch to your sandbox.',
  ...'4. Name the key, then set Write for PaymentIntents, Charges, Refunds and Webhook Endpoints, and Read for Invoices and Events; leave every other resource at None.',
  '5. Click Create key, then copy the key it shows (it starts with rk_test_) into the field below.',
].join('\n');
```

In a [fresh demo namespace](#try-it), call `paymentStatus` before configuring Stripe. The call parks. Run `cernanto auth list -n try-auth` in another terminal and look for `examples/connections/stripe` with the provider `stripe.com` and a state of `waiting for credentials`.

The package includes the account instructions and the code that handles a refused key. Check the provider's current instructions before granting access.

At run time Stripe's agent asks no model anything, and its key goes from the auth agent to the Stripe client in code you can read. Where another agent asks a model at run time, the model answers a typed question from what its code hands it, inside the branches the code allows. It can still answer wrongly there, and it can't add a step or run a command.

## Whose account it is

An account belongs to the agent whose code asks for it, and the auth agent reads which agent that is from the call itself. It's filed under that agent's whole id with a name: `staging/desk/orders-db#postgres` is the `postgres` account of `desk/orders-db` in the namespace `staging`. The name is the one the code gives, else the provider word, the host of the provider's url or a short word such as `postgres`. That's why the row above reads `stripe.com` twice, and why an agent that reaches two providers holds two accounts without naming either. A compile's tester counts as the agent it tests, so an account the tests sign in is the agent's own when it ships. A copy of the agent in another namespace keeps logins of its own, so staging can use a provider's test account while production uses the live one ([Run staging beside production with namespaces](../NAMESPACES.md#what-each-copy-keeps)).

## The call parks until the operator answers

Stripe's code asks with one call of the auth agent, `login`, which carries the provider word, the steps, the one field and the help link (the `login` call wrapped here to fit):

```ts
async function askKey(refused?: string): Promise<string> {
  const { fields } = await login(
    PROVIDER,
    INSTRUCTIONS,
    [{ name: 'key', label: 'Restricted key', secret: true }],
    HELP_URL,
    refused === undefined ? undefined : { refused },
  );
  return z.string().min(1).parse(fields['key']);
}
```

When nothing is stored for the account, the auth agent hands the ask to its waits, `cernanto/auth/waits`, and holds the call there. The ask is itself a call the waits hold, kept by the journal like any call, so a call parked on it survives a restart and goes on when the answer comes. Two payment lookups waiting for the same key show the operator one ask, and one answer wakes both.

You can answer the prompt in the terminal running the deploy, the call or `trace -f`. To answer from another terminal, use `cernanto auth login`. In the web UI, open the agent’s Settings tab and find Auth ([An agent's tabs](../UI.md#an-agents-tabs)).

The terminal masks secret fields as you type. The auth agent seals the values with AES-256-GCM, stores them in the plane’s records and wakes every call waiting for those fields. Listings, prompts, logs and debug lines omit the values. The auth agent’s contract marks every input and output value as secret. A trace shows that the call ran and how it ended, without its arguments or answer.

## A key the provider refuses

Stripe's code wraps every call to Stripe in this function, a connection failure's branch cut:

```ts
async function withStripe<T>(fn: (stripe: Stripe) => Promise<T>): Promise<T> {
  const key = await askKey();
  let result: T;
  try {
    result = await fn(clientFor(key));
  } catch (err) {
    if (errType(err) === 'StripeAuthenticationError') {
      const { fields: stored } = await readFields(PROVIDER);
      if (stored !== null && stored['key'] === key) {
        const next = await askKey(errMessage(err));
        result = await fn(clientFor(next));
        await accepted(PROVIDER);
        return result;
      }
    }
    ...
    throw err;
  }
  await accepted(PROVIDER);
  return result;
}
```

When Stripe refuses the key, the code reads the stored key before it asks. If that's still the key Stripe refused, it asks again with Stripe's own message as the refusal. If another call stored a new key meanwhile, it asks nothing and the call fails, so a refusal of an old key doesn't ask you to replace a newer one already stored. A new key that lands between that read and the ask still meets an ask, which waits for another answer. The new key gets one try in that call: if Stripe refuses it too, the call fails in Stripe's words, and the next call asks again. The CLI introduces the provider's message with `The provider rejected the previous credentials.` The web UI shows it after `The provider rejected the previous sign-in:`.

Both rules stand in the auth agent's contract, the coding assistant's only manual for it. A credential is asked for again with the refusal's words once a plain read shows the stored one is still the one refused, and an ask follows the provider's refusal of the credential alone: a permission denial, a connection failure or a timeout is the code's to handle in its own words. The runtime's lane for an OpenAPI document reads a refusal the same way, a 401 or, in an OAuth flow, a 403 that names `insufficient_scope`, and asks again for as long as the provider refuses.

An account the operator gave stands unaccepted until its code says the provider took it. Stripe's code calls `accepted` after a call Stripe answered, the runtime's lanes say it after the first operation a provider answers, and a sign-in by OAuth ends the standing when its code saves the tokens it got. When a compile's round of tests fails while a login stands unaccepted, the login is forgotten and asked for once more, and the round runs again with no triage and no edit ([Inside a compile](../inside/INSIDE-A-COMPILE.md#when-a-test-fails-the-triage)).

## Who asks: the module the compiler writes, or the agent's own code

```text
openapi:<url>   HubSpot   the module the compiler writes ---+
mcp:<url>       Jira      the module the compiler writes ---+--> cernanto/auth --> an ask, until the operator answers
npm:<package>   Stripe    the agent's own code -------------+
```

An OpenAPI document's security scheme and an MCP server's sign-in are met by the module the compiler writes for the grant. Its calls of the auth agent fall between two recorded operations, and each is a call of the journal, so a replay is answered from there and asks nothing again. For an OpenAPI document the ask's words are judged at the compile and pinned in the package. HubSpot's document declares OAuth 2.0, and its package pins the road `token`: a service key, sent as a bearer token. The steps are nine, ending "Paste the key as the Service key.", with the four scopes the work needs. The [doctrine](../../cernanto/compile/judge/doctrine/judge-onboarding.md) of that judgment prefers such a key, since it needs no app registration and no browser. Jira's example names Atlassian's MCP server and nothing else, and its account is the server's own sign-in in the browser. The first compile asks for it already, since the compiler lists the server's tools on the agent's behalf. For an MCP server that registers no client of its own, or publishes no authorization server, the runtime asks with three steps of its own, the same for every such server.

An npm SDK is reached by code that grants `cernanto/auth` beside the package and asks for its account itself, as Postgres, Slack, Stripe and the Google client do. A local MCP server granted by its command keeps no account at all: the environment it needs rides in front of the command, in the source as you write it (`mcp:TG_API_HASH=abcd npx -y @chaindead/telegram-mcp`, [What an agent works with](../WRITING-AGENTS.md#what-an-agent-works-with)).

Whichever code asked, every account is listed, given and forgotten the same way. `cernanto auth list` shows the accounts and the asks, never a value. `cernanto auth login` answers an ask that's waiting; run before any call asks, it prints `nothing is waiting to log in`, since the agent starts every login. `cernanto auth logout` forgets an account whole, its line ending `logged out on the plane (nothing is revoked at the provider)`, and the next call that needs it asks again. The agent's Settings tab in the web UI holds the same list, with **Forget** beside each account, and [The cli's commands](../run/CLI.md#cernanto-auth) has every option.

## Two accounts at one provider

Every function the compiler writes for a secured OpenAPI operation or a remote MCP tool takes the account last, `<fn>(args: <Pascal>Input, account?: string)`. One that names none acts as the account named by the provider word (`account ?? secured.provider` in the runtime), which for HubSpot is `api.hubapi.com`. So the source says where a second name comes from: a fixed name ("the Google account named billing"), a function's argument ("on the account the request names") or a setting. HubSpot's source says "a named account is a second HubSpot account connected under that name", and its compiled code takes the name and hands it to every operation (`agents/examples/connections/.cern/hubspot.cern`, `code/index.ts`, the lines between cut):

```ts
export async function deleteContact(id: string, account?: string): Promise<boolean> {
  ...
  const acct = z.string().optional().parse(account);
  ...
    await deleteCrmV3ObjectsObjectTypeObjectIdArchive(
      { path: { objectType: 'contacts', objectId: contactId } },
      acct,
    );
```

The npm road does the same in the agent's own code. Postgres's `query` takes a `name`, `postgres` when absent, and Stripe's code keeps the signing secret of the webhook endpoint it registers, which nobody pastes, under a second account at `stripe.com` named `webhook`.

At the veterinary practice, the billing mailbox cost an evening: a second token file and an `if` in every function that touches mail. In Gmail's example it's one argument:

```sh
cernanto call examples/connections/google/gmail waitForMail account=billing hasAttachment:=true
```

Gmail reaches Google through the Google client, a module it links, and a linked module calls the auth agent as itself, so the account is the client's: `cernanto auth list` shows every Google account under `examples/connections/google/client`, even when a call to Gmail started the sign-in. Every account signs in through the one OAuth client the operator gave once. With the client given, the first call that names `billing` parks on that account's consent in the browser. The call's own terminal opens Google's page in your browser, and from any other terminal, once the ask is listed, `cernanto auth login examples/connections/google/client billing` answers it. A test that needs the other side of a conversation signs in a second account named `tester` and uses it through the same argument ([Tests](../WRITING-AGENTS.md#tests)).

## Consent in the browser

OAuth runs on the plane: in the runtime's own lanes for an OpenAPI document's flow and an MCP server's sign-in, and in the agent's code on the npm road. The Google client asks the auth agent to pin a state, makes Google's authorization url with it and a PKCE challenge, and parks on `authorize` (`agents/examples/connections/google/.cern/client.cern`, `code/index.ts`, three options cut):

```ts
const pinned = await pin(PROVIDER, accountName);
const oauth = new google.auth.OAuth2(client.client_id, client.client_secret, pinned.redirectUrl);
const pkce = await oauth.generateCodeVerifierAsync();
const authUrl = oauth.generateAuthUrl({
  ...
  state: pinned.state,
  code_challenge: pkce.codeChallenge ?? '',
  code_challenge_method: Auth.CodeChallengeMethod.S256,
});
const answered = await authorize(PROVIDER, authUrl, all, accountName, {
  state: pinned.state,
  codeVerifier: pkce.codeVerifier,
});
```

From the moment the ask carries that url, in order:

```text
the operator     opens the url, signs in at Google and gives consent
Google           sends the browser to the redirect url with the state and a code
the plane's API  takes it at /oauth/callback and redeems the state through the auth agent, once
the auth agent   tells its waits, and the call parked on that state wakes with the code and its verifier
the client       exchanges the code for tokens and saves them as the account's state
```

If the operator sets `oauth-redirect`, the plane uses that address for the callback. The default is `http://127.0.0.1:7434/oauth/callback`. This works on a laptop when the browser and the plane share a machine. Like `/healthz` and the UI’s files, `/oauth/callback` requires no operator token.

Each state is valid for one day and can be used once. A replayed or forged callback leads to the page "This link was already used or never issued." The code sends the PKCE verifier to the auth agent along with the state. The auth agent seals them together so it can still retrieve the verifier for the original challenge if the plane restarts before the callback.

From then on the client keeps the account signed in itself. It refreshes the tokens, and when Google answers a refresh with `invalid_grant` it asks for consent again; any other refusal fails the call in Google's words. When an agent asks for a scope the account hasn't granted, it signs in again for every scope asked so far. While the consent screen is in testing, Google forgets a sign-in after seven days, so the ask comes back weekly ([Connect a Google account](../../agents/examples/notebooks/gmail.md#3-identify-the-mailbox)). No app of ours stands between the plane and Google: the client is the operator's own, in their Google Cloud project.

## Recorded: the ask, whole

An already verified Stripe package can still ask for a login in another namespace. While `paymentStatus` waits, run `cernanto auth login examples/connections/stripe -n try-auth` as in [the exercise](#try-it). With no attached terminal the command prints the instructions and stops at the field it cannot read. The example output is shown below.

```text
examples/connections/stripe needs its account "stripe.com" (stripe.com)
help: https://docs.stripe.com/keys/restricted-api-keys
1. Sign in to the Stripe Dashboard and switch to your sandbox.
2. Open the API keys page (Developers, then API keys).
3. Click Create restricted key.
4. Name the key, then set Write for PaymentIntents, Charges, Refunds and Webhook Endpoints, and Read for Invoices and Events; leave every other resource at None.
5. Click Create key, then copy the key it shows (it starts with rk_test_) into the field below.
error (terminal): "Restricted key" needs an answer and no terminal is attached; give the answers in a file: cernanto auth login <agent> <name> --from <file>
```

The help link and instructions come from the package. An interactive terminal masks the restricted key. When using `--from`, keep the answers file private and out of version control.

## Where it stops

`cernanto auth list` says `logged in` for an account that stands unaccepted, so the list alone can't tell you whether a provider has taken a key yet; a key the provider refuses comes back as a new ask, in its words, when a call reaches it.

For a server deployment, set `cernanto config cernanto/auth oauth-redirect=https://plane.example.com/oauth/callback` using your own reachable HTTPS address. Register the same redirect URL with the provider. Test the complete flow from the operator's browser. A tunnel for the web UI on a different local port does not redirect the browser's default callback on port 7434.

## Try it

With no plane at all, from the `agents/` folder of a clone, with the cli installed, read the steps the compile wrote for Stripe and the words HubSpot's package pins:

```sh
cernanto compiled examples/connections/.cern/stripe.cern
tar -xOf examples/connections/.cern/hubspot.cern cernanto.json
```

In the first, find `INSTRUCTIONS` and follow `paymentStatus` into `withStripe` to every line that touches the key; in the second, HubSpot's manifest, the `onboarding` block.

To meet an ask, start `cernanto dev` ([Quickstart](../../README.md#quickstart)) and repeat our run from the same folder, in a namespace of your own:

```sh
cernanto namespace create try-auth
cernanto deploy -n try-auth examples/connections/stripe
cernanto call -n try-auth examples/connections/stripe paymentStatus id=pi_123
```

The package in the clone is verified, so the deploy lands it with no compile. The code asks for the key before it reaches Stripe, so the call parks and shows the ask in your terminal, ending at a masked prompt for the restricted key. Leave it there. From another terminal, `cernanto auth list -n try-auth` prints the waiting row, and `cernanto ui` opens the page of `default`: choose `try-auth` in its top bar, and the agent's Settings tab shows the same ask under Auth. `cernanto namespace delete try-auth` removes the agent with its parked call. With a Stripe sandbox, [try the Stripe notebook](../../agents/examples/notebooks/stripe.md).

Two habits carry over to any stack: keep keys in a process apart from the one where your model runs commands, and put a setup's steps beside the line that asks for its key, with the provider's words when it refused the last one.

## Where to go next

- [The cli's commands](../run/CLI.md#cernanto-auth), for every option of `cernanto auth` and `cernanto config`.
- [Inside a compile](../inside/INSIDE-A-COMPILE.md), for the second session's live tests and the login asked for again before any triage.
- [OpenAPI and MCP as typed functions](OPENAPI-AND-MCP.md), for the modules that ask.
- [Examples on real services](../../agents/examples/connections/README.md), with runnable notebooks, and [Connect a Google account](../../agents/examples/notebooks/gmail.md#3-identify-the-mailbox).
- [The built-in agents](../WRITING-AGENTS.md#the-built-in-agents), the author's rules for granting `cernanto/auth`.
- [The auth agent's source](../../cernanto/auth.cern.md) and [its waits](../../cernanto/auth/waits.cern.md), the rules in their own words.
- [Reaching the plane from outside](../RUNNING-A-PLANE.md#reaching-the-plane-from-outside), for a plane's front and the operator tokens, which the auth agent keeps too.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
