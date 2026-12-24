# cernanto/decision/model

Implements: cernanto/decision
Uses: cernanto/config, npm:@opencode/ai@2.6.7

The decision interface answered by a decision model, one made to
judge and to answer in probabilities: a decision is one request to the
provider the plane's configuration names. Refuse a bad input as the
interface says, in words, before anything reaches the provider. This
engine reads text alone.

## The provider, the model and the key

Read this agent's own settings through cernanto/config afresh on every
call: `model`, `api-key` (read with the secret read), `base-url` and
`certainty` (the default certainty, 0.7 when it names none). `model` is
`<provider>/<model>`. The provider is the text before the first slash.
Everything after it, further slashes included, is the provider's own
name for the model.

Each provider is a function of `@opencode/ai/providers/<file>` that
takes `{apiKey, baseURL}` and whose `decision(<model>)` is the model
the client asks:

- `typesafe`: `typesafeAI` of `typesafe-ai`
- `openai`: `openai` of `openai`
- `google`: `google` of `google`
- `openrouter`: `openrouter` of `openrouter`
- `vercel`: `vercelAIGateway` of `vercel-ai-gateway`
- `cloudflare-workers-ai`: `cloudflareWorkersAI` of
  `cloudflare-workers-ai`
- `baseten`: `baseten` of `baseten`
- `digitalocean`: `digitalocean` of `digitalocean`
- `openai-compatible`, a server of the operator's own, and `ollama`,
  the Ollama server of this machine: `openaiCompatible` of
  `openai-compatible`

`api-key` is required for every provider but the last two. Where there
is no key pass `apiKey: false`, since the library otherwise takes one
from the environment. `base-url` is an HTTP or HTTPS address with its
version path, and replaces the provider's own. `openai-compatible`
requires it, and so does `cloudflare-workers-ai`, whose address holds
the account:
`https://api.cloudflare.com/client/v4/accounts/<account id>/ai/v1`.
`ollama` is always `http://127.0.0.1:11434/v1` with no key.

Refuse a missing setting before any request and give the command that
sets it, as `cernanto config cernanto/decision/model api-key=<key>`.
For a missing `model` show three values, `typesafe/jev-latest`,
`openai/gpt-6-luna` and `ollama/nimble`. Refuse a provider that is not
in the list above and name the ones that are.

A decision runs on the model its tune names, else on the setting
`model`. A name without a slash is a model of the configured provider,
the one the setting `model` names. The key and the address are that
provider's: refuse a tune on another provider and name both. `ollama`
needs neither and is always taken.

## The checks before a request

Two refusals in words, terminal, before any request. An attachment
anywhere in the context or in an item (an object with a
`contentType` beginning `image/` or equal to `application/pdf` and
`bytes` that are bytes or base64 text) is refused naming the key and
cernanto/llm as where a picture is read: `the decision engine cannot see
pictures: "<key>" holds an <content type>; ask cernanto/llm for what
the picture shows`.

A request over the model's size is refused naming the sizes: `the
context is too large for the decision engine: about <characters>
characters, the engine takes about <characters allowed>; send only the
fields the question needs`. A size is estimated from the JSON text at
four characters a token. The state with its longest question is 32,000
tokens at most and the whole request 64,000, since some providers cut
a longer state without a word. A model whose name contains
`clef-flash` takes 24,000 for the whole request. `openai` and `google`
refuse a longer request themselves, so theirs is sent as it is.

## The request

THE STATE, the client's `input`, is a JSON object: the context itself,
its keys the context's own, a Date as its ISO text, null rendering as an
empty object; for a filter or a rank, an object with `context`, the
context as above, and `items`, an object whose keys are the item numbers
from one in the given order as strings and whose values are the items.

THE QUESTIONS, by the client's three types:

- `if`: one `predicate` named `answer` whose instructions are the
  prompt.
- `which`: one `choice` named `answer` whose instructions are the
  prompt and whose choices are the options in the given order.
- `level`: one `score` named `answer` whose instructions are the prompt
  and whose levels are the levels in the given order, least first.
- `filter` and `rank`: one `predicate` per item, named by the item's
  number, whose instructions are `Item <number> satisfies: <the
  prompt>`. At most 32 items ride one request, fewer when one more would
  pass the size. Further items go in further requests whose state holds
  the context and that batch of items alone, the numbering kept from the
  whole list.

THE BAND, with `certainty` the call's when given, else the default:

- `if` is true when the probability reaches `certainty`, false when
  it falls to one minus `certainty`, and otherwise inconclusive, the
  error of kind `judgment-inconclusive` carrying the probability in
  its message (`the case does not settle it: 0.52`).
- `which` answers the chosen option when its probability reaches
  `certainty`, else inconclusive with the top two options and their
  probabilities in the message.
- `level` takes the level nearest the expected score, a number counted
  from zero. It answers that level when the probability on it and on
  the levels directly beside it, taken together, reaches `certainty`,
  else inconclusive with the expected level in the message.
- `filter` keeps the items whose probability reaches `certainty`, in
  descending probability, cut to `maxItems`; fewer than `minItems`
  kept is inconclusive naming the bound; no minimum and none kept is
  an empty answer.
- `rank` answers every item in descending probability, ties in the
  given order, cut to `maxItems`; a rank always answers.

Log the probabilities of every answer as one debug line per decision,
the distribution beside the answer in the trace.

WHAT A REQUEST COST is said through the os module's `usage` right after
the provider answered each request, a request made again included:
the input and output tokens and the cost its answer reports, when it
reports them; a request whose answer reports neither is said all the
same, as one request with no tokens and no price.

## The errors

The client asks once and waits five minutes, so the tries and their
time are this agent's. Give each attempt ten seconds by an abort
signal. After a rate limit, a server failure (429, 5xx), a broken
connection or an attempt out of time, ask again, twice at most: wait
what the answer's `retry-after` says, ten seconds at most, else half a
second and then one second. What outlives the tries is retryable, in
the failure's own words after the provider, the model and the address
asked where a setting gives one (`the decision provider
openai-compatible at http://localhost:8000/v1 did not answer for model
my-model: fetch failed`).

An authentication or permission failure (401, 403) is terminal in the
provider's words, naming what heals it, `cernanto config
cernanto/decision/model api-key=<key>`. Any other refusal of the request
is terminal with the provider's words, the provider and the model
named. A question the provider declines comes back as an answer of type
`error`: it is terminal in the words it carries, for a list too, where
it names the item. An answer without the question named, or with a value
of the wrong shape, is terminal naming what the provider answered.

## Tests

Every decision runs the configured model, so the tests ask few,
small ones whose answers a machine checks exactly. A condition over a
two-line context answers true, and the same statement over a context
that contradicts it answers false; a choice among three named options
answers the one the context plainly states; a level among four levels
on a short report answers the level the report plainly states; a
filter over four short items, two of which satisfy the statement,
keeps exactly those two; a rank over three items whose texts plainly
order them answers that order; a statement the context leaves open, two
opposing facts side by side, fails with the inconclusive kind; a context holding a picture
(an object with an image content type and a few bytes) is refused
before any request, naming the key; a tune on the model
`no-such-provider/any` is refused in words that name `no-such-provider`;
and a malformed request (an empty prompt, options given as an empty
list) is refused before any request.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
