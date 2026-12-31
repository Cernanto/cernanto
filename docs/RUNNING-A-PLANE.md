# Running a plane on your own servers

A plane is a running Cernanto system. On a laptop, `cernanto dev` starts the
whole system. This guide covers Linux servers. Start with one and add more
as you need capacity.

Each server runs the Cernanto host, `cernanto-host`. The release's
`cernanto-agent` runs the host job, `cernanto/host`. The servers coordinate
through records in a shared store. The controller records what each agent
should run and assigns each copy to a host. The host job starts and stops
the copies assigned to that machine. If a server fails, its agents recover on
another server using their journals and, on Linux, the snapshots that the
host job takes and restores.

The software and license are the same on your laptop and your servers.
Production use on your own machines is free at any scale. You handle the
setup yourself. Plan on an afternoon.

On any cloud, each machine needs a hostname, access to the store and a private
address that the other servers can reach. There are two ways to store the data.

- On a laptop or a single server, the store uses files and SQLite on the local disk.
- On AWS, one DynamoDB table holds the records and journals. One S3 bucket holds
  the packages, payloads and snapshots. Both span three availability zones.
  Each server uses its instance role to reach them. No process receives
  credentials from the plane.

## The shape

- **A server**: the host (`cernanto-host`) and the copies it starts as
  processes. Services stay resident
  unless the operator lets them park; tasks start on demand and end after
  their idle minutes.
- **More servers**: any number in the same zone, each the same shape, joining
  by writing its heartbeat record; the controller places copies on them by
  their room, and a dead server's copies come back on the others.
- **The store**: DynamoDB and S3 for the servers, the plane's place one url
  every process reads, `dynamodb://<region>/<table>?bucket=<bucket>`. One
  table: a partition key `pk` and a sort key `sk`, both strings, the TTL on the
  attribute `expires`, on-demand billing. One bucket, private, whose
  lifecycle rule expires the objects under `traces/` after eight days (a
  trace record's text above 64 KiB rides the bucket, and the traces are
  kept seven days at most).
  The servers' role may read and write both and nothing else of the account's.
- **The copies' call servers.** Each copy opens an HTTP server on the machine’s
  private address. It uses a port from 20000 to 20999. Allow connections to
  those ports only between the plane’s servers. Each host’s firewall accepts
  connections to those ports only from private address ranges.
- **The plane's address**: port 7434 on every server, in plain http. The
  router holds it, the agent that lets a request in and passes it on: the
  plane's API, its web UI and every agent's own address answer there. What
  reaches it from outside is a front of your own that terminates TLS, under a
  DNS name of yours (below).

## Before you start

Each server: a supported Linux (the servers we prove on run Debian 13, whose
repository ships CRIU 4.1.1; Ubuntu 24.04 and Amazon Linux 2023 run the plane
too, with snapshots off because their CRIU is 3.17), x86_64 or arm64, with:

- Node.js 26 or later with npm, to install a release with; the plane itself
  runs on the release's own Node, which the install lays (below).
- The tools the host job uses: `nftables` (the host's own firewall table), `util-linux` (`unshare`, `setpriv`, `mount`: the agents'
  namespaces and the drop to their user), `procps` (the measurements and
  `kill`), `tar`, `gzip`, `libatomic1` on Debian and Ubuntu (`libatomic` on
  Fedora and Amazon Linux), and `criu` 3.18 or newer
  where the distribution ships one (snapshots stay off without it, and the
  host says so in its heartbeat).
- The store: a DynamoDB table and an S3 bucket as above, and an instance role
  that may use them (the policy is a dozen actions on the two resources).
- Private network between the servers: TCP 20000 to 20999 (the copies' call
  servers) open among them and from nowhere else, and the plane's port 7434
  open to your front alone and never to the world. No agent has a port of
  its own: an agent is reached by a call from another agent, over MCP or at
  its API's address, all of it on the plane's port.
- Allow SSH only from inside your network. A bastion inside the network can
  reach port 22. An outside address cannot. Your cloud’s session manager
  (SSM on AWS) needs no open port.
- Restrict access to port 7434 in your network rules. The host’s own firewall
  accepts connections to port 7434 from anywhere. Once the host applies its
  firewall rules, it accepts SSH and calls to the plane’s call ports only from
  private address ranges and drops all other new connections.
- What the local MCP servers of your agents run on. An agent that names a
  local server by its command runs that command as a child of its own
  process, as the agents' user, wherever the plane places it, so the program
  must be on every server; the compile starts it too, to read its tools. A
  server run by `npx` needs nothing more; one run by `uvx` needs `uv` on the
  path; one that reads a repository needs `git`.
- `git` 2.31 or later on every server, where a namespace is kept in a git
  repository ([Git](#git), below), and `ssh` where the repository is reached
  with a key.

## The folders and the user

```sh
useradd --system --uid 1800 --home /var/lib/cernanto/agents --shell /usr/sbin/nologin cernanto
mkdir -p /opt/cernanto/bin /opt/cernanto/releases /etc/cernanto /var/lib/cernanto/agents
chown root:root /var/lib/cernanto
chown -R cernanto:cernanto /var/lib/cernanto/agents
```

Every agent process runs as `cernanto`, one fixed uid on every server, which a
snapshot records and a restore needs. The data folder,
`/var/lib/cernanto`, is the host job's home and root's alone: the release's
host job runs there with the launcher's privileges and keeps its own folders,
the plane's secrets and the snapshots it takes. One folder inside it,
`/var/lib/cernanto/agents`, is the agents' user's, the plane's root: the
versions' folders of every other agent and their closure store. Nothing an
agent can write is run or trusted by root.

## The machine file

The one fact a server cannot read off itself is the plane's place: the store
every process of the plane speaks. It stands in `/etc/cernanto/machine.json`,
root's and readable by all, beside the server's private address, which the
copies' call servers bind; the file carries these two facts and nothing else:

```sh
cat > /etc/cernanto/machine.json <<EOF
{ "store": "dynamodb://us-east-1/cernanto-plane-prod?bucket=cernanto-plane-prod-123456789012", "address": "$(hostname -I | awk '{ print $1 }')" }
EOF
```

A server without the file runs the files and SQLite store under the plane's
root, a single server's plane on its own disk.

Write the file before you install the release: a server holds the platform's
packages that fit it, the ones of its own store, and the install reads the
store here.

## Install the release

A release is the runtime and the platform's packages at one version. It is
laid under `/opt/cernanto/releases/<version>`, never under a `current` link: a
version of an agent keeps the release it was born with, and a restore maps the same
binaries by path.

The runtime and the cli are two packages on npm, and the platform's agents
are packages of the Cernanto registry, `packages.cernanto.com`, like any
agent's. npm lays the two packages into a folder of the release's own, and
`install-release`, a program of the cli, completes the release:

```sh
V=$(npm view cernanto@latest version)     # the newest release, or the one you name
npm install --prefix /opt/cernanto/npm/$V cernanto@$V @cernanto/runtime@$V
node /opt/cernanto/npm/$V/node_modules/cernanto/dist/install-release.js /opt/cernanto/npm/$V /opt/cernanto/releases/$V
```

The installer verifies each platform package against the list in `@cernanto/runtime`.
It selects the document, object and trace reader implementations for the server's
store. The shared `cernanto/machine` module reads machine facts from the runtime.

The installer also supplies Node. The release
names the Node it runs on, and that very version is taken from nodejs.org,
held to nodejs.org's list of checksums, and laid at `bin/node` of the release
folder with npm beside it, so every server of a plane runs one Node whatever
each machine's own is, which a restore on another server needs. The launcher
puts that Node's folder first on the path of everything it starts, so an
agent's packages are installed with the release's npm and their install
scripts find the release's `node` by its name, on a server that has no Node
of its own. And it lays
the release folder over the install, whole: the folder appears under its name
once everything is in it, and one that stands is left as it is.

The Node you run npm with is a tool of the install and never runs the plane:
any Node 26 or newer does.

The launcher and the chooser come from the release:

```sh
install -m 755 /opt/cernanto/releases/$V/runtime/materialize/bin/cernanto-host /opt/cernanto/bin/
install -m 755 /opt/cernanto/releases/$V/runtime/materialize/bin/cernanto-release /opt/cernanto/bin/
```

A server reaches three hosts to install a release and bring a plane up:
npm's registry, the Cernanto registry and nodejs.org. A closed network names
a mirror of each: npm takes its registry from its own configuration, and
`install-release` takes a packages host as its third argument and a source of
Node archives as its fourth (the folder that holds one folder per version, as
`https://nodejs.org/dist` does). Whichever host serves a package, it is held
to the digest the runtime's list names.

`cernanto` is the cli, which you use to reach the plane; the plane puts the
platform's packages onto itself from the release folder. The launcher starts
the host from the highest release installed under `/opt/cernanto/releases`,
the one the chooser beside it, `cernanto-release`, names (the newest packed; a
folder still being laid is never chosen); an upgrade is a new release folder,
below.

Pin the versions: every server of a plane runs the same release, and a host
upgrades to the next one by a new release folder, never by `npm update`.

A server whose machine file changed its store after a release was installed
holds the other store's packages: run `install-release` again, which pulls the
ones that fit, before the host starts. A plane that finds one installed for
another store says so in words at its first call and binds nothing.

## The snapshot key

A copy's snapshot is signed with the plane's snapshot key, one secret
every server shares: the file `/etc/cernanto/snapshot.key`, root's alone. A
privileged host without it refuses every snapshot and restore by name (`no snapshot
key at /etc/cernanto/snapshot.key`) and keeps the journals alone. Make the key
once, on the first server, and lay the same file on every server after it:

```sh
head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > /etc/cernanto/snapshot.key
chmod 600 /etc/cernanto/snapshot.key
```

## The kernel's settings

```sh
cat > /etc/sysctl.d/90-cernanto.conf <<EOF
kernel.io_uring_disabled = 2
net.ipv4.ip_local_reserved_ports = 20000-20999
EOF
sysctl --system
```

io_uring off, since Node's event loop opens rings CRIU cannot save; the plane's
call ports reserved, so the system never hands one of them to an outbound
connection as its source.

## Reaching the plane from outside

The plane speaks plain http on port 7434, on every server, and nothing of
the plane terminates TLS. Put in front of it what you already use for that: a
load balancer of your cloud under a certificate of your own name, or a reverse
proxy. Your laptops and pipelines reach the plane there, by its https address.
A plane nobody reaches from outside needs none: its operator works at a
server's own terminal, or through a tunnel to it.

Three rules hold for whatever stands in front:

- It comes to the plane at a server's private address, never at the
  loopback. A request made on the server itself, at `127.0.0.1:7434`, is the
  operator's with no token, which is how you work at the server's own
  terminal; every other request carries an operator token. The router takes a
  request for the server's own only when it also names a loopback host and
  carries no mark of having been passed on (`Forwarded`, `X-Forwarded-For`):
  a front that sets those is held to its token wherever it comes from, and
  one that sets none must come by the private address.
- Port 7434 is open to the front alone and never to the world: an operator
  token would travel in clear.
- The plane holds a request for as long as its call runs, and a stream for
  hours. Every listener of the plane keeps its connections alive by TCP, a
  probe a minute, which a front that passes connections on (a network load
  balancer) counts as life. A front that counts a request's bytes alone (an
  application load balancer, a reverse proxy) is given an idle time to match,
  or it ends a quiet call.

One check tells you the front is right. From outside,
`curl -s -o /dev/null -w '%{http_code}\n' https://plane.example.com/api/cernanto/api/v1/ls`
answers `401`, and the same request with the header `Authorization: Bearer
<the operator token>` answers `200`.

**The web UI.** Every server serves the plane's [web UI](UI.md) at the root
of the plane's address. The UI sends no token, so it works for a request made
on the server itself: open a tunnel to a server's own address,
`ssh -o ExitOnForwardFailure=yes -L 7435:127.0.0.1:7434 <server>`, then
`http://127.0.0.1:7435/` in your browser. The tunnel takes a local port of its
own, since 7434 is the port of a plane on your own machine, and with that
option `ssh` stops when it cannot take the port: the screen you open is the
server's and never your own plane's. The browser then stands at a loopback
address, so the UI takes the plane for a local one: choose its kind under
Settings, This plane. On a plane said to be staging or production a delete asks
for the agent's id, and every button that acts carries the kind. Through your
front a browser carries no token and meets one screen that says so, unless the
front adds an operator token itself, which makes whoever reaches the front an
operator.

## The host, on every server

Nothing else is written for the host: it takes no argument and reads no
file but the machine file. The host's name is the machine's hostname, and so
does every agent it starts.

```sh
install -m 644 $T/cernanto-host.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now cernanto-host
```

Each copy has a thirty-second lease. The plane measures memory use without
setting a limit. The figure covers only the copy’s own process. It excludes
child processes, such as a coding assistant’s session during a compile.

Services stay in memory unless the operator allows them to park. To allow
parking, set `cernanto config cernanto/controller/reconcile park-services=true`
and the autoscaler’s `cernanto/controller/autoscaler/park-services` setting
together.

If CRIU is available, `cernanto/host/snapshots` is on. Copies with a
journal, such as a service, a task on a long call or a running worker, use
snapshots to limit the journal’s size. Once the journal reaches a hundred
entries, the copy requests a snapshot when it’s at rest. At five hundred
entries it requests one even if it’s busy. The host job takes the snapshot,
and the copy discards the journal entries it covers. If the process disappears
and a snapshot exists, the plane restores the copy from that snapshot.

On each server, the release’s `cernanto-agent` command prepares and runs
packages. It runs the release’s host job, `cernanto/host`, with its privileges
intact. The host job sends the host’s heartbeat and uses the same command to
start each copy assigned to the server, including the controller on a new
plane. It asks a copy to stop by writing to its record.

The controller asks the host job on the server running a service to take or
restore a snapshot of that service with CRIU. Where nftables is available,
the host job maintains the server’s firewall table.

The host runs as root so it can run processes for other users. Every agent
process except the host job runs as `cernanto` with no capabilities. Where
CRIU is available, each service has its own PID and mount namespaces.

When the unit stops, `cernanto-host --stop` signals the plane. The host job
stops copies in order so each can serve the ones that stop before it. The
platform agents stop last, with the packages agent after all the others.
At the end of the grace period, the host job terminates any remaining
processes. It exits as soon as none remain. If the host crashes, its unit
restarts it and the journal records the restart.

## The first start

On a new plane, the host job on the first server records which processes to
run and starts them. These include the packages agent, configuration, the trace agent,
the controller and the plane’s API. The controller places the router. Once the
plane responds, it receives the release’s packages without compiling them. A
cold start takes a minute or two.

If no decision provider is set, the host job selects `cernanto/decision/llm`.
The operator sets the coding assistant. Each process discovers its release,
machine and store on the host.
Then:

```sh
journalctl -u cernanto-host -f                           # the host's words: the host job writes no traces, its log is here
cat /var/lib/cernanto/secrets/operator-token              # the plane's operator token, minted once
```

Those two run on the server, as root. The rest run on your own machine, where
the cli is installed (`npm install -g cernanto`), with the token the server
printed:

```sh
cernanto login https://plane.example.com --token <the operator token> --name prod
cernanto ls -n cernanto       # the platform's agents
cernanto cluster hosts        # the hosts, their memory and their pressure
```

The plane is up when `cernanto ls -n cernanto` lists the platform's agents ready
and `cernanto cluster hosts` shows every host ready. Bind the plane's coding assistant (below), and deploy
your agents with `cernanto deploy` from their workspace.

## The engines and their keys

Configure the server's assistant and other engines with settings under their
own agent IDs. An interface's provider is its `default` setting. A configuration
call hides its arguments and result in traces, and a write echoes the setting
name alone. Application output and debug logs can still reveal values. Keep
credentials out of shell history, shared scripts and debug messages.

Use `cernanto config <agent> <name>` to read a value, `name=value` to write
and `name=null` to remove it. Choose one assistant configuration below.
Replace the placeholders with values for that provider.

```sh
cernanto config cernanto/assistant/codex api-key=<api key> mode=api-key   # or claude-code, antigravity, grok-build; plan is a laptop's mode
cernanto config cernanto/assistant default=cernanto/assistant/codex   # the coding assistant: compiles, and every judgment by default
cernanto config cernanto/assistant/codex model=<model>                 # its own coding model and effort, instead of its default

cernanto config cernanto/assistant/opencode model=<provider>/<model> api-key=<api key>   # or a model API, with no tool of its provider
cernanto config cernanto/assistant default=cernanto/assistant/opencode

cernanto config cernanto/decision/model model=typesafe/jev-latest api-key=<api key>      # decisions on a decision model instead, such as Jev
cernanto config cernanto/decision default=cernanto/decision/model

cernanto config cernanto/assistant                                    # an interface's default beside its settings
cernanto config                                                       # settings in the current namespace
```

By default, compilation, search, language-model values and LLM decisions
all use the plane's coding assistant. The host preserves your choice of
decision engine on restart. Selecting a [decision model](HOW-IT-WORKS.md#configuring-a-compatible-decision-endpoint)
leaves the other uses alone.
Any implementor of `cernanto/assistant` deployed on the plane can be bound:
Claude Code and Codex ship with their tools inside the release, and
Antigravity and Grok Build run the `agy` and `grok` programs, which a server
installs from Google and xAI and runs on a Gemini or an xAI API key. A
Grok Build session reads, outside its workspace, whatever the plane's user
can read, as a Codex session does, and it fetches the web: on a plane that
several people share, that is every agent's folder on the server.
A [model API](RUNTIME-AND-GUARANTEES.md#use-a-model-api), `cernanto/assistant/opencode`,
runs no tool and needs the model and its key alone.
A binding takes effect on the next call, with no restart, and a call of the
interface by its id (`cernanto call cernanto/decision decideIf ...`) goes to its
default.

### Using a separate assistant for values or decisions

Set `assistant` on `cernanto/llm` or `cernanto/decision/llm` independently.
To use a model API for both while keeping the current assistant for compilation
and search, replace `YOUR_MODEL_ID` with a model available to your account and
supply the key through your secret manager.

```sh
cernanto config cernanto/assistant/opencode model=openai/YOUR_MODEL_ID api-key="$OPENAI_API_KEY"
cernanto config cernanto/llm assistant=cernanto/assistant/opencode
cernanto config cernanto/decision/llm assistant=cernanto/assistant/opencode
```

The [provider, its key and its address](RUNTIME-AND-GUARANTEES.md#use-a-model-api)
are one set for every caller that selects the model API. Set
`assistant=null` on either consumer to follow the plane again. An
explicit selection that cannot be bound fails. Each consumer's `model`
and `effort` override its assistant's defaults; on a model API, that
model is one of the same provider. A call's `tune` overrides either
setting for that call.

### The plane's address

The plane's address is two settings of the router, `cernanto/router/host` and
`cernanto/router/port`, unset on a plane you install: it listens on every
address at 7434. They are set like any setting and read by the router at its
start. Move the port only with what points at it: your front comes to 7434,
and the cli looks for a plane on its own machine there.

## Namespaces

A plane holds its agents in namespaces, so one project stands on it as
staging and as production under the same ids, and an operator's token
acts in every namespace. [Run staging beside production with
namespaces](NAMESPACES.md) has the commands, what each namespace keeps
and its limits.

What reads or changes a namespace's agents, or their logins, is
refused for a name that is not on the plane's list, with the command
that makes it. A setting is kept under its agent's id whatever
namespace that names: `cernanto config -n <name>` reads and writes
there whether or not the plane lists the name, so a setting written
under a mistyped name is kept, and shows under that name in
`cernanto config -A`. `cernanto config` shows the settings of one
namespace, the platform's with `-n cernanto`, and every namespace's
with `-A`. `-A` lists and nothing else: beside a named agent, a read
or a write, it is refused, so no setting is ever written into a
namespace the command did not name. A setting written by its key, as
the engines' keys below are, is found whatever namespace the command
acts in, since a platform agent's id is the platform's from every one.

## Git

A namespace can be kept in a git repository, so that production runs what
a branch holds: [Keep a namespace in git](run/GIT.md) has the commands. What an
operator needs to know of it:

- **Git runs on the servers.** The plane runs the `git` program as the
  agents' user, on whichever server the work was placed, so every server
  has `git` 2.31 or later, and `ssh` where a repository is reached with a
  key. It reads no git setting of the machine: not the system's file, not a
  user's, and no helper that keeps passwords.
- **The servers reach the repository themselves**, over https or ssh, so the
  repository's host is open to them.
- **What it keeps on disk** is the folder `git` under the plane's root: a
  clone of each connected repository, which a server makes again from the
  repository whenever it has none. Nothing there needs a backup.
- **A login with nobody at the terminal.** `cernanto git clone` and
  `cernanto git remote login` take `--from <file>`, a JSON file of the
  token's fields, or `-` for standard input, so a pipeline connects a
  namespace with no prompt. The plane keeps the login sealed, for that
  namespace at that host. With an ssh address the plane makes the key
  itself and prints its public half, to be added at the repository's
  server: the private half never leaves the plane.
- **Production follows a branch.** Connect it with `--follow`, and keep it
  in sync with `cernanto git remote set --sync-policy automated`. The plane
  then looks at the branch every three minutes. `cernanto git remote`
  prints a webhook address: add it at the repository's server, for pushes,
  and a push is synced at once.
- **Disconnect a repository before its namespace is deleted**, with
  `cernanto git remote remove -n <name>`.

## What to expect

- **Host failure.** Once the controller marks a host gone, tasks and jobs are
  eligible to move. Services and listeners wait one more lease. A move requires
  capacity and a compatible host for any snapshot. Jobs interrupted mid-call
  fail. A single-server plane is unavailable until you restore or replace its
  host. [Several servers](run/SEVERAL-SERVERS.md#if-the-server-dies-during-the-wait)
  explains the sequence and its limits.
- **An agent's API**: at the agent's own address on the plane's port, on every
  server; the router there passes a request to the agent's copy wherever it
  runs. A port an agent opens by itself is the server's it runs on.
- **A long-lived service**: its journal is cut behind each snapshot, so its replay
  at a restore is bounded. Without CRIU it replays its whole journal, correct and
  slower.
- **Platform traces.** Most platform agents start with traces off. The compiler,
  language-model agent, decision implementations and coding assistant modules
  start with traces on. Check [trace defaults and exceptions](run/TRACES.md#on-debug-or-off)
  before handling sensitive data. Totals appear in `cernanto ls -n cernanto`
  at every setting. Changing a trace setting can start a new version.

## Upgrading

Back up the plane before upgrading. Check store compatibility, available
capacity and the releases needed to restore existing snapshots. Install the
new release beside the running one on each host using [the install steps](#install-the-release).

**One live host.** Schedule downtime and restart the `cernanto-host` unit.
Its launcher selects the highest installed release. The controller refuses
both `cluster upgrade` and `cluster drain` with only one live host.

**Several live hosts.** Check `cernanto cluster hosts` and confirm that the
remaining hosts can take the work of a draining server. Then run

```sh
cernanto cluster upgrade <release>
```

A token lets one host at a time drain and stop. Its unit starts the launcher,
which runs the highest release installed in the releases folder. Every host
refuses a request to run a lower release.

Each agent version keeps the release it started with. A service restores its
snapshots with the same binaries that made them. A new version uses the new
release. The plane waits for every host to finish upgrading before it moves
agents to the new release. That leaves room for the other hosts to take over
as each host drains.

Once every host runs the new release, the controller installs its packages
and the platform agents switch to it. If the packages include a new controller,
that controller installs them again under its own rules before the upgrade
counts as complete.

Before taking a machine down, use `cernanto cluster hosts` to find its name.
Run `cernanto cluster drain <host>` so the other hosts can take its copies.

Existing agent versions keep the runtime release they started on. Deploy a
changed package to create a version on the new runtime. Keep earlier releases
available while their versions are still in use.

The runtime checks the journal's recording format before replaying a body.
An incompatible task call fails. A service that cannot reconstruct its memory
retires that process. Inspect the call and check receipts for external effects
before deciding whether to submit new work.

## Installing again over a previous plane

**Replacing a server on the same plane.** Reuse the compatible store, snapshot
key and required releases. Keep the original store intact. Check the new
host's status with `cernanto cluster hosts` before retiring the old machine.

**Starting a separate plane or encountering an incompatible store.** A fresh
store starts with no deployed agents, settings, logins or call history. Stop
all writers before taking a consistent backup of the original plane. Preserve
the records, journals, receipts, objects, snapshots and keys together. Configure
all hosts of the new plane to use a new table and bucket. Keep the old store
available for recovery. Emptying it destroys the original plane's data.

## The same, automated

For repeatable installations, automate the user and folder setup, release
installation, launcher, machine file, kernel settings and systemd unit.
Distribute the same snapshot key securely to each server. Check the release
and host status before adding a server to your front end.

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License,
Version 2.0.
