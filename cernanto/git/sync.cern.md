# cernanto/git/sync

Type: worker

Uses:

- cernanto/git
- cernanto/webhook

Keep namespaces in sync with the Git branches they follow. Check for
changes at startup, when the next check is due and whenever a provider
wakes a connection.

Do one thing at a time. Finish each check, wait or reply before
starting another. Use the next check time returned by Git. If it's
missing or unreadable, check again in three minutes.

Until then, wait for webhook deliveries at this worker's address.
Wait at most a minute at a time, stopping sooner if a check is due.
After each wait or delivery, check the time before waiting again.

Use the event ID to reply and the `hook` query parameter to identify
the connection. Read no other part of the delivery, even for debugging.
If it's missing or empty, reply with 204. Otherwise ask Git to count
a wake for that secret. An unknown secret counts nothing and still
gets 204. If counting fails, reply with 503 so the provider knows
the delivery failed. Neither case triggers an extra check.

When Git counts a wake, reply with 204 and check for changes right
away, even if the reply fails. Use the new check time from then on.

Report failures on standard output in their own words and keep going.
Never record or log the secret. Replace it with `***` wherever it
appears in an error message. After a failed check, try again in three
minutes. After a failed wait, pause for five seconds.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
