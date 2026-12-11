# cernanto/git/provider/bitbucket

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, npm:simple-oauth2

A login to Bitbucket by a sign-in through the browser, with an OAuth
consumer of the plane's own in a workspace there: a person approves
in their browser, and nobody ever sees the token. The login of a
namespace at a host is this agent's account `<namespace>@<host>`,
signed in under the host as its provider. It serves `bitbucket.org`.

THE CONSUMER is asked for once for a host, as this agent's account
that is named for the host alone, `<host>`: its key, and its secret,
hidden. Every namespace that signs in at that host uses that one
consumer. The ask opens `Signing in through the browser takes an
OAuth consumer of your own at Bitbucket, once for this plane.` Its
steps: in the workspace's settings, under OAuth consumers, add a
consumer; give it the plane's own address for a sign-in as its
Callback URL, which Bitbucket requires, the address written out in
the step; tick the permissions Account: Read, and Repositories: Read
and Write; save it, copy its Key and its Secret, and paste the two.
The page its steps start at is `https://bitbucket.org/account/workspaces/`.

THE SIGN-IN is Bitbucket's own: its page at
`https://bitbucket.org/site/oauth2/authorize` and the exchange of the
code at `https://bitbucket.org/site/oauth2/access_token`, for the
scopes `account` and `repository`, and `repository:write` as well
where the namespace commits. For a host other than `bitbucket.org`
both are at the address's own scheme and host, under the same two
paths, and so is who signed in. WHO SIGNED IN is asked of Bitbucket
once with the new token, at `https://api.bitbucket.org/2.0/user`, and
for another host at `<the address's scheme and host>/2.0/user`, and
kept with the token: the `username` there.

THE TOKEN RUNS OUT IN TWO HOURS AND IS RENEWED. So `credentials`
renews nothing by itself: where the token that is kept has run out,
or runs out within a minute, it answers `expired`, unless `held` is
true. With `held` it renews the token where a code is exchanged,
keeps the new token with what renews it and the moment it runs out,
and answers with the new one. A renewal that Bitbucket refuses
forgets nothing and answers `expired`.

`login` signs in only where a person is there. With `attended` it
signs the account in, and answers `given` true once the token is
kept, in three cases: none is kept; the repository refused the one
that is kept, which `refused` says, whether that login was ever taken
or not; and `renew` is true for a login that was taken. A login that
is kept and falls under none of the three stands as it is, and it
answers `given` true with nobody asked. Without `attended` it asks
nobody: where a login is kept that the repository has not refused it
answers `given` true, and otherwise `given` false with exactly `<host>
asks for a login, and nobody is here to give one`.

`credentials` answers `basic`, with the user name `x-token-auth` and
the token, and `none` where no login is kept. It asks a person
nothing: where a renewal needs the consumer and none is kept, it
answers `expired`. `taken` says that the
provider took the login. `describe` answers the way `sign-in` and the
line `signed in with Bitbucket as <the username>, <when>`, the moment
as an ISO date and time, followed by `, not taken by <host> yet`
until `taken` was said. `forget` forgets the namespace's account and
leaves the consumer, as this agent's own: the account of
`cernanto/git/provider/bitbucket` in the namespace `cernanto`.

The token, what renews it and the consumer's secret are secrets:
never record one, never log one, and no answer but `credentials`
carries the token.

## Tests

Mocks: cernanto/auth

The tests serve a Bitbucket of their own on a loopback port for their
duration, over http: it answers `/site/oauth2/access_token`, for a
code and for a renewal, each time with another token, with what
renews it and with the seconds it lasts, which the test sets; and
`/2.0/user`. They name it in every address as `http://127.0.0.1:<that
port>/acme/desk.git`. The mock keeps what is stored under each
account, answers the consumer's ask with the two fields that the test
laid ready, answers a sign-in with a code as if the browser had come
back, and records every ask it was handed. The tests prove, each with
a namespace's name of their own making: a first `login` with
`attended` asks for the consumer once, under the account named for
the host alone, and then signs in; in a namespace that commits the
sign-in asks for `repository:write`, and in one that does not it asks
for none; `credentials` then answers the user name `x-token-auth`
with the token that the test's Bitbucket gave; with a token that
lasts no time, `credentials` answers `expired` without `held`, and
with `held` the next token that the test's Bitbucket gave; a `login`
with `attended` and `refused`, for a login that was never taken, signs
in again, and `credentials` then answers the next token; a login that
was taken stands at a `login` with `attended` alone, and is signed in
again with `renew`; `describe` says `signed in with Bitbucket as` the
name that the test's Bitbucket answered; and `forget` has the mock forget the namespace's account of
`cernanto/git/provider/bitbucket`, and leaves the consumer's.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
