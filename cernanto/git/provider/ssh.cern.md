# cernanto/git/provider/ssh

Type: module

Implements: cernanto/git/provider
Uses: cernanto/auth, cernanto/documents, cernanto/machine

A login to a git server by an ssh key that the plane makes: a person
adds its public half at the server, and its private half never leaves
the plane. It asks nobody anything, and nothing waits: the command
that needed the key is refused with the key in its words, and said
again it uses the key.

THE HOST is the address's host, with the port after a colon where the
address names one (`ssh://git@host:2222/…`); an address of the form
`git@host:path` names none, and the port is then 22.

## The key

THE KEY of a namespace at a host is one RSA pair of 4,096 bits with no
passphrase, made by `ssh-keygen -q -t rsa -b 4096 -N "" -C "cernanto
<namespace>" -f <file>`, in a folder of this agent's own that only
its owner reads and that is removed once the two halves are read. It
is made under the temporary folder that the basics of a child's
environment name, `TMPDIR`, else `TEMP`, else `TMP`, and under this
copy's working folder where they name none. Every command here is run directly, hidden, under the basics of
a child's environment and given thirty seconds. Where the machine has
no `ssh-keygen`, the call fails with exactly `ssh is not on this
plane's PATH: install the OpenSSH client, and start the plane from a
shell that has it`.

TWO THINGS ARE KEPT, IN THIS ORDER. First THE PRIVATE HALF, sealed,
as the value of an account of this agent's own that is named for the
pair alone: `<namespace>@<host>+<mark>`, the mark eight hex digits
drawn for that pair, under the host as its provider. Only then THE
KEY'S RECORD, the document `git/key/<namespace>@<host>`, as JSON:
`pair`, that account's name; `publicKey`, the one line of the public
half; `knownHosts`, the lines of the host's keys; `hostKey`, the
fingerprint of the host's key; `taken`, false; and `madeAt`, the
moment as an ISO date and time. The record is written only where none
stands, and for a new key in the place of one that was taken, only
where the record is still the text that was read. THE ONE WHOSE WRITE
LANDS HAS MADE THE KEY. One whose write did not land forgets the
account of the pair it made, and goes on with the record that stands.
So the record never names a pair whose private half is not kept.

THE HOST'S KEY is read with no login when a key is made, by
`ssh-keyscan -t rsa,ecdsa,ed25519 -p <port> <host>`: `knownHosts` is
the lines it printed that are no comment, and `hostKey` is the
fingerprint that `ssh-keygen -lf <a file of those lines>` prints for
the first of the kinds ED25519, ECDSA and RSA that the host answered,
as `<bits> <fingerprint> (<kind>)`. A host that answers no key, the
command failing or printing no such line, makes no key: `login`
answers `given` false with exactly `<host> answered no ssh key on port
<port>`.

## The five functions

`login` makes the key where none stands. Where a key stands that was
never taken it is gone on with, whatever was asked. Where the key
that stands was taken, a new one is made in its place when `renew` is
true or `refused` is given, the account of the pair before forgotten
once the new record landed. It always answers `given` false, with THE
WORDS below: a key is tried by the command said again, and never by
this one.

THE WORDS are what a person reads to add the key. The first line is
exactly `<host> does not take this plane's key yet. Add it, and say
the command again.` Then numbered steps. The first step says to check
the host's key, `hostKey`, against a list that is not this plane's:
for `github.com`, `gitlab.com` and `bitbucket.org` the host's own page
of its ssh key fingerprints, and for any other host whoever runs the
server. The steps after it say where the key goes, by the host, the
repository named by its path in the address without a closing `.git`:

- `github.com`: a deploy key of that one repository, with its write
  access allowed where `commits` is true.
- `gitlab.com`: a deploy key of that project, with write permissions
  granted to it where `commits` is true.
- `bitbucket.org`: an access key of that repository, which only
  reads. Where `commits` is true the steps say so, and say the two
  ways that write: a key of a person's own account, which reaches all
  that the person reaches, or an https address with a token.
- Any other host: where that server keeps the keys that may reach the
  repository, with the right to write where `commits` is true.

The last line of the words is `publicKey`, alone on its line.

`credentials` answers `key`, with the private half and `knownHosts`,
and `none` where no key stands. `taken` writes `taken` true on the
record. `describe` answers the way `key`, the line `this plane's key,
RSA <the fingerprint of the public half>`, followed by `, not taken by
<host> yet` until `taken` was said, with `publicKey` and `hostKey`.
`forget` forgets the pair's account and removes the record. An
account is forgotten as this agent's own: the account of
`cernanto/git/provider/ssh` in the namespace `cernanto`.

The private half is a secret: never record it, never log it, and no
answer but `credentials` carries it. AND NO TEXT OF THIS AGENT SPELLS
THE LINE THAT OPENS A PRIVATE KEY, in the form that ssh's own tool
writes one: no example, no comment and no test. The public registry
takes such a line for a key, and refuses the package that holds it.

## Tests

Uses: npm:ssh2
Mocks: cernanto/auth

The tests serve an ssh host of their own on a loopback port for their
duration, with the ssh2 npm package and a host key of their own
making, and name it in every address as `ssh://git@127.0.0.1:<that
port>/test/desk.git`. The mock keeps what is stored under each
account and what was forgotten. The tests prove, each with a
namespace's name of their own making, and remove the records they
made: a first `login` answers `given` false with words whose first
line is the exact one, whose last line begins `ssh-rsa ` and ends
`cernanto <the namespace>`, and whose steps name the fingerprint of
the test host's key; `credentials` then answers a private half that
the granted ssh package reads as a private key, whose public half is
the one that the words ended with, and the test host's key among
`knownHosts`; a second `login` answers the same public half;
after `taken`, `describe` no longer says `not taken`, and a `login`
with `renew` answers another public half and forgets the first pair's
account; two `login` calls made at the same moment for a new
namespace answer one public half, and one pair's account alone is
kept; and an address at a loopback port where nothing listens answers
`given` false with the exact words of a host that answered no key.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
