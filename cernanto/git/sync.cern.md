# cernanto/git/sync

Type: worker

Uses:

- cernanto/git
- cernanto/webhook

Keeps the namespaces that follow a git branch in sync by itself: it
asks for a look at them when one is due, and at once when a provider
posts to its address.

IT DOES ONE THING AT A TIME: it asks for a look, waits for what
providers post, or answers a delivery, and each step begins once the
one before it has ended. When it starts it asks for a look. Each look
answers the moment at which the next one is due; where no moment is
answered, the next is due in three minutes. Until that moment it waits
for what providers post to its own address, one wait after another,
each for a minute at the most and never past the moment. When the
moment comes, it asks for a look. When a delivery comes first, it
answers the delivery, asks for a look when the delivery counted a
wake, and waits again.

A delivery carries the word of the connection it is for in its query,
under `hook`. For a delivery that carries the word, it counts a wake
for that word and answers the delivery with the status 204 once the
wake was counted. A delivery that carries no such word is answered
with 204 and counts nothing. Nothing else of a delivery is read. The
word is a secret: never record it, never log it.

A WAKE THAT WAS NOT COUNTED IS NOT ANSWERED AS ONE THAT WAS: a
delivery whose wake could not be counted is answered with the status
503, which tells its provider that the delivery was not taken, and no
look is asked for it.

Whatever fails is told on the console in its own words, and it goes
on: a look that fails leaves the next one due in three minutes, and
after a wait that fails the next wait begins five seconds later.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
