# cernanto/router

Uses: cernanto/controller, cernanto/controller/reservation, cernanto/auth, cernanto/config, cernanto/documents, cernanto/naming, cernanto/router/offer, cernanto/router/openapi, cernanto/router/mcp, cernanto/controller/state, cernanto/controller/waits, npm:@prometheus-io/client

The plane's one address for the world: every request that comes from
outside arrives here, is let in or refused, and is passed to the agent
its address names, whose answer goes back as it came.

## The listener

Listen from the moment the process starts, over http, on the own
setting `port` (7434 without one) at its `host` (an IP address literal,
`0.0.0.0` without one; any other value refuses to bind, naming the
setting). Wait and ask again while the configuration or the port is
not yet there. A request runs as long as its answer does and a stream
for hours, with no timeout of the listener's own. A CONNECTION LEFT
IDLE IS KEPT TEN MINUTES (the server's `keepAliveTimeout`, 600000):
node's own five seconds close a connection in the very moment a client
or a front takes it up again for its next request, which then finds it
reset; a client's and a front's own idle times are shorter than ten
minutes, so they end a connection first, and nothing is cut. The time
a request's headers may take to come stays node's own, a minute. No
body is kept: it is passed on as it arrives. The `metrics` counter counts each request
once it is answered, under its method and the status it was answered
with; it is the process's own and resets with it.

## Where an address goes

`target` takes `method` and `address`, a request's method and its path
with whatever query follows it, and answers where such a request goes,
read from the plane as it stands at the call: `{agent: {namespace,
agentId}, path, open}` for a request passed to an agent, `agentId` as
its namespace writes it, `path` what the agent is handed, the query
with it, and `open` true where the request needs no token;
`{metrics: true, open: false}` for this agent's own counter; `{call:
{namespace, agentId, function}, open: false}` for a request that is a
call of an agent's function; `{document: {namespace, path}, open:
false}` for a request that asks for an OpenAPI document, `path` what
follows the namespace in the address, the empty text for the namespace
itself; `{mcp: {namespace, path}, open: false}` for a request to an MCP
server, the path read the same way; or `{refused: {status, message}}`.
The listener goes by the same rule for every request.

An address is read by its path alone, segment by segment, and a slash
at its end counts.

- `/healthz` and `/oauth/callback` go to the agent `cernanto/api`
  of the namespace `cernanto`, handed the path as it came, and are
  open.
- `/`, and every address that begins `/ui/`, go to the agent
  `cernanto/ui` of the namespace `cernanto`, the web UI's own files,
  handed the path as it came, and are open.
- `/metrics` is this agent's own, `{metrics: true, open: false}`: a
  `GET` of it answers the counter in the Prometheus text format, 200
  with the content type `text/plain; version=0.0.4`, a `# TYPE
  cernanto_router_requests_total counter` line and one
  `cernanto_router_requests_total{method="<METHOD>",status="<status>"}
  <count>` line for each pair counted; any other method is refused 405
  with `allow: GET`.
- `/api/<namespace>/<the rest>` names an agent of that namespace, a
  folder of its agents, or, with no rest, the namespace. The namespace
  is one segment; a text that is no namespace's name finds no agent.
  In the namespace `cernanto` the agent's id is `cernanto/` and what
  the rest names, since a platform agent's address leaves out what its
  namespace says already. `/api` alone, and `/api/`, is the namespace
  `default`. THE REST IS READ BY ITS SEGMENTS: it is cut at its slashes
  first, and each segment is then percent-decoded once before it is
  held against an id or a function's name, so a name of other letters,
  `café`, is found as its contract writes it though the wire carries
  `caf%C3%A9`. A segment that cannot be decoded, or that holds a slash
  once decoded, is no part of any id and no function's name. The path
  an agent with a document is handed stays as it came, and the path a
  document is asked for is the rest by its decoded segments, so an id
  is found the same way whatever is asked of it. The namespace's own
  segment is percent-decoded once the same way before it is read as a
  name.
- `/mcp/<namespace>/<the rest>` is an MCP server over the agents the
  rest names, as the offer reads a path: every agent of the namespace
  for no rest, a folder for a rest that ends in a slash, one agent for
  any other. `/mcp` and `/mcp/` are the namespace `default`, and
  `/mcp/<namespace>` with no slash is that namespace whole, since
  nothing else can be meant. In the namespace `cernanto` the rest
  leaves out the `cernanto/` an id begins with, as under `/api`. THE
  NAMESPACE AND THE REST ARE READ BY THEIR SEGMENTS AS UNDER `/api`,
  each percent-decoded once before the offer is asked for the path, so
  `shop/c%61rt` names the agent `shop/cart` here as it does there; a
  segment that cannot be decoded, or that holds a slash once decoded,
  goes on as it came and names nothing.
- Any other address is refused 404, `the plane has nothing at <method>
  <path>`.

THE AGENT OF AN ADDRESS under `/api`. The ids deployed are those the
plane's agents record lists, read by its focused listing of every
agent's id, one read, which answers the ids alone. Among the ids of
the namespace, an id FITS WITH A PATH when the rest begins with it by
whole segments and a slash follows it there; what follows the id, from
that slash on, is the path. The rules, the first that fits:

1. A `GET` whose rest is exactly a deployed id, no slash after it,
   asks for that agent's document.
2. The longest id that fits with a path has the request, when it is an
   agent that implements an OpenAPI document (below): it is passed the
   request with that path. So a rest that is exactly an agent's id is
   the agent above's for every method but `GET`, when one above fits
   with a path and implements a document.
3. A `GET` whose rest is empty or ends in a slash asks for the
   document of that namespace or folder.
4. A request that is no `GET` and whose rest is exactly a deployed id
   is the agent above's, the longest id that fits with a path, when
   that agent has a function of the name that follows its id there,
   and is a call of it (below). With no such agent above, or one that
   has no function of that name, it is refused 404, `a function of
   agent "<id>" is called at POST /api/<namespace>/<the
   rest>/<function>`.
5. The longest id that fits with a path has the request, and is
   called (below).
6. A `GET` of anything else asks for the document of the rest as one
   agent's, so the refusal says what stands there: a folder's name
   with no slash is told to take one.
7. Anything else is refused 404, `no agent of the namespace
   <namespace> answers at <the rest>`.

The agent of rule 2, 4 or 5 is read by itself, its entry and its versions, by
the state module's read of one agent without its contract, which reads
that agent's part and nothing of any other, and so is the agent of a fixed address
(`/healthz`, `/oauth/callback`, `/` and what begins `/ui/`), for its
versions: every request passed on knows its agent's versions from that
one read, before the first look for a copy. An entry that carries a `form`, and an
interface, refuses the request 404, `agent "<id>" of the namespace
<namespace> answers at no address`.

AN AGENT THAT IMPLEMENTS AN OPENAPI DOCUMENT is a service, a task or a
job (an entry that names no type is a service) whose `implements`
lists an id that begins `openapi:`.

THE PLANE'S API STANDS BEFORE ANYTHING IS LANDED. A plane that is
coming up starts `cernanto/api` before its agents record names any
agent, and the first landing comes in through it. So `cernanto/api` is
an agent of the namespace `cernanto` on every plane, and one that
implements a document, whether the agents record lists it or not: its
id is among the namespace's ids at every read, and a request at its
address is passed to it. While the record names no version of it, its
copies are the records under the port 19994, where a plane starts its
first version.

ANY OTHER IS CALLED. Its path is `/<function>`, one segment, and the
request is a call of that function, by `POST` alone: a service's, a
task's, a job's and a module's function is one of its entry's
`functions`, and a worker has the one function `run`. Any other path
is refused 404, `agent "<id>" has no function "<what follows the
slash>"; its functions: <those names, joined by ", ">`, and any other
method 405 with the header `allow: POST`, `a function is called with
POST`.

## Who may come in

An open address lets every request in. At any other address a request
is let in as an operator, or refused 401 before anything of the plane
is read for it, with the header `www-authenticate: Bearer` and the words
`unauthorized: the bearer credential is missing or not admitted`.

The operator a request names: a bearer in its `Authorization` header
(the word `Bearer`, whatever its case, and the token after it) is the
bootstrap token, compared with its file's contents trimmed
(`secrets/operator-token` in the working folder; an absent or empty
file admits no one by it), the operator `bootstrap`; or it names a live
operator token by its sha256 in hex, asked at each request, the
operator that token's name, where a revoked token refuses 401 with the
words `unauthorized: the operator token "<name>" was revoked`. A
request with no bearer, or with one that names no token, is the
operator `local` when it was made at this machine itself, and is
refused otherwise.

THE CHECK OF A TOKEN IS GIVEN TWENTY SECONDS from the moment the
request's headers reached the listener. A check that has not answered
by then lets nothing in, whatever it answers later: the request is
refused 503, `the operator token could not be checked in time`, with
`retry-after: 1`. So no request waits on a check without an end, and a
request to an MCP server, whose twenty seconds begin at that same
moment, has its answer within them.

A REQUEST MADE AT THIS MACHINE ITSELF is all of these at once: its
socket's peer is a loopback address; its `Host` header names a loopback
host, `127.0.0.1`, `localhost` or `[::1]`, alone or with a port; it
carries neither a `Forwarded` nor an `X-Forwarded-For` header, the
marks of a front that passed it on; and no page of another site sent
it, so an `Origin` header, when it carries one, names a loopback host
by the same rule after its scheme, and a `Sec-Fetch-Site` header, when
it carries one, is not `cross-site`.

A refusal is JSON, `{error: {message}}`, with `kind: 'terminal'`
beside the message of a 401.

## Browser access to the API

The website console at `https://cernanto.com` and the installed console
at `http://127.0.0.1:7434` or `http://localhost:7434` can call the
versioned API at `/api/cernanto/api/v1/` with an operator bearer.
Match these origins exactly, including when this plane is on another
machine. For a local preview, allow other loopback HTTP or HTTPS
origins only at a loopback Host from a loopback peer. Leave the page
served by the plane itself and requests without Origin on their usual path.

Answer a browser preflight here, without waking an agent. Allow GET,
POST, PUT and DELETE with Authorization and optionally Accept and
Content-Type. Require the preflight to name Authorization. An allowed
preflight answers 204 and may be cached for five minutes. Deny any
other preflight to this API with 403. Give the allowed origin alone
in `Access-Control-Allow-Origin` and vary by Origin. Never grant
credentialed cookie access. For an allowed cross-origin API request,
include the origin header on errors and streams too. Require a valid
bearer even over loopback. The operator called local cannot be
inferred for this request. Continue checking revocation at each call.
Keep these headers off the UI, MCP and every other agent's own API.

## Passing a request on

A request goes to one copy of its agent, over http, to the call server
every copy has: `http://<host>:<port>/openapi<path>` at the `address`
its record names (an IPv6 host in brackets), by the request's own
method.

THE COPIES of the agent are the records `copies/<port>/<n>` under each
of its versions' ports, read through the plane's documents, bound with
no name. The versions are the ones the read that found the agent
answered that are of the entry's own `life`: a version that names
another life is of an earlier deployment under the same id, which its
delete is still ending, and no request is ever its, whatever its copies
say; a version that names no life, and every version of an entry that
names none, counts. So a request costs one listing of the ids and one
read of its agent; they are read again only before a later look, after
a wait. A COPY SERVES when the shared entry check says its slot record
has a current entry, the record says `ready: true`, names an
`address` `{host, port}`, carries none of `state: 'parked'`, `state:
'stopped'` and `state: 'left'`, carries no `hostGoneAt`, is not CLOSED
and is not told to leave: it carries no `draining: true`, and no
`stop` word that stands. A COPY IS CLOSED when its record carries
`closed`, whatever the word says: a request is sent to an open copy
alone, since a closed copy finishes what it holds and leaves, and a
request that keeps reaching it would keep it. A `stop` that names an
`attempt` stands when the record's
`process.attempt` is that attempt; one that names none stands unless
its `at` lies before the record's `process.at`. The copies that serve
are asked one at a time, IN TURN, ON EVERY SERVER ALIKE, beginning with
any one of them, so the requests of an agent spread evenly over its
copies. One kind is asked on this router's own host first: the copies
of an agent that runs on every server, whose records carry `everyHost:
true`, so a request that came to a server is answered by the plane's
own agents on that server. THIS ROUTER'S HOST is `machine().host` from
`./os.js`, read synchronously when selecting copies so a restored
router uses its current host. A copy's host is its record's `host`.

WHAT GOES ALONG is the request as it came: its method, its path and
query as `target` hands them, its headers and its body. Of the headers,
`Host` goes along as the client sent it; those of one connection stay
behind (HTTP's hop-by-hop headers, and whatever `Connection` names);
`Authorization` never goes along, and neither does any header the
client sent whose name begins `x-cernanto-`. Four are added: `x-cernanto-key`, the key the copy's
record was read under; `x-cernanto-epoch`, the record's `epoch`, when
it names one; `x-cernanto-operator`, the operator's name, at an address
that is not open; and `x-forwarded-for`, the client's address after
whatever the header already held.

THE BODY IS SENT ONLY ONCE THE COPY SAID GO ON. A request that carries
a body (a `content-length` above zero, or a `transfer-encoding`) goes
with `expect: 100-continue`, and its body is passed on, as it arrives
and never kept, from the moment the copy answers `100 Continue`. A copy
that answers anything else first has taken nothing of the body. A BODY
OF NO BYTES IS NO BODY, a request this router makes itself among them,
as the start of a worker is: it goes with no `expect`, since a copy
holds such a request whole once its headers came and runs it without a
word, and it is taken by the rule of a request with no body.

A COPY CAN REFUSE BEFORE ANYTHING RAN: its answer carries the header
`x-cernanto-refused`. Such an answer is never the client's wherever the
request can still be sent whole: the next copy that serves is asked for
a request with no body, for one whose body the copy had not asked for
yet, and for one whose body this router holds itself, as that of a call
it asks of the API; a refusal that came after a client's own body was
passed on goes back as it came. The same holds for A COPY THAT DID NOT
TAKE THE REQUEST: one whose connection failed before it stood; one
whose connection broke while it still owed its word to go on; and one
that had not taken the request FIVE SECONDS after it was asked, its
connection not standing yet or its word to go on not said, whose
connection is let go there with nothing of the body sent. The five
seconds are counted from the ask of that copy and end the moment it
took the request or began an answer: they bound the taking alone, and a
copy that took a request answers for as long as its work runs. WHERE
LESS THAN FIVE SECONDS ARE LEFT OF THE TIME THE ASKING HAS (below), a
copy is given what is left of it. Any
other answer is the agent's own and goes back as
it comes, never kept: its status, its headers but those of one
connection, and its body, a stream as long as it runs. To every answer
of an agent but `cernanto/api` and `cernanto/ui` two headers are
added, `content-security-policy: sandbox allow-scripts allow-forms` and
`x-content-type-options: nosniff`.

A REQUEST A COPY TOOK IS NEVER SENT AGAIN. A COPY TOOK A REQUEST once
its connection stood and, for a request with a body, it said go on; for
one with no body, once the request was sent on it. From that moment no
failure of the connection, whatever its kind or its code, has another
copy asked: it is answered 502, `the copy of agent "<id>" that took the
request is gone`, when no answer had begun, and ends the answer where
it stands when one had. Whether a copy took a request is read from what
happened on its connection, never from a failure's code.

A REQUEST IS OF ONE LIFE, the `life` of the agent's entry at the read
that found it, kept for as long as the request waits. Every later read
of the agent is held to it: where the entry is gone, or names another
life, the agent this request came for is deployed no more, and the
request ends there, with nothing sent and whatever versions the record
still lists: 404, `agent "<id>" of the namespace <namespace> was
deleted while this request waited for it`. An entry that named no life
at the first read holds the request to none.

NO COPY SERVES. Take a mark of the copies' starts, read the agent
again and look at the copies once more. A copy may have started
between the first look and the mark. When none still serves and the
same deployment is a task implementing an OpenAPI document, tell
the controller `need` with the agent id and namespace, just as an
ordinary call awakens a task. This applies to the web UI and other
routed task endpoints too. A plane still bringing up its first API
without an agent record keeps the existing wait.

The router asks only while the client still waits within the original
deadline, never on a refusal from a serving copy or after a copy took
the request. Concurrent requests for the same agent and life share
a wake while it is in flight. Forget it when it settles. An error of
the wake is no answer to the client. Keep the original request,
method, headers and unread body. Wait for a copy to start in this
namespace and look again as before, taking a fresh mark each round.
A controller that does not answer cannot extend or block the wait.
Allow twenty seconds from arrival at most, then answer 503,
`no copy of agent "<id>" is ready`, with `retry-after: 1`.
THOSE TWENTY SECONDS BOUND EVERYTHING THE ASKING
DOES: the moment is looked at before each copy is asked, the first
among them and whatever copies are still to ask, and once it has passed
no copy is asked and the answer is that 503; and a mark, a wait and a
pause are each given what is left of the twenty seconds and no more, a
mark or a wait that has not answered by then being left where it is. A
request that finds a copy at its first look asks for no mark. Where the
marks and the waits cannot be asked, as on a plane that is coming up, a
pause of half a second stands in for the wait, or of what is left of
the twenty seconds at that moment where that is less: a wait that was
left where it is at their end is followed by no pause at all.

COPIES SERVE AND NONE TOOK THE REQUEST, each having refused it or not
taken it: those copies stand, and what such a copy lacked comes back
by itself, with no copy starting. So
no mark is taken and no start is waited for. After a pause of half a
second the copies that serve under the versions already read are listed
and asked again, with no new read of the agent, and again after each
such pause for as long as the twenty seconds last; then the answer is
the same 503. A listing that finds no copy serving any more goes on as
NO COPY SERVES.

When the client goes, the request to the copy is let go too.

## A document

A request that asks for a document is answered by the documents
module: handed the namespace, the path, THE ORIGIN and whether a token
is asked, it answers the OpenAPI document, written back 200 as
`application/json`, or its refusal. THE ORIGIN is the scheme and the
host the client reached the plane by: the host is the request's
`X-Forwarded-Host` when it carries one, else its `Host`; the scheme is
its `X-Forwarded-Proto` when it carries one, else `https` for a request
a front passed on (one that carries `Forwarded` or `X-Forwarded-For`)
and `http` for any other. A token is asked of every request but one
made at this machine itself.

## A call of a function

WHAT AN AGENT OFFERS is asked of the offer, by the namespace and the
agent's id as its address writes it: its functions, each with its
`parameters` and the schema of its `input`. A function it does not
offer is refused as one the agent has not, by the same 404, in the
names it does offer.

THE ARGUMENTS are the request's body: one JSON object keyed by the
function's parameters' names, and an empty body is the empty object.
The body is read whole, 256 MiB at most, a longer one refused 413,
`the arguments are larger than a call carries (256 MiB)`. They are
checked against the function's `input` as it stands, closed and with
no format held, before anything is called or started, and
before anything is made of what the request sent: the call's id and the
header that carries it are made only of an `in` the check let through,
so a name that is no agent's is the check's 400 and never a failure of
this router's own. A body that is no JSON object, or that does
not fit, a name the function does not declare among the faults, is
refused 400 with the kind `contract-violation`: `the arguments do not
fit <function>: <the faults, joined by "; ">; its parameters: <their
names in order, a "?" after one that may be left out>`.

THE CALL IS ASKED OF THE PLANE'S API, the agent `cernanto/api`, called
the API below, as a request passed on to a copy of it by the road and
the rules of Passing a request on:
`POST /v1/agents/<the agent's id, percent-encoded>/call/<function>/stream?namespace=<namespace>`,
the operator's name with it, `content-type: application/json`, and the
body `{args, contractHash, in?}`. `args` is the
function's input as the plane's calls carry it: one parameter as
itself, several as one object keyed by their names, left out for a
function of no parameter and for one whose only parameter the request
left out. `contractHash` is the hash of the contract the arguments
were checked against. Only the runtime can assign the id of a call.
The API's first `accepted.callId` names it. On the external HTTP
response carry that exact id in `x-cernanto-call` once accepted.
An answer before acceptance has no such header. Use the same rule
when a tool makes a call. Never invent a key, predict an id,
or ask the API to use a caller's id.

A CALL IS OF ONE LIFE, AS A REQUEST PASSED ON IS: the `life` the agent's
entry named at the read that found the request's agent. The API holds a
call to the contract it was checked against and knows nothing of the
life the request came for, so this router holds it: before each ask of
the API, the first and every one after a 409, the agent is read once
more by the focused read, and where its entry is gone or names another
life the request ends there with nothing asked, in the status and the
words of a request that waited, 404, `agent "<id>" of the namespace
<namespace> was deleted while this request waited for it`. So a request
whose body came slowly, or that waited for a version, is never run by
an agent landed under its id meanwhile. For a module's function called
inside an agent the life held is that agent's.

THE CHECK MADE FIRST SERVES THE FIRST ASK: the arguments are read and
checked once, before the call's id is made, and what that check
answered is what is asked of the API. They are checked again only
against a contract read again, after a 409.

A MODULE'S FUNCTION is called the same way, with one thing more: the
agent to run it inside, which the request names in its query, `?in=<an
agent's id>`, and there alone. The body carries the function's own
parameters and nothing else, so it is checked against the `input`
without its `in`: a body that names `in`, whatever its value, is
refused 400 as a name the function does not declare, and never moves
where the function runs. The offer lists the choices in the `enum` of
the function's `in`; the query's name is checked against it, one that
is none of them is refused 400 in the words of the check, and the name
goes to the API as the body's `in`, never among the `args`. With no
`in` the module runs by itself.
The accepted call's id comes from the agent it runs inside.

A WORKER'S `run` takes no arguments and is no call. Its arguments are
checked as any function's are, so a body that names anything is refused
400 in the same words and nothing is started. A START IS OF ONE LIFE AS
A CALL IS: the life is the one the worker's entry named at the read
that found the request's agent, the worker is read once more by the
focused read once its arguments were read and checked, and where its
entry is gone or names another life the request ends there with nothing
started, 404 in the words of a request that waited. So a start whose
body came slowly never starts a worker landed under its id meanwhile.
Then it is asked of the
API as `POST /v1/agents/<the worker's id, percent-encoded>/start?namespace=<namespace>`
with an empty body, and the API's answer is the client's as it
came, its status, a 202 for a start, and its body, with no
`x-cernanto-call`.

The API answers a stream of server-sent events. A line that begins
`data:` carries one JSON object; a line that begins with a colon is a
comment and is passed over. The events are read as they come, and one
of two ends the call:

- `{result}`, and for a function that answers nothing an event with
  no member at all, `{}`: answered 200, `content-type:
  application/json`, the value as JSON, `null` for nothing. An event
  that carries any other member is no such end.
- `{error}`, the failure `{kind?, message}`: answered `{error: <it as
  it came>}` in the status of its kind, 400 for `terminal` and
  `contract-violation`, 422 for `judgment-inconclusive`, 503 for
  `retryable` and `target-unavailable`, 500 for any other and for
  none.

An event `{accepted}` says a copy took the call, an event `{record}`
tells a step of it, and an event `{traces: 'off'}` says the agent keeps
no record of its calls, so this stream is the one place its answer
comes; keep the accepted id for the response header and pass over the records, and so is any event that is
neither end. A stream that ends with neither end is answered 502, `the answer of the call <the call's id>
did not come: the call may still run`. Without an accepted id say `the answer did not come: the call may still run`. An answer of the API that is
no stream, a status other than 200, is the client's as it came, its
status and its body, with one exception. A 409 says the contract the
arguments were checked against and the copy that would take the call
are not of one version: the agent was deployed again since the check,
or its new version does not serve yet. Then the agent is read again
and the arguments are checked against its contract of now. Where that
contract is another text, the call is asked again at once; where it is
the same, a mark of the copies' starts is taken and the call is asked
once more, since the copy may have come between the ask and the mark,
and at a 409 still, the next copy of the agent's namespace to start is
waited for and the call asked again, a new mark before each further
ask. A CALL THAT MEETS NO 409 ASKS FOR NO MARK, as a request that finds
a copy at its first look asks for none: the service of those who wait
is asked only where a call has to wait, so a call is made whether or
not that service has a copy. This goes on for twenty seconds from the
first 409 at most, a mark and a wait each given what is left of them
and no more, and then the answer is 503, `agent "<id>" is being
deployed: its new version does not serve yet`, with `retry-after: 1`.
THOSE TWENTY SECONDS BOUND EVERY ASK THAT FOLLOWS THE FIRST 409, as the
twenty seconds of a request to an MCP server bound its asks (below):
each such ask is passed on with their end for its own, the moment
looked at before a copy of the API is asked and once more before the
body is sent to one that said go on, and once it has passed nothing
more is sent and the answer is that 503. A call that a copy took before
then runs for as long as it runs. A MARK OR A WAIT THAT FAILS ENDS
NOTHING, over `/api` and over MCP alike: where the service of those who
wait cannot be asked, the call goes on without it, and a pause of half
a second, or of what is left where that is less, stands in for the
wait.

The request waits as long as the call runs. When the client goes, the
listening stops and the call goes on.

## MCP

An address under `/mcp` is an MCP server, by the transport MCP calls
Streamable HTTP, with one tool for each function its agents offer and
one more of its own. A request is let in as at any address that is not
open, with one refusal more: a request whose `Origin` names a host that
is neither a loopback host nor the host of its own `Host` header is
refused 403, `a page of another site may not use this MCP server`. The
server is asked by `POST` alone; any other method is refused 405 with
`allow: POST`, `an MCP server is asked by POST`. The body is one
message, read whole, 256 MiB at most, WITHIN THE REQUEST'S TWENTY
SECONDS (below): a body that has not come whole when they end is
refused 408, `the message did not come whole in time`, with
`connection: close`, nothing is made of what came of it, and the
connection is closed once the refusal is written.

THE SERVER NAMES ITSELF `cernanto`, of the version `1`, and gives no
instructions. Each request is read as MCP with its method, its whole
url, its headers and its body as they came, and what is to be written
back for it is written as it is, its status, its headers and its body.
Nothing is kept between two requests.

THE TOOLS, answered where a request asks the list, are what the offer
answers for the address, each function a tool under its `tool` for a
name. The offer's refusal is the request's, in its words.

One tool more stands in every list, `wait_for_call`, with the
description `Waits for a long call that is still running, and returns
its answer. A tool of this server that needs more than a few seconds
replies with the id of its call: pass that id here. While the call
still runs, this replies so after a while: call it again with the same
id, as many times as it takes. The call goes on by itself meanwhile.`
and the `inputSchema` `{type: 'object', properties: {id: {type:
'string', description: 'The id the long call was given.'}}, required:
['id'], additionalProperties: false}`. It has no `outputSchema`.

A CALL OF A TOOL finds its tool by looking the name up in that list,
never by taking the name apart. Every answer of it is a tool's result
of one text; a refusal and a failure are a result marked as an error.

- A name that is no tool of the address: `no tool "<name>" at this
  address`, an error.
- The arguments are checked as a call's are, and what does not fit is
  an error in the same words. A module's `in` is one of the tool's
  arguments here and is checked as it came, against the whole `input`:
  a value that is no text of the list, `null` among them, is refused,
  and only an `in` that was left out runs the module by itself.
- For an MCP tool that calls a function, use the same API stream with
  `earlyId=true` in addition to its namespace. Keep the first
  `{assigned: {callId}}` as the call id even before acceptance. It
  names the call for the response header and for following it. This
  event is neither a result nor confirmation that the call started.
  A subsequent `accepted` carries the very same id and confirms
  acceptance. A call already assigned an id is never submitted again.
  The ordinary HTTP function bridge keeps its original query.
  The call is asked of the API as a call of a function is, and its
  end is awaited FOR TWENTY SECONDS FROM THE MOMENT THE REQUEST CAME:
  the moment its headers reached the listener, taken before the request
  is let in and before its body is read, so the check of a token and a
  body that comes slowly are part of the twenty seconds. The life of
  the tool's agent is held as a call's is, read when the request came
  and once more before each ask.
  THOSE TWENTY SECONDS COVER EVERYTHING the request needs: finding the
  tool, what its agents offer, the check of the arguments, and the
  ask. ONCE THEY HAVE PASSED NOTHING MORE IS SENT: the moment is looked
  at before the request is passed on to a copy of the API, and once
  more before its body is sent to a copy that said go on, and past it
  the request is let go with its body unsent, whatever a timer had
  still to do. THE ANSWER ITSELF COMES AT THAT MOMENT TOO, whatever is
  still under way: a read of the plane's records, the offer and its
  schemas, a mark or a wait that has not answered by then is left where
  it is, never awaited past the twenty seconds, and the result is made
  of what is known at that moment, the error that nothing was called
  where the call was not asked yet.
- Its answer in time is the result: the value, given with the tool's
  output schema where the tool has one.
- Its failure in time is an error: `<the failure's message>`, and
  after it ` (<its kind>)` where it has one. A failure that says the
  agent's version was replaced while the call waited in it (its
  message holds `is replaced`) reads instead: `The agent was deployed
  again while this call was waiting in it. The call has ended, but it
  may already have done some of its work. Look at its trace before the
  tool is called again: cernanto trace <the call's id>`.
- THE ANSWER DID NOT COME: the API's stream ended with neither end,
  or broke, its connection cut or a read of it failed, at any moment
  and also after an `accepted` event; or the copy of the API that took
  the request is gone. A stream that broke says nothing of the call,
  and is never read as a call that still runs. The call may
  have been made and may still run, so the result is the error `The
  answer of this call did not come, but the call may still run or may
  still start. Its id is <the call's id>. Call the tool wait_for_call
  with this id. Do not call <the tool's name> again for this: that
  would start a second call.` Only include the id and follow instructions if
  the id was assigned or acceptance was heard.
- A worker's `run` is started as over `/api`, its arguments checked
  first and its life held as a call's is, read when the tool was found
  and once more before the start is asked, a worker deleted or landed
  anew meanwhile being an error in the words of a request that waited,
  with nothing started; the result's text is the API's answer as JSON,
  an error where
  its status was no 2xx. A start that was sent and not answered in
  time, or whose answer did not come, is the error `The start of <the
  tool's name> was sent, and its answer did not come. It may have
  started. Do not call <the tool's name> again before a person looked
  at it: cernanto ls <the worker's id> -n <namespace>`, and one that
  was not sent in time is the error that nothing was called, below.
- NEITHER IN TIME: the listening stops, the call goes on, and the
  result is an error, so that no client holds it to the tool's output
  type, in one of three texts. Where the agent keeps no record of its
  calls (an event `{traces: 'off'}` came): `This is a long call and it
  is still running; nothing failed. Its agent keeps no record of its
  calls, so its answer cannot be asked for later, and wait_for_call
  cannot give it. Do not call <the tool's name> again for this: that
  would start a second call. To have its next calls recorded, a person
  can run: cernanto traces <the id of the agent the call's id names>
  on -n <its namespace>`. Else, where a copy took the call (an
  `accepted` event came): `This is a long call and it is still running;
  nothing failed. Its id is <the call's id>. Call the tool
  wait_for_call with this id to wait for it and get its answer. Do not
  call <the tool's name> again for this: that would start a second
  call. To stop it, a person can run: cernanto cancel <the call's
  id>`. Where the id was assigned but no acceptance was heard after
  sending the body, say `Acceptance was not confirmed. The call may
  still run. Its id is <the call's id>. Call the tool wait_for_call
  with this id. Do not call <the tool's name> again for this.`
  Only when no id was heard, leave out the id and follow instructions. THE FIRST TWO SAY WHAT THE CALL IS DOING where
  steps were told while it was listened to: after `nothing failed.`
  the text goes on ` The last steps:`, then a line for each of the last
  five, written as Waiting for a long call writes a step and the line
  after the steps, and the rest of the text begins on a line of its
  own.
- THE CALL IS ASKED OF THE API from the moment its body was sent to a
  copy of the API that said go on; a start, which has no body, from the
  moment its request was sent. From then on the call may be made
  and may run even if the client got only an id or the connection broke. Where the twenty seconds pass before that moment,
  the request is let go and the result is the error `Nothing was
  called: the plane was not ready in time. Call <the tool's name>
  again.` Only where nothing was called does an answer say to call a
  tool again.

## Waiting for a long call

`wait_for_call` takes the `id` of a call and follows that call for
twenty seconds from the moment its request came, at most. The id is the
exact id handed back on assignment, `<agent's whole id>:c-<uuid>`,
a UUID generated by the runtime. It names the same agent across
versions. The agent's whole id is everything before the first colon. Refuse
other forms with `"<id>" is no id of a call this server gave`. The
id encodes no time.

The call is followed through the API, as a request passed on:
`GET /v1/calls/<the id, percent-encoded>/stream`, a stream of
server-sent events that ends by itself once the call is over and told
whole. Its events are read as they come: `{call, depth}`, a call
entered, the first one the call itself; `{record}`, a record of the
call last entered; `{lines}` alone, passed over; `{error}`, the
stream's own failure.

- THE STREAM ENDED IN TIME: the call is over. Its answer is in the
  last record of the kind `function` that the stream told of the call
  itself (the records before any second `call` event): its `output`,
  or its `error`.
  - An `error`: the result is an error in the words of a failure in
    time, above.
  - An `output` that is whole: the result's text is the value as JSON,
    `null` where the record has no `output`. The tool declares no
    output type, so the text is all of it.
  - AN ANSWER THAT WAS CUT is never given as a whole one. WHERE THE
    RECORD CARRIES `omittedPaths`, a list of places, each a list of
    member names and item numbers from the record's own root, those
    places are all that was cut: the answer is cut where one of them
    begins with `output`, and with an empty list nothing was, whatever
    the `output` looks like. WHERE THE RECORD CARRIES NONE, the trace
    left its notes in the values themselves, and the answer is cut
    where the `output`, or any value at any depth inside it, is such a
    note: a text that is `[<n> bytes omitted]`, a text that ends with a
    blank and `[<n> bytes omitted]`, or an object whose one member is
    `omitted` with the text `<n> bytes`, `<n>` digits alone. Then, and
    where the stream told no record of the kind `function` for the
    call, the result is the error `This call has ended, but its answer
    was not kept. It may have done its work. Do not call the tool
    again before a person looked at it: cernanto trace <id>`.
- THE STREAM STILL RUNS AT THE END OF THE TIME: the listening stops and
  the result, no error, is `The call is still running.`, then, where steps were told, `The last
  steps:` and a line for each of the last five, then `Call
  wait_for_call again with the same id.` OF THE STEPS TOLD ONLY THE
  LAST FIVE ARE KEPT, here and while a call's own stream is listened
  to, each as the line it will be written as and nothing else of its
  record, and beside them the line of the last record where that is a
  `begin`: a call may tell thousands of steps with large arguments,
  and none of that is held. A STEP is a record of the kind
  `agent-call` (`<target> <function>`), of the kind `step` (its
  `label`), or of the kind `log` whose `level` is not `debug` (its
  `message`, cut at 120 characters); its line is the time of its `at`
  as `HH:MM:SS` in UTC, two blanks, the words, and for the first two
  kinds two blanks and how long it took, its `durationMs` as seconds
  with one decimal and an `s`. Where the last record told is of the
  kind `begin` and `of` a `step` or a `call`, one more line stands
  after them: its time, its `label` or its `<target> <function>`, and
  `running`. How long is said as `<n> seconds` under a minute and `<m>
  minutes and <n> seconds` from there.
- NO RECORD OF THE CALL: the API answers 404 for the stream. The
  result is the error `There is no record of this call. It may still
  be waiting to start, or it may have ended without a record being kept.
  Call wait_for_call again with the same id. Do not call the original
  tool again.`
- THE STREAM BROKE before its end, its connection cut or a read of it
  failed, or the copy of the API that took the request is gone: this
  look told nothing of the call, and it is never read as a call that
  still runs or one that is over. The result, no error, is `The look
  at this call broke off. The call itself is not affected. Call
  wait_for_call again with the same id.`
- The twenty seconds of this tool end its answer as they end a call's:
  whatever is still under way at that moment is left, and the result is
  made of what the stream told so far.
- Any other answer of the API that is no stream is an error in the
  API's own words.

## Tests

The listener binds a real port and passes to the live plane, so the
tests ask `target` alone, which changes nothing. The agents they name
are the plane's own, deployed wherever the tests run, and
`cernanto/api` implements an OpenAPI document on every plane, so an
address of its own answers the agent and never a refusal.

- `/healthz` goes to `cernanto/api` with its path, open; `/` and
  `/ui/js/app.js` go to `cernanto/ui` with their paths, open; and a
  `GET` of `/metrics` is the counter, not open.
- `/api/cernanto/api/` and an address below it with a query go to
  `cernanto/api` with the path from the slash on and the query
  kept, not open.
- A `POST` of `/api/cernanto/api/workload`, exactly the id of the
  module `cernanto/api/workload`, goes to `cernanto/api` with
  the path `/workload`, while a `POST` below it,
  `/api/cernanto/api/workload/nothing-of-the-kind`, is refused 404
  in words that list the module's own functions.
- A `POST` of `/api/cernanto/controller/waits/mark` is a call of the
  function `mark` of `cernanto/controller/waits`, a `GET` of it is
  refused 405, and a `POST` of
  `/api/cernanto/controller/waits/nothing-of-the-kind` is refused 404
  in words that list the agent's functions.
- A `GET` of exactly `/api/cernanto/api` asks for the document of
  the path `api` in `cernanto`; a `GET` of
  `/api/cernanto/controller/` for that of the folder `controller/`; a
  `GET` of `/api/cernanto` and of `/api/cernanto/` for that of the
  namespace, the path empty; and a `GET` of `/api` for that of
  `default`.
- A `POST` of exactly `/api/cernanto/controller/waits` is refused 404
  in the words that say where the functions of
  `cernanto/controller/waits` are called, since the agent above it,
  `cernanto/controller`, has no function `waits`.
- A `POST` of `/mcp` is the MCP server of `default`, the path empty;
  of `/mcp/cernanto`, and of `/mcp/cernanto/`, that of `cernanto`, the
  path empty; of `/mcp/cernanto/controller/`, the folder `controller/`;
  and of `/mcp/cernanto/controller/waits`, that one agent.
- An address of a namespace named for the test with a random suffix, a
  namespace that is no namespace's name, and an address outside `/api`
  are each refused 404.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
