# Running a plane on your own servers

A plane is the running system: one laptop, or one or more Linux servers. On a
laptop `cernanto dev` is the whole of it. This page is the servers: one machine
first, more as capacity asks, each running the Cernanto host, `cernanto-host`
(the host job `cernanto/host`, which does the plane's work on the machine, run
by the release's `cernanto-agent`), over one store the servers share. The hosts cooperate over the
plane's records in that store: the controller writes what each agent is to run
and places every copy on a host, the host job on each host starts and stops the
copies placed on it, and a dead server's agents come back on another from their
journals and, on Linux, from their snapshots, which the host job on each
server takes and restores. The same software runs on a laptop and on the
servers, under the same license, free for production use at any size on your
own machines; what this page adds is the procedure, which is the operator's own
work and fits an afternoon.

Everything here is cloud-agnostic in what the plane needs from a machine: a
hostname, a store it can reach, and a private address the servers reach one
another at. The store has two implementors today: the files and SQLite of one
machine (a laptop, or a single server with the store on its own disk), and
DynamoDB with S3 on AWS, where the plane's records and journals live in
one table and its packages, payloads and snapshots in one bucket, both across
three zones by the store's own nature; a server reaches them through its
instance role, and no credential of the plane's reaches any process.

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
- **The copies' call servers**: every copy opens an HTTP server on a port of
  the plane's own range, 20000 to 20999, bound to the server's private
  address, which the other servers' copies reach and nobody else does; the
  network admits that range among the plane's servers alone, and the host's
  own firewall table admits it from the private ranges alone.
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
  open to your front alone and never to the world. No agent needs a port of
  its own: an agent that serves an API answers at its address on the plane's
  port. One that opens a port all the same, for something no document
  describes, is reached on the server it runs on, and that port is yours to
  open to whoever must reach it.
- SSH from inside your network alone. The host's own firewall table admits the
  plane's call ports and SSH from the private address ranges and the ports
  that listen on the server, the plane's 7434 among them, from anywhere, and
  drops every other new connection to the server from the moment the host
  first applies it, so 7434 is kept from the world by your network's rule: a bastion inside the network reaches port 22, an address
  outside it does not, and your cloud's session manager (SSM on AWS) needs no
  port at all.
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

It does three things. It pulls the platform's packages: `@cernanto/runtime`
carries the list of them for its version, each named by its digest, and each
package pulled is held to the list. A server pulls the ones that fit it: where
an interface has one implementor per store or per system (the documents, the
objects, the trace reader, the machine), it holds the one of its own store and
its own system and leaves the others out, so the plane binds what is installed
and nothing names an implementor in a setting or a file. It lays the release's own Node: a release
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
install -m 755 /opt/cernanto/releases/$V/runtime/process/bin/cernanto-host /opt/cernanto/bin/
install -m 755 /opt/cernanto/releases/$V/runtime/process/bin/cernanto-release /opt/cernanto/bin/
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

The lease on a copy is thirty seconds, the plane measures each copy's memory and
never limits it (the figure is the copy's own process as it counts itself; what a
copy starts, a coding tool's session during a compile among it, is in no count),
and the snapshots and the host's firewall table follow CRIU's and nftables'
presence; services stay resident until the operator lets them park
(`cernanto config cernanto/controller/reconcile park-services=true`, and the
autoscaler's `cernanto/controller/autoscaler/park-services` with it), and every copy with a
journal (a service, a task's long call, a worker's run) bounds it by snapshots
of its own process where CRIU is (`cernanto/host/snapshots`, on where CRIU is): at
a hundred entries once the copy is at rest, at five hundred whatever it does,
the copy asks the host job for its snapshot and cuts its journal behind it, and
a copy with a snapshot is restored from it wherever its process is found gone.
The host is the release's `cernanto-agent`, the one command that
makes a package ready and runs it, running the host job, `cernanto/host`, the
release's own package of that name, with its privileges kept on every server.
The host job does the plane's work on the machine: it beats the host's heartbeat,
starts every copy the plane places on the server by the same command (the
controller's among them, at a fresh plane) and stops it by a word on its record,
takes a snapshot of a service's process with CRIU, restores one from
its snapshot, each asked by the plane's controller of the copy on that very
server, and keeps the server's firewall table by itself. The host
runs as root, as every program that runs other users' processes does; every
agent process but the host job runs as `cernanto` with no capability, a service
in a pid and mount namespace of its own where CRIU is. The unit's stop says one
word on the plane (`cernanto-host --stop`): the host job stops every copy on the
host in order, the platform's agents last and the packages agent the very last, so
each serves the ones leaving before it; it ends what is still there when the
grace is over, and exits as soon as nothing is left. A host that crashes comes
back by its unit, which the journal records.

## The first start

At a fresh plane the first host's host job writes what is to run and its own records of
the platform's first processes (the packages agent, the configuration, the trace
agent, the controller, the plane's API), and starts them; the controller
places the router; once the plane answers, the release's packages are put onto
the plane, with no compile. A cold start takes a minute or two. The host job sets the decision
default to `cernanto/decision/llm` only if no choice exists. The operator
sets the coding assistant. Each process discovers its release, machine
and store on the host.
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

A server has no machine login, so the plane's engines are bound and keyed by hand,
each engine a setting under the agent that reads it: which implementor serves an
interface is the interface's own setting, `<the interface id>/default`, and a key
is a setting of its engine like any other. The
whole configuration is secret: no trace on the plane carries a setting, and
a write echoes the key alone. The verb takes the agent first, then a name
to read it or `name=value` to write it, and `name=null` removes it.

```sh
cernanto config cernanto/assistant/codex api-key=<api key> mode=api-key   # or claude-code, antigravity, grok-build; plan is a laptop's mode
cernanto config cernanto/assistant default=cernanto/assistant/codex   # the coding assistant: compiles, and every judgment by default
cernanto config cernanto/assistant/codex model=<model>                 # its own coding model and effort, instead of its default

cernanto config cernanto/assistant/opencode model=<provider>/<model> api-key=<api key>   # or a model API, with no tool of its provider
cernanto config cernanto/assistant default=cernanto/assistant/opencode

cernanto config cernanto/decision/model model=typesafe/jev-latest api-key=<api key>      # decisions on a decision model instead, such as Jev
cernanto config cernanto/decision default=cernanto/decision/model

cernanto config cernanto/assistant                                    # an interface's default beside its settings
cernanto config                                                       # every agent's settings on the plane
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
For example, to use a model API for both while keeping the current
assistant for compilation and search, configure it and select it on
those two agents.

```sh
cernanto config cernanto/assistant/opencode model=openai/gpt-6.2-sol api-key="$OPENAI_API_KEY"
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

- **A server dies**: within a lease its heartbeat lapses, the controller's next
  pass places its copies on the other servers, and the agents come back from
  their journals, or from their snapshots where the host job took them,
  with their memory. A plane of one server is down until the server is back or
  replaced; the store, in three zones, loses nothing.
- **An agent's API**: at the agent's own address on the plane's port, on every
  server; the router there passes a request to the agent's copy wherever it
  runs. A port an agent opens by itself is the server's it runs on.
- **A long-lived service**: its journal is cut behind each snapshot, so its replay
  at a restore is bounded. Without CRIU it replays its whole journal, correct and
  slower.
- **The platform's own traces**: the platform's agents, the ones a release
  installs (the plane's API, the controller, the trace agent and the rest), store
  nothing of their calls unless you set them, so the store holds your agents'
  traces and not the platform's. Their call totals in `cernanto ls -n cernanto` count all the same. To
  read what one of them does, turn it on,
  `cernanto traces cernanto/controller on`, and off again after: each change
  starts that agent again as a new version, and what it stores is what it does
  from then on. The compiler and the model agents (`cernanto/compile`,
  `cernanto/llm` and the ones under `cernanto/decision/`) are on from the
  start, since a deploy's progress and a judgment's model and cost are read
  from their records. After an upgrade from a release before this, the
  platform's agents go off as the upgrade rolls them.

## Upgrading

Lay the next release beside the running one on every server (the `npm install`
and the `install-release` of the new version, under its own folders), then
name it to the plane:

```sh
cernanto cluster upgrade <release>
```

Each host, one at a time by a token, drains and ends; its unit starts the
launcher, which runs the highest release installed under the releases folder,
so a word naming a lower release is refused by every host. A version of an agent keeps the
release it was born with, so a service's snapshots restore on the
binaries they were taken under, and a new version takes the new release.
Nothing rolls to the new release while a host still runs the one before, so a
host draining for its turn keeps the room the others need: once every host runs
the new release, the controller lands the release's packages and the platform's
agents roll to it; when the packages bring a new controller, that
controller lands them once more before the release counts as landed, so a
release is always landed by its own rules.
`cernanto cluster drain <host>` drains one host for the others to take its
copies, before you take the machine down; `cernanto cluster hosts` names them.

**After an upgrade, deploy again the agents that reach a secured API or a
remote MCP server.** Such an agent keeps the release its version was born
with, and it gains what the new release changed for it when a version of it
is born under that release: at its next deploy that changes its package, or
when it is deleted and deployed again. An agent taken from the registry at
the new version is a new package, so getting it and deploying it is enough.
A call that reached a secured operation comes back from its journal when its
copy died past that operation. A call an older version took under a release
that recorded a secured operation in another order is ended when the new
version meets it, and says so in its answer: ask it again.

## Installing again over a previous plane

A plane installed again on servers that ran one is wiped as a whole first:
every host stopped, and the store emptied (the table's items, the bucket's
objects) before any host starts again. A fresh plane over a stale store would
read the old records as its own and never serve.

## The same, automated

Nobody installs a plane's servers by hand twice. The steps above are what a configuration
management role or a first-boot script performs per server: the packages, the
launcher with its chooser, the snapshot key, the machine file, the sysctl, the
unit. Our own automation for one cloud is ours and not
published; a reference role is a later deliverable, driven by the operators who
ask for it.

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License,
Version 2.0.
