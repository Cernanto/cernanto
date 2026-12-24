# Incident records

Uses: file:incident-records/tickets.json

Read the IT desk's practice records. Look up a ticket by its ID and
return its ID, report, attempted upload size in bytes and published
limit in bytes. Search the evidence of one ticket for a literal phrase
in the record ID, title or text, ignoring case, and return just the
matching IDs and titles in file order. Read one record by ticket ID
and record ID, with its ID, title and text.

A blank search returns nothing in the list. An unknown ticket or a
record outside that ticket fails with status 404. The records are
read-only.

## Tests

IT-41 is over its published limit. On IT-42, searching for "NORTH"
finds the traffic sample. IT-42 cannot read IT-43's record Q7.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
