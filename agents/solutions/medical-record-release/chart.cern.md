# Chart evidence

Type: interface

Find a patient's visits by exact date or reference, keeping every
match with the original day, month, relative year, clinic, staff and
document tags. List all their documents including restrictions.
Return a document's original content in the chart packet format
only for its exact patient and visit. Refuse restricted, missing or
mismatched content. No permission to release records.

## Tests

For the local chart check PT-001 on June 12 and July 12 of the
previous year. Check distinct discharge summaries PT-001-1-DS and
PT-001-2-DS on their matching visits PT-001-1 and PT-001-2. Reject
the June file on the July visit and a different patient.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
