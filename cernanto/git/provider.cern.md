# cernanto/git/provider

Type: interface

One way of logging in to the server of a git repository: it gets a
login from a person, keeps it for a namespace, and answers what git is
handed with a command. Five functions, each given the `namespace` and
the repository's `address`.

THE LOGIN IS A NAMESPACE'S, AT A HOST. The host is the host of the
address, in lowercase, with its port where the address names one. An
implementor keeps the login as an account of its own, named
`<namespace>@<host>`, so two namespaces at one host have a login each,
and one namespace has one at each host. A LOGIN IS TAKEN once `taken`
was said for it: the repository answered with it.

`login` gets a login for the namespace at that host. Beside the two
it takes optional settings: `commits`, true when the namespace commits
to the repository, so that the login must write as well as read;
`attended`, true when a person is there to answer; `renew`, true when
a new login is asked for in the place of one that was taken; and
`refused`, the repository's own words when it refused the login that
`credentials` last answered. A login that was never taken is gone on
with, whatever the settings say: the same ask, the same key. A login
that was taken stays as it is, unless `renew` is true or `refused` is
given: then it is replaced. Without `attended` nobody is asked
anything. It answers `given`: true when a login stands that the
repository has not refused, to be tried now; false when the command
that needed the login cannot go on, with `words`, what its person is
to read and to do.

`credentials` answers what git is handed for one command. ITS ANSWER
CARRIES THE OS MODULE'S `Secret` MARK IN THE CONTRACT: the function is
declared to answer `Secret` of the four kinds below, so that no trace
records its call. It takes, beside the two, an optional `held`, true
when the caller holds the repository's record, which is the one hold
under which a login that ran out is renewed. It answers one of four,
by `kind`: `basic`, with the `username` and the `password` that the
server is sent; `key`, with the `privateKey`, the text of the private
half of an ssh key, and `knownHosts`, the lines of the host's own keys
that the command is held to; `none`, when no login is kept; and
`expired`, when the login ran out and `held` was not given.

`taken` says that the repository answered with the login that
`credentials` last answered for the namespace at that host, and
answers `taken`: true when a login is kept, false when none is.

`describe` answers the login as a person reads it: `way`, `token`,
`key`, `sign-in`, or `none` when no login is kept; `line`, one line
that says the way, when the login was given and by whom where that is
known, and as whom the provider knows it where it says so; `taken`,
whether the repository has answered with it; and, for a key,
`publicKey`, the one line of its public half, and `hostKey`, the
fingerprint of the host's key that its commands are held to. It
answers no secret.

`forget` forgets the login of the namespace at that host, and answers
`forgotten`: true when one was kept, false when none was. AN
IMPLEMENTOR'S ACCOUNTS ARE ITS OWN, whichever agent it answers inside:
where forgetting an account asks whose it is, an implementor names
itself, by its own id in the namespace `cernanto`.

## Tests

Every implementor's tests use a namespace's name of their own making
and a host that is a loopback address, and prove that a namespace
which was never given a login answers `kind` `none` from
`credentials`, `way` `none` from `describe`, `taken` false from
`taken` and `forgotten` false from `forget`; and that `login` without
`attended` raises no ask of a person.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
