# File intake

Type: interface

List a relative directory or the account root with names, kinds,
sizes and modification times. Read a regular file as its name and
original native bytes. Support a named account. Stay beneath the
account root. Refuse absolute paths, parent traversal, links, files
over 10 MiB and files changing during transfer. Never write.

## Tests

On the demo account list supplier-invoices/samples, read A.pdf
and H.pdf and compare the two distinct PDFs. Read the original bank
reference in shared/examples/mt940.txt. Refuse a missing
file, a folder as a file and a parent path.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
