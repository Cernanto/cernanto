# Initial interface providers

Uses: cernanto/controller, cernanto/documents

Set a workspace's initial interface providers after its first installation.
There are exactly three permitted callers. Accept a call whose caller
has no agent id. Also accept the agents cernanto/gateway and
cernanto/git in the platform namespace. Refuse every other caller
before reading any record.

`installDefaults` takes a namespace and a map named `defaultImplementors`
from interface id to provider id. Return the number of settings added as
`added` and the number already present as `kept`. The map carries public
agent names only. Never return, log or change an existing setting.

Check the entire map before the first write. Require a namespace the
controller lists, other than cernanto. Both ids must be local agent paths
of lowercase letters and digits with single hyphens inside each segment.
Reject platform ids, empty ids, non-string values, arrays and any name
with a segment named constructor, prototype or __proto__. An empty map
changes nothing.

Read the controller's `agents` entries of that namespace, not its
workload figures. Exclude a temporary entry by the presence of its
`form` field alone. An ordinary agent can have a name ending in
-test, -tester or -standalone. The key must name a deployed interface. The
chosen agent must be deployed there and claim that interface in its
implements list with the sha256 hex of the current contract text.
The entry's id and each claim id are already local. Match them
exactly as written, without adding or removing a namespace prefix.
Refuse an invalid pair naming the interface and the problem. Never
include an invalid value in the refusal.

For each valid pair write the JSON string of the provider id to
`config/setting/<namespace>/<interface id>/default` through the
default documents provider. The write rests on absence, exactly once
per key. If another writer got there first, count that key as kept
and leave its value alone. A failure of the store to answer fails
the operation.

## Tests

An ordinary calling agent cannot initialize providers, even for an
empty map or an invented namespace. The repository's operator tests
exercise installation and competing writes.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
