# cernanto/controller/waits

Type: service

Tells whoever waits which copies of a namespace began to serve, the
moment each does. A call that must know of the next copy to start
waits here, and wakes when the copy's own word that it serves lands.

## What it is told

`copyStarted` takes a copy's word that it serves, with what the word
carried: `agentId`, the copy's agent as its namespace writes it,
`port`, its version's port, `copy`, its number, `host`, the host it
runs on, and `namespace`, `default` when absent. Tell the consumer,
in the contract, that it is told once for each such word, as the
word came. Stamp each arrival, keep the newest 1024 arrivals, wake
every call that waits for a copy of its namespace, and answer `{at}`,
the stamp.

A STAMP is this agent's own clock in milliseconds, and always more
than every stamp and every mark this agent gave before it: where the
clock has not moved past the last of them, the stamp is one more
than that.

## What waits here

`mark` takes nothing and answers `{at}`, this agent's own clock in
milliseconds now, or the last stamp where the clock has not moved
past it. Tell the consumer, in the contract, to take a mark BEFORE
it looks at the copies that run now and to pass it to a wait as
`after`, so that a copy that starts between the look and the wait
still counts.

`waitForCopies` takes `namespace`, `default` when absent, `after`, a
mark or the highest stamp the caller was answered, and an optional
`timeoutMs`. It answers `{copies}`: every arrival of the namespace
that is held and stamped after `after`, oldest first, each as
`{port, copy, at}`. It answers at once when such an arrival is held,
otherwise when the next one of the namespace lands, and when
`timeoutMs` passes first the answer is `{timedOut: true}`. Many
calls wait at once, for one namespace or for many, and one arrival
answers every call that waits for its namespace. Tell the consumer,
in the contract, that the plane's record of a copy it is answered is
`copies/<port>/<copy>`.

## Tests

This agent is the live plane's, so the tests tell it about
namespaces of their own naming, each with a random suffix, and no
real wait is answered by them. A wait taken with a mark before the
telling answers that arrival with its port and its copy; a wait
that began before the telling is answered when it lands; many waits
for one namespace are all answered by its one arrival; two arrivals
told after one mark are answered together, the older first, and a
wait handed the higher of their stamps as `after` is left waiting; a
wait for a namespace nothing tells about answers timed out at its
short timeout, an arrival of another namespace landing meanwhile;
and of two arrivals told one after the other the second carries the
higher stamp.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
