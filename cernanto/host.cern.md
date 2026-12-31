# cernanto/host

Type: job

Uses: cernanto/controller/reservation, cernanto/documents, cernanto/objects, cernanto/config

Does the plane's work on this host: one copy of this agent runs on every
host as the host's own process, started by the release's `cernanto-agent` (a server's
unit, a laptop's `cernanto dev`), which rings its `serve` with this host
named for as long as the process runs. `serve` does on this machine what
the plane needs done here: it beats the host's heartbeat, starts the
copies the plane placed here by running `cernanto-agent` and stops them by the
words it posts to their call servers, writes the bring-up set's orders
and this host's own records at a fresh plane,
obeys the plane's words to this host (the drain, the upgrade and the
stop), takes a snapshot of a copy and restores a copy from its
snapshot, and keeps this host's firewall table. The controller calls it
for the copies here and for the host's words, a copy running here calls
it for its snapshot, `cernanto-agent` calls it to stop the host, and each act is
answered when the work is done, or at once when the act outlives the
call and says so.

Where `cernanto-agent` runs as root the copy runs as root, and its acts on the
machine are root's. The copy that serves on a host is the release's own
program, moved to another release by the host's upgrade; a deploy of
this agent lands its package for the next release. It reads the records
when something happened, told by a call of one of its functions.

## This copy, its release and its host

THIS AGENT REACHES ITS MACHINE WITH NODE'S OWN CALLS, the same on every
system: a file is read, listed and removed with the file system
module, a fact of the machine is the os module's, a process is asked
after and ended with `process.kill`, a program is started with the
child process module directly, by its file and its list of arguments,
hidden (`windowsHide` true at every start), and every path is composed
with the path module. A SIGNAL is written below the way the `kill`
command names it and is always sent with `process.kill`: `kill -TERM
<pid>`, `kill -KILL <pid>`, `kill -CONT <pid>` and `kill -USR2 <pid>`
are `process.kill` on the pid with `SIGTERM`, `SIGKILL`, `SIGCONT` and
`SIGUSR2`; `kill -0 <pid>` is `process.kill` with the signal 0, which
asks whether the process is there: it is there when the call returns
or throws with the code `EPERM`, and gone on any other error.

WHAT A READ OF THE MACHINE'S PROCESSES TELLS IS CERNANTO-AGENT'S, asked of
`cernanto-agent` as a command, `<node> <cernanto-agent>` with a word (CERNANTO-AGENT and
THE NODE below), which answers one JSON document on its standard
output and exits 0; a command that exits otherwise failed, in the words
of the last line of its standard error, and the failure is taken as
each passage below says. Two words are asked. THE MEASURE, `--measure`,
is handed on its standard input one JSON array of the processes asked
about, each `{pid, started, boot}` as a record's process names them
(`started` and `boot` left out where the record has none), and answers
`{boot, processes}`: `boot` is this boot's identity, and `processes`
holds one entry for each process asked about, in the order asked,
`{pid, answer, started, tree, init}`. `answer`
is one of four words: `same` (a process is at the pid and it is the one
the record names, by its start and its boot), `another` (a process is
at the pid and it is not the record's), `gone` (no process is at the
pid) and `unknown` (a process is at the pid and the read cannot tell
whether it is the record's, or the record names no start or no boot
yet). `started` is the start the read tells of the process at the pid,
absent when it tells none. For an entry that is `same`, `tree` is the
pids of its tree, the process first, and `init` is the pid of the first
process of a pid namespace of its own among them, absent when none is.
THE END, `--end` followed by `--many`, is the last resort for a
process a record names and the cleaning after one that died. It is handed on its
standard input one JSON array of the ends asked, each `{pid, started,
boot, word, how}`: the first three are the record's process's
(`started` and `boot` left out where the record has none), `word` is
the word the copy's launch laid into the environment of every command
it ran, whole (WHAT ITS LAUNCH LEFT below), and `how` is left out for
an end with a term first, `--at-once` for a process killed with no term
first, and `--left-only` for a process left as it is, whatever the read
says of it, with what its launch left ended alone. `cernanto-agent`
checks each process against a read of its own before it signals
anything, ends it while it is still the record's, ends everything its
launch left, and answers on its standard output one JSON array, one
entry for each end in the order asked: `{answer, ended, left}`,
`answer` as the measure's, `ended` the pids it signalled and `left`
the pids that would not go; or `{failed}`, the words of an end that
could not be made. THE ENDS ARE ASKED TOGETHER, ONE COMMAND AT A TIME:
an end this agent needs joins the ends that wait. While no command of
ends runs, one is begun for all that wait, a timer of zero
milliseconds after the first of them was asked, so the ends asked in
one turn of the event loop go together; the ends asked while a
command runs wait for its end and go together as the next command.
Each end takes its own entry of its command's answer, so the ends of
every copy of this host cost a command or two and a handful of reads
of the machine's processes. The command is given thirty seconds; one
that fails, answers no JSON array or answers one of another length is
the failure of every end it carried, in its words. The acts
that are a server's alone (the snapshots, the namespaces, the firewall
table) run the server's own tools as commands, named below, and only a
privileged copy reaches them.

THIS PROCESS's pid is the process's own (`process.pid`). THE RELEASE is
`machine().release.folder` from `./os.js`, and CERNANTO-AGENT is its
program, `<release>/runtime/materialize/dist/agent/bin.js`. A release's
`cernanto-agent` is run with THE NODE of that release: its own `<release>/bin/node`
when that file exists, and otherwise the program `node` in the folder
given by `machine().node`; the
program is named `node` on every system, and a system whose programs
carry an extension finds it by that name. `cernanto-agent`
starts a copy as its own process with `--detach <port> <n>` and lays a
folder out for a restore with `--prepare <port> <n>`, each exiting 0
when done or non-zero with its words on its standard error, the last
line of which is the failure's words here. A successful `--prepare`
prints one JSON line `{attempt}`, the exact reservation it made.
THE RELEASE'S FACTS are what
`<node> <release>/runtime/materialize/dist/layout/release-facts.js`
prints, one JSON document: `{version, releaseAgents, types}`, the
release this copy runs as, the ids of its packages and the type each
package states, by its id; read once at the start of `serve`.

THE HOME is the parent of the parent of this copy's working folder (this
copy runs in `<home>/runs/<this version's name>.<run>`), the working
folder being the current directory as the path module resolves it: where
this agent keeps what is its own (the plane's secrets, the snapshots' and
the restores' folders, the copies' own folders), a folder root's alone
on a server. THE ROOT, where the agents' versions and their data
live, is `machine().root`. A file this agent reads in the root's folders
(a copy's error stream, its ownership file, the pause's words) is read with the file system
module by its own path: opened for reading with the module's
`O_NOFOLLOW` flag where its constants carry one, and where they carry
none opened once the path's own status, read with the link-status
call, is a regular file's;
read when the open file's own status is a regular file's; and read only
so far: the error stream's last 32 KiB, counted from the open file's
size, and a word whole when it holds at most 1 MiB. Anything else at the
path (a link, a pipe, a longer word) reads as an absent file, and the
handle is closed whatever came of the read. Whatever this agent writes lives in its home. THIS HOST AND ITS INSTALLATION come from the synchronous
`machine()` of `./os.js`. Its `host` is the host name, `root` the plane's
root, `release` the current installation `{folder, version}`, `node` the
directory containing Node, `settings` the bootstrap settings and
`everyHost` and `leaseMs` optional test overrides. Read these directly,
including for the first heartbeat. Remove the old machine file reader,
validation and fallbacks for missing fields. THE RELEASES
FOLDER is the parent of this release's folder; THE RELEASES installed
here are the folders of it whose `runtime/materialize/dist/agent/bin.js`
exists, a folder whose name ends in `.part` left out, in the order of
the `packed` moment their `release.json` names, a release without one
before those with one, and among equals by name (runs of digits compared
as numbers and the rest as text, left to right); THE HIGHEST is the last
of them, the one the unit's launcher starts.

THE MACHINE'S FACTS, read in every beat from the os module: `cpus` its
available parallelism, `memoryTotalMi` its total memory in mebibytes
rounded down, `address` the first IPv4 address of a network interface
that is not internal (`127.0.0.1` when none), `hostSystem` `{machineImage:
'unknown', kernel: the os module's release, criu: for a privileged copy
the first line `criu --version` answers with a leading
`Version:` dropped, and 'none' for every other copy and when the
command is absent or fails, arch: the os module's architecture,
release: the release the facts name}`, and `forwards` whether `nft --version`
answers, asked by a privileged copy alone and false for every other. The commands run inside the call
that beats. THE
LEASE is
`machine().leaseMs` when it names one, a positive
number (a proof's word), 30000 otherwise.

THE HOST JOB'S OWN SETTINGS are the operator's switches for this agent, the
keys `cernanto/host/snapshots` and `cernanto/host/call-ports`, which the
operator sets through the configuration agent and which stand in that
agent's records of them, `config/setting/cernanto/host/snapshots` and
`config/setting/cernanto/host/call-ports`, each the value's JSON text.
This agent reads those two records directly through
cernanto/documents at every sweep, never by a call of the configuration
agent, since this agent runs before and beneath every other agent and a
call of one that does not serve yet would hold the sweep; a record that does not stand, or whose string is not JSON, reads as its
setting unset; a setting whose record does not stand is read from
`machine().settings` under its full key (`cernanto/host/call-ports`, a
proof's word) and is unset otherwise. These are the two records of the
configuration agent's this agent reads, and they hold no credential: a
credential is never a setting of this agent. A copy's own folder, this agent's record of a copy it
restored or took a snapshot of, is `<home>/copies/<name>` for the first copy of a
version named `<name>` and `<home>/copies/<name>-c<n>` for the copy
numbered `n` above zero, made with mode 700 when first written.

PRIVILEGED is what this copy is when its process runs with the effective
user id zero, the `uid` of the os module's user info. A copy
that is not (a laptop's plane, a candidate under
verify) answers, after the checks that need no privilege, the restore
and the firewall with the refusal `not privileged on this machine` and
the snapshot with `{unavailable: 'this copy cannot take a snapshot: not privileged'}`. THE
AGENTS' GROUP is the group of the root, read off the folder's own status; what this
agent writes for the agents (the secrets folder and its files) is root's
with that group when this copy is privileged, read by the agents, and
the home stays this copy's user's own.

## The records

Reach the plane's records through cernanto/documents and the copies' snapshot
archives through cernanto/objects, each bound with no name, so the
plane binds its implementor, once at the first call and kept for the
life of the process; a record's key and an object's name are plain
text, this host's name in them exactly as it reads; a documents or
objects call that fails is a retryable failure in its words.

THE RECORDS, by family: `hosts/<host>` holds one heartbeat per host
under the host's name, which says until when it holds (below);
`copies/<port>/<n>` holds one slot record per copy, the copy's own entry
riding on it; `versions/<port>` one order per version under the
port in decimal; `control/<word>` the control words (the host's words,
`control/<host>`, `control/upgrade/<host>` and `control/stop/<host>`,
among them);
`snapshots/<name>` the snapshots' records, the archives themselves
among the objects under `snapshots/<name>`. A LISTING of a family is one
listing of its prefix through cernanto/documents; an absence from a
listing is confirmed by a read of the record itself before anything acts
on it, and a read the documents do not answer leaves things as they are,
one more sweep asked five seconds later (once: a sweep that reads again
cleanly asks no other). A write against a record's revision is a write
resting on the exact string read, and an exclusive create a write
resting on absence.

A SLOT RECORD is `{host, epoch, since, launch, release, draining?,
closed?, idleMs?, stepMs?, lowMark?, memoryMark?, everyHost?,
hostGoneAt?, snapshot?, process?, stop?,
...}`: the host that runs
the copy, the epoch of its tenure, the moment it was given it, the
version's complete launch (`agentId`, `port`, `version`, `type`,
`digest?`, `composition?`, `form?`, `testOf?`, `release`),
the release, whether it drains, THE MARK THAT THE COPY IS CLOSED,
which says why (the controller writes it and takes it off: a closed
copy gets no new call from a caller that looks for one, runs on, and
leaves by itself at the first moment it holds nothing), the idle time
in milliseconds, THE STEP in milliseconds, by which the copy measures
its load (60000 when the record names none), THE LOW MARK and THE
MEMORY MARK in whole thousandths (THE LOAD and THE TROUBLE below),
the mark of a copy of an agent that runs on every
host, the moment
its host was found gone; THE SNAPSHOT, `{snapshot, journals: [{subject,
position}], bytes, at, attempt, epoch, hostSystem}`, written by this
agent at a snapshot's commit (below) and carried through every move of the
record: the archive's name, the position each of the copy's journals
stood at in it, the archive's size, the moment, the life the snapshot holds
(the record's process attempt at the snapshot), the epoch the copy ran under
and the host's system it was taken on; a copy whose record names a snapshot
comes back from it wherever its process is found gone (THE COPIES TO
START below); and the two fields that are this host's: THE PROCESS,
`{attempt, epoch, at, restores?, pid?, started?, boot?}`, written by
`cernanto-agent`'s launcher, the attempt a fresh nonce of one launch written before
the copy is started (`restores` the attempt of the life a snapshot holds,
for a copy prepared for a restore), the pid of the process it started
written the moment it started, and this boot's identity written after
that, with the start identity where the system named one; and THE STOP WORD, `{attempt?, at}`, this agent's
word to the copy (below). The record's `process` is this host's launch
only when the shared reservation check says it is current. Preserve
the launcher's reservation epoch when recording a restored process.
A previous host's reservation can remain after a move. In that case
the copy is started here afresh
when it names no snapshot and restored when it names one. A COPY'S ENTRY is
the record's own fields `agentId`, `version`, `copy`, `attempt?`,
`ready`, `listens`, `address?`, `exitCode?`, `resumedAt?`, `at`, `state`
and `lease`, what the copy's runtime writes of itself onto its record by
compare-and-set, the rest of the record kept: whether it serves, its
listeners (each `{protocol, port, address, family, state, fixed, bound,
since}`), THE ADDRESS of its call server (`{host, port}`,
where this agent posts its words to it), a worker's exit code, when it
last resumed from a pause, and the moment of the entry's last write,
which the runtime makes when anything of the entry changes; the entry is the record's
copy's only when the shared entry check says it is current. A copy that
leaves cleanly writes its entry `state: 'stopped'` with `ready` false;
this agent reads the entry at its next sweep. AN ORDER is `{name, launch,
release, copies, everyHost?, draining?, retiredAt?, ...}`, what the
controller orders a version to run; an order with `retiredAt` is
retired. THE VERSION NAME of an agent id and a port is the plane's one
naming rule, the rule an order's own `name` was made by, so the name
spelled here and the name an order carries are the same text for every
id: the id lowered with every character outside lowercase letters,
digits and dash replaced by a dash, then `-s<port>`; and where that is
longer than 63 characters, the first 24 characters of that slug, a
dash, the first 8 hex characters of the sha256 of the agent id as it
is, and `-s<port>`.

## The heartbeat

THE HEARTBEAT of this host is `{host, address, cpus,
memoryTotalMi, memoryLiveMi, pressure, release, releases, hostSystem,
live, starting, unplaced, failed, draining, at, liveUntil, pid,
words}`, written as the record `hosts/<host>` in one write resting on
what stands (re-read on a lost race) and kept as written: `host`, `address`, `cpus`,
`memoryTotalMi`, `releases` and `hostSystem` as above; `release` THIS
RELEASE, the release the facts name; `live` the copies below;
`memoryLiveMi` the sum of the `memoryMi` of the live copies that carry
one, `pressure` that sum over `memoryTotalMi` (0 when the total is 0),
the machine's measured load and nothing else; `starting` the count of the
copies held that are not ready,
carry no error and are not stopping; `unplaced` an empty list; `failed`
the failed starts below; `draining` whether this host drains; `at` the
moment in milliseconds; `liveUntil` the moment until which this
heartbeat holds, `at` plus THE LEASE, in milliseconds; `pid` the pid of the process whose `serve`
runs, absent when none runs here; `words` the last fifty lines this
agent said, `{at, line}` each, `at` the moment as ISO 8601 text. A LIVE
COPY is `{port, copy, name, agentId, version, type, epoch, pid?, ready,
starts, since, memoryMi?, cpuMillicores?, restMs?, low?, high?, calls?,
memory?, trouble?, listens, form?, error?,
exitCode?, lastWords?, release?, digest?, stopping?, journalEntries?,
journalBytes?}`, one per slot record naming this host that this agent
holds: a copy's `pid` the record's process's pid when that process is alive
(below), `ready`, `listens` and `exitCode` the copy's entry's when the
entry is the record's copy's, `ready` false and `listens` empty
otherwise; `epoch` and `since` the record's; `starts` the launches this
agent made for the copy, counting one for a copy found running when this
agent began; `memoryMi`, `cpuMillicores`, `journalEntries` and
`journalBytes` THE COPY'S OWN COUNTS, which the copy keeps of its own
process. Read them from THE PROCESS REPORT below. `memoryMi` its `rssMi`, the
memory of the copy's own process in mebibytes, and `cpuMillicores` its
`cpuMillicores`, the processor time that process used of late in
thousandths of one processor, both given for a copy whose process is
alive (below); `journalEntries` and `journalBytes` its `journalSince`
and `journalBytesSince`, the records and the bytes the copy's journal
holds since its last snapshot; each absent without a current reading; `restMs` FOR HOW
LONG THE COPY HAS HELD NOTHING: the process report says
`holdsNothing`, whether nobody waits for anything it has, and `rests`,
the how-manieth time that is; this agent keeps, in its own memory, what
THE TIME THIS AGENT RAN (below) read at the sweep that first read
`holdsNothing` true under that number of `rests`, and `restMs` is how
far that time has gone on since; a report that says the copy holds something, another number
of `rests`, a missed report, and a copy this
agent started again, each start the count anew or end it; `low`,
`high`, `memory` and `calls` THE COPY'S OWN LOAD, read off the same
report for a copy that is ready and whose process is alive: `low` its
`load.low` and `high` its `load.high`, the lowest share of one processor
used per step over the time to add and the highest over the time
to close, and `memory` its `load.memory`, the share of its memory it
used after its last whole collection, each a number from zero to one in the report and carried in whole
thousandths, a thousand times it rounded; `calls` its `calls`, how
many calls the copy holds; each of the four absent when the report
carries no such number; `trouble` why the copy is in trouble
(`memory`, `silent` or `dying`), while it is (THE TROUBLE below);
`error` the last
failed start's words while the copy is not
running; `lastWords` the last five lines of the copy's error stream,
`<root>/versions/<name>/control/stderr` for the first copy and
`control/stderr-c<n>` for the copy numbered `n`, the lines beginning
`AGENT <digits>: ` left out; `release` and `digest` the launch's;
`stopping` while a stop of the copy runs (a copy stays listed until its
stop answered). A copy launched into pid namespaces of its own (a copy
with a journal, a service, a task or a worker, on a machine with CRIU
under a privileged copy of this agent) is listed with the pid
of the init of that namespace, the measure's `init` for the record's
process.

THE PROCESS REPORT. In the heartbeat, poll local living copies in
parallel with one another and with the error reads. Use only a current
entry (currentEntry from the reservation module) of the held attempt on
this host at this epoch. Use its current address. POST `{}` to
`/workload` as for a gate word, including the record key and epoch
headers, with one additional header `x-cernanto-report` set to the
full attempt of the held process. Use brackets for IPv6. Do not follow
redirects. One 500 ms AbortSignal covers both fetch and reading JSON.
A successful reply is a flat report with nonnegative numeric
`rssMi`, `cpuMillicores`, `journalSince`, `journalBytesSince`, `inFlight`,
`calls`, `rests`, boolean `holdsNothing` and object `load` with optional
numeric `low`, `high`, `memory` and `collections`. Discard invalid
responses and results for an attempt that changed during the poll.
A missing address, refusal, timeout or bad reply is an unknown
observation, never zero CPU or evidence of rest. Leave the measurements
out of that heartbeat and reset the continuous rest. Keep observations
in this host job's memory alone. A new attempt starts new measurements.
No copy report is read from disk. Silence and failures inform health
only. Nothing here adds a scaling signal.

THE MEASURE is asked of `cernanto-agent` once in every sweep, for the
processes the records of this host name, each handed as the record's
`process` names it (its `pid`, with its `started` and its `boot` where
the record has them); the ask is given thirty seconds. A PID IS GIVEN
AGAIN: the system hands the pid of a process that ended to a later
process, so two records of this host can name one pid, each with a
start of its own, the record of a copy that runs and the record of a
copy that ended. Every process asked about is an entry of its own in
the ask, one for each pid, start and boot that differ, and a record or
a copy held is told by the answer to its own process, found by those
three together and never by the pid alone. THIS BOOT'S
IDENTITY is the measure's `boot`.

A PROCESS IS ALIVE, first, when the record's own entry carries the
record's process's attempt with an `at` within two leases and a state
that is not `stopped`, and the process is there (`kill -0 <pid>`),
whatever its start; otherwise by the measure's word for the record's
process: `same` is alive; `unknown` leaves the process alive by its pid
that sweep; `another` is a death, and so is `gone`. The process
this agent runs in is alive. A sweep whose measure `cernanto-agent` could not
answer tells no copy's life: it leaves every copy as it is, starts and
stops nothing and says so once, and the next sweep asks again. A slot whose
copy this agent started within the last lease keeps that launch while its
process's pid is there.

THE BEAT. The heartbeat is written by this agent at the end of every
sweep, when a sweep changed anything of it (a copy appearing, ready,
gone, failed or stopping, its listeners, its own counts, its load,
its trouble, the host
draining, its release, its words), when a word of THE REST, THE LOAD
or THE TROUBLE is due (below), or the word of a copy found gone, and by the sweep a third of a lease
after its last write, its `at` the moment and its `liveUntil` a lease
after it, so it holds while this agent serves, and the heartbeat of a
host whose host job stopped holds no more a lease after its last beat. A
HEARTBEAT STANDS while its `liveUntil` is ahead of the reader's own
clock; one whose `liveUntil` has passed, or that names none, is no
heartbeat to whoever reads it, this agent among them. THE BEAT'S
MOMENT, a third of a lease after the
heartbeat's last write, is one moment: each write of the heartbeat
moves it, and no earlier one stands beside it, so a host at rest sweeps
and writes its heartbeat once a beat and no more. The heartbeat is
written as well by this process at
its load, once, before it serves, from `machine()` and the working folder
alone, every failure of it said once: THE FIRST HEARTBEAT, `{host: this
host, address: '', cpus: 0, memoryTotalMi: 0,
memoryLiveMi: 0, pressure: 0, release:
'unknown', releases: [], hostSystem: {machineImage: 'unknown', kernel:
'unknown', criu: 'none', arch: 'unknown', release: 'unknown'}, live:
[one entry for this copy: port the number after the last `-s` of the
version name, copy 0, name the version name (the working folder's
basename without its final dot and run id), agentId
'cernanto/host', version 1, type 'job', epoch 0, ready true, starts 1, since
the moment, listens []], starting: 0, unplaced: [], failed: [],
draining: false, at: the moment, liveUntil: the moment plus THE LEASE,
words: []}`, written when no heartbeat
record of this host stands written within the last third of a lease by
another process. A heartbeat that could not be written is said once; the
launches wait while the last beat failed, and the next sweep writes it
again. THE BEAT TELLS THE CONTROLLER WHAT IT CARRIES ANEW: once a
heartbeat landed, for each copy it lists ready (`ready` true, its
listeners with it) that no beat of this agent listed ready under the same
launch of the copy before, and for this agent's own copy once the first
beat over the first heartbeat landed (the first that carries the
machine's facts), this agent tells the controller the copy is ready, a
call of `cernanto/controller` by its id on its `copyReady` with the
copy's agent by its two values, its id as its namespace writes it and
that namespace, read off the whole id its record holds (an id that
begins `cernanto/` is the platform's, in `cernanto`, as it is; any
other is its namespace, a slash and its id; a text that is neither
names no agent, and no word is said of it), its port, its number and
this host, not awaited by the sweep, a failure said once. THE WORDS OF
THE REST, THE LOAD AND THE TROUBLE (below) ARE SAID THE SAME WAY,
AFTER THE HEARTBEAT THAT CARRIES WHAT THEY TELL: the controller reads
the heartbeats when it hears a word, and a word said before its
heartbeat landed is heard over the figures of before, by a controller
that then does nothing and is told no second time. A word is DUE from
the sweep whose rule says to tell it. It is said once a heartbeat
written by that sweep or a later one has landed, the copy's rest, its
figure or its trouble in it, and a word whose heartbeat could not be
written stays due, and is said after the next heartbeat that lands.

## The defaults and the operator token, at the start of `serve`

At the start of `serve`, before its first sweep, read the release's
facts. This agent seeds just one setting. Write the JSON string
`cernanto/decision/llm` at `config/setting/cernanto/decision/default`
through cernanto/documents by an exclusive create so the operator's
choice survives a restart. The coding assistant's default,
`config/setting/cernanto/assistant/default`, is never written here, a laptop's
`cernanto dev` writing it after its login discovery and a server's
operator by hand. THE OPERATOR
TOKEN: take the control word `control/operator-token` by an exclusive
create with the trimmed contents of the file
`<home>/secrets/operator-token` (under the home: on a server this agent's
own folder, which `cernanto-agent` links into the router's) when that file
exists and is not empty and sixty-four random hex digits otherwise, then
read the word that stands and write it into that file: when privileged
the folder with mode 750 and the file with mode 640, both root's with
the agents' group (the file system module's change of owner, to the
user 0 and that group), and otherwise the folder
with mode 700 and the file with mode 600; the router's copies read the
plane's one token there through the folder `cernanto-agent` links into theirs.

## The host job: `serve`

`serve` takes nothing and runs for the life of the host; the `cernanto-agent` that
runs this copy rings it at its start, with this host named, and again
five seconds after it ends, for as long as the process runs. It answers
`{ended}` with the reason when it ends: `not privileged on this machine`
at once when the file `/etc/cernanto/machine.json` or the folder
`/etc/cernanto` exists and this copy is not privileged; `serving
already` at once when one runs in this process; `stopped` when THIS
COPY'S OWN RECORD (the slot record naming this host whose launch's agent
id is `cernanto/host` and whose port is this version's) says `stop`
or is gone under a standing order (this agent saying `the record of <key>
says stop: this host job ends` or `the record of <key> is gone under a
standing order: this host job ends`), or when the host's stop word below has
been obeyed; and `upgraded` when this host ends for its upgrade below.
At its start this agent says `serving`. A
SWEEP is one reading of this host's records and the acts they ask for,
and THE HOST JOB SWEEPS WHEN SOMETHING HAPPENED: once at the start of
`serve`; at every call of `start`, `stop`, `gate`, `drain`, `drainHost`,
`upgrade` and `stopAll` below; when a launch or a stop this agent made
ends; when a moment this agent set itself comes (THE BEAT'S MOMENT
above, a launch's patience, a stop's grace and its last resort, a
backoff's end, the drain's ten minutes, the five seconds after a read
the documents did not answer); and after every heartbeat that landed
again after failing; a sweep asked while one runs is one more sweep
after it. When `serve` ends for a stop
or an upgrade, the heartbeat is written once more without `pid`. In
every sweep the records, the orders, the copies' entries and the control words are
listed once, and `cernanto-agent` is asked once for the measure of the processes
the records name, which tells their identities.

A RECORD OF THIS HOST THAT SAYS ITS HOST WAS FOUND GONE IS CLEARED
HERE. `hostGoneAt` is the controller's word, written on a slot record
when a pass found this host's heartbeat lapsed, and every caller passes
over a copy whose record carries it. In every sweep, each slot record
naming this host that carries `hostGoneAt` is written again without it,
against the record's revision (a record that moved is left for the next
sweep), WHILE THIS AGENT'S OWN HEARTBEAT IS THE LATER WORD AND STANDS:
the heartbeat this agent last wrote landed, its `at` is later than the
record's `hostGoneAt`, and its `liveUntil` is still ahead of the moment.
Then this host is here, whatever a pass saw while this agent was away,
and its copies are reached again without waiting for a pass that may
itself be waiting on one of them. A heartbeat that did not land, one
older than the mark, and one whose time has passed clear nothing: the
mark is then the truer word, and the record waits for the sweep after
the next heartbeat that lands.

THE FUNCTIONS the plane calls this agent with, each answered at once with
`{asked: true}` (`{asked: false}` when no `serve` runs in this process,
the candidate under verify), the act itself the sweep's that follows:
`start {port, copy}` says the controller placed a copy here (the sweep
starts it as THE COPIES TO START below say); `stop {port, copy, why?}`
says the copy is to leave, and the sweep stops it with THE STOP
below, `why` its words, A STOP THAT WAS ASKED BEING OF ONE PROCESS
ATTEMPT AND STANDING UNTIL NO COPY OF THAT ATTEMPT IS HELD. A COPY IS
ONE LAUNCH'S OR ONE RESTORE'S PROCESS, KNOWN BY ITS ATTEMPT, the one
its record's `process` names, which a launch says in its line and a
restore reserves on the record. A COPY IS HELD ONCE: whoever comes to
hold it, a sweep that finds its process on the record or the end of
the launch or the restore that brought it, holds that one copy, and
what is known of it (a stop under way, what was said of it) stays with
it across both, completed by what the launch said and never begun
anew. WHICH ATTEMPT THE WORDS ARE OF IS SETTLED AS THE CALL ARRIVES,
BEFORE ANYTHING IS READ OR AWAITED: the attempt of the copy this agent
holds at that moment; or, when it holds none while a launch or a
restore of the slot is under way at that moment, the attempt that one
brings where it brings a copy at the epoch it was asked for, which the
words wait for until it has ended, and they are let go where it
brought none, or one at another epoch (the slot given to this host
anew meanwhile); and when neither, the words stop nothing. Every sweep
that finds a copy of that attempt held with no stop of it under way
stops it by the words, so a stop that failed where it began (its stop
word could not be written) is begun again as one that ended with the
process still there is, its order and its record standing or not. THE
WORDS GO WITH THEIR ATTEMPT: they are let go once no copy of it is
held any more, and a copy of another attempt, the same slot started
again or given to this host anew, is never stopped by them, whatever a
read made after the call arrived shows of the slot; `drain {port, copy}` says
the controller wrote that word on the copy's record, and the sweep posts
it to the copy; `gate {port, copy}` says the controller wrote the
copy's closed mark or took it off, and the sweep tells the copy its
gate (THE GATE below); `drainHost {}` and `upgrade {release}` say the
controller wrote the host's word (THE HOST'S WORDS below), which the
sweep reads; `stopAll {grace?}` is THE HOST'S STOP below. A function
named for a copy no record of which names this host answers `{asked:
false}` with `why` saying so.

## An operator's crash

`crash {agentId, port, copy, epoch, attempt}` is the controller's alone.
It ends the one live process of the named attempt without warning, even
in the middle of a call. Refuse any other caller, a platform agent and
a copy this host is not serving. The agent's whole id, port, copy,
epoch and process attempt must still agree on the copy held here and
its fresh slot record. The host must be running normally, the copy
ready under that attempt, with no stop, drain or snapshot under
way. A request that arrived late can never reach another attempt.

Use THE END with the `how` `--at-once`, the process identity held here
and the attempt's word. Answer `{crashed: true}` only when THE END confirms
`same`, includes that process among `ended` and leaves nothing.
Otherwise report the failure. Ask a sweep as soon as the end finishes.
Leave the copy held for that sweep to find gone, with no stop word,
no change to the record and no mark of an intentional stop. The usual
recovery of a copy found gone follows.

A WORD TO A COPY (`stop`, `draining`) is posted to the copy's
call server at the address its entry names: an HTTP POST with the fetch
the language offers to the route of the word, `http://<host>:<port>/stop`
for `stop` and `/drain` for `draining` (an IPv6 host in brackets), the headers `content-type:
application/json`, `x-cernanto-key` holding the record's key
(`copies/<port>/<n>`) and `x-cernanto-epoch` THE EPOCH THE COPY RUNS
UNDER, the epoch of the tenure this agent holds it at (the record's epoch
while the record names this host at it; once the record names another
host or another epoch, still the copy's own, never the record's new
one, which a copy of the old tenure refuses), and the body `{why}`, this
agent's words; a 2xx answer is the copy's taking, and
the copy leaves on the word as it would on its own drain. A word is
taken once per word and tenure of a copy: a copy that answered, whatever
the status, has had it; a POST THAT REACHES NO COPY (no address named
yet, the connection refused, or five seconds without an answer) is
posted again two seconds later, a moment this agent sets, its address read
afresh from the copy's entry, while the copy is held and the word stands
for it, THE STOP's word below through its grace. `stop` is this agent's
stop word below, posted as well, with the words `fenced: ...`, to a copy
whose record names another host, or this host at another epoch;
`draining` is the controller's word on the record.

THE GATE. A copy's entry says the gate the copy knows, `gate`: `open`,
or why it is closed, as the record's `closed` said it when the copy
was told, an entry that says none reading as `open`. At every sweep,
for every held copy whose record still names this host at the epoch
it runs under: when the record carries `closed` and the entry's gate
is not that same word, a copy that is closed already and was closed
anew for another reason among them, or the record carries none and
the entry's gate is not `open`, this agent TELLS THE COPY ITS GATE, a POST to
`http://<host>:<port>/gate` with the headers of a word and the body
`{closed: true, why: the record's `closed`, attempt: the copy's
process attempt}` or `{closed: false, attempt}`. The copy says the
gate it took in its entry, so the telling is made again at each sweep
until the entry agrees, and a sweep is asked two seconds after a
telling that reached no copy. NOTHING ELSE IS ASKED OF A CLOSED COPY:
it leaves by its own acts, at a moment of its own, and writes on its
record that it has left; no grace runs for it and no last resort ends
it. A copy that only its record's closing would stop is never stopped
by this agent.

THE BRING-UP: at the first sweep of this process the orders, and at
every sweep this host's records. For each agent of THE BRING-UP SET,
`cernanto/packages` at the port 19990, `cernanto/config` at 19991,
`cernanto/trace` at 19992, `cernanto/controller` at 19993,
`cernanto/api` at 19994, `cernanto/host` at 19995 and
`cernanto/router` at 19996, whose agent id
no standing order names, write the order (at the first sweep alone) as
the record `versions/<port>` by an exclusive create, `{name: the
version name, launch: {agentId, port, version: 1, type, life, release:
the release the facts name}, release: the release the facts name, list:
[], next: 0, everyHost: true, createdAt: the moment}` (the list of
an order's copies is the controller's, and an order marked
`everyHost` keeps it empty, its copies being its hosts' own), the `life` being the life
the agent's name stands under, asked of this host's own runtime (the
runtime's function `#life` of `cernanto/host`, called at run time with
this host named, `{agentId}` answered `{life}`); the `type` being the one the
release's facts name for that id, in their `types`; an agent whose type
the facts leave unnamed is left out of the bring-up and said once; and
the router's order
without `everyHost` when
`machine().everyHost` stands false;
then for each agent of the set but `cernanto/router` (which the
controller places): under the newest standing order of the agent (the
latest `createdAt` among the orders of that agent id neither retired nor
draining), when no slot record of that order's port names this host,
write this host's record at the lowest copy number no record of the port
holds, `{host: this host, epoch: 1, since: the moment, launch: the
order's launch, release: the order's release, everyHost: true}` (the
mark by which a caller takes the copy on its own host first), by an exclusive create,
trying the next number when another host took it meanwhile. A bring-up write that fails is made again at the next sweep. This agent's own order
stands for the life of the plane and its record is the host's own,
written at the lowest free copy number of this agent's port by `cernanto-agent`
at the copy's start or by this bring-up when none names this host.

THE HOST JOB'S OWN MEMORY is kept in this process for its life and in no
record: the moments it set, the launches and stops under way, the
snapshots and restores under way, the words it
posted per copy and tenure, the failed starts with their backoffs, and
what it said once; a host job that starts again holds none of it and
reads the records. A function of this agent called in the serving process
asks that process's sweep directly. Nothing of this agent runs before
`serve` is called: the facts are read, the first heartbeat written and
the sweep run inside that call, never at the module's load (a command
outside a call is refused by the runtime).

THE HELD COPIES are the slot records naming this host whose process is
this host's launch and alive, or whose launch this agent asked and not
yet saw a pid for; a copy this agent launched is remembered with the
moment of the launch. A sweep judges a held copy by the record as that
sweep read it, so a copy whose launch ended after the sweep read the
records is judged by the next sweep, which reads the record that launch
wrote: the record the earlier sweep holds still names the process before
the launch. WHAT A LAUNCH STARTED IS KNOWN FROM THE LAUNCH, NEVER FROM
THE RECORD ALONE: the process a launch said is the held copy's process
from that moment on, and it stays so until a sweep reads a record of
the copy's own tenure that names a process, which then stands for it.
A record that is gone by then, or that names another host or epoch,
takes nothing from what is known of the process: a copy whose record
was removed in the moment of its launch (its version retired, its
agent deleted) is stopped like any other, its process judged alive and
ended at the last resort by what its launch said, never judged gone
for a record that names none. For each held copy, in every sweep: when its
version's order is gone or retired, stop it with the stop word,
saying `the order of <name> is gone; the copy <n> retires`; when its
record is gone under a standing order (its slot scaled away), stop it as
THE STOP below does, the word `stop` posted to the address this agent
holds for it (no record stands to carry the stop word), saying `the
record of <port>/<n> is gone; the copy <n> leaves`; when its record
names another host, or this host at another epoch, the copy is FENCED
and is stopped as THE STOP below does, the word `stop` posted to the
address this agent holds for it with the words `fenced: the record names
<host> at epoch <epoch>`, and no stop word written on the record, which
is another tenure's now and is left as it stands; so a fenced copy that
does not leave by itself is ended at the grace's end, as any copy whose
calls have no future in it, and it is held no more once its process is
gone;
when its record says `draining`, this agent posts it that word
and the copy leaves on it, and when it is still running five minutes
after the word appeared (a moment this agent sets, which asks a sweep) and
holds no call (below), the last resort ends it, this agent saying the copy
stops; one that still holds a call is looked at again a minute later. A
copy HOLDS A CALL when a fresh process report of that attempt says
`inFlight` above zero. For the stop and drain grace checks poll the
held attempt itself at its held address even if no longer ready. One
miss cannot establish that the copy has no call. Give an unresponsive
process another minute, then allow the existing last resort if still
unreachable. A successful poll clears this wait. Preserve the immediate
stop rules for shutdown, fencing and calls that have no future. A copy stopped is `stopping` until its
process is gone; then it is held no more. A STOP THAT ENDED WITH THE
PROCESS STILL THERE IS BEGUN AGAIN: no second stop of a copy is begun
while one is under way, and once a stop has ended and the process is
still alive (the last resort could not end it, or `cernanto-agent`
could not tell whether it is the record's), the next sweep judges the
copy as a held copy that no stop is under way for and stops it again,
and the host's own stop does the same; what this agent says of the
copy at such a stop it said already, and says no second time. A HELD
COPY FOUND GONE that this agent never stopped (a crash, a kill from
outside) is held no
more, and this agent tells the controller, a call of
`cernanto/controller` by its id on its `copyExited` with the copy's
agent by its two values, as `copyReady` names it, its port, its number,
this host and `why` `the process of the copy is gone`, not awaited by the sweep, a failure said (`the controller
could not be told that <key> is gone: <why>`). THIS WORD TOO IS SAID
AFTER THE HEARTBEAT THAT CARRIES WHAT IT TELLS (THE BEAT above): it is
due from the sweep that found the copy gone, and is said once a
heartbeat that lists the copy no more has landed, since the
controller takes a copy that left off its list only when its host's
heartbeat lists it no more, and a word said first would be heard over
a heartbeat that still lists it, by a controller that then leaves the
copy on its list and is told no second time. A word whose heartbeat
could not be written stays due. THE WORKING FOLDER belongs to one process. A launch's `attempt`
is an opaque string for every comparison. Only for locating the working
folder its first component, up to the first dot, is the run id, exactly
32 lowercase hex digits. The folder is `<root>/runs/<name>.<run>`.
A restored process has another attempt with the same first component
so its absolute paths can be recreated on any host. Never take a path
or version name from an agent for this removal. Use the version name
derived from the held agent id and port. When this host has confirmed
that a held process is gone (also a process killed by a signal), remove
that process's working folder recursively with force. Do this before a
replacement starts. Ignore absence, report other failures and keep
serving. A late attempt must not remove a successor's folder. Read
`.owner` in the run folder using the same safe read as other
words and require the whole plain text to equal the full attempt of
the gone process. Do not follow links when removing it. The process
also removes its own folder at normal exit. The version's control
files and the host's own files are outside the run folder.

THE CONTROL FOLDERS LEAVE WITH
THE VERSION, AFTER EVERYTHING OF IT HERE: when a version's order is
retired, no record of it names this host with a live process, this
agent holds no copy of it, and no launch and no restore of a copy of
it is under way, whoever asked for the restore (a launch or a restore can still create control files), its folder
under `<root>/versions` and its copies' own folders under
`<home>/copies` are removed (the file system module's removal,
recursive and forced, which removes a link itself and leaves its
target), once per version; a removal that fails is said once and tried
again at the next sweep.

A worker whose current process reported an exit code has finished.
In the sweep, just before launching an ordinary worker, leave it to
the controller to retire when the entry names the attempt of the
slot's own process and carries an exit code, including zero. The code
can arrive before the state changes to stopped. A report of an older
attempt does not count.

The sweep lists the slots before measuring the processes. A worker
can finish between the two. Before relaunching a worker whose own
process was there, read that slot once more. If it is gone or its
revision differs from the listing, ask for a fresh sweep and skip
this launch. If the read fails, skip just this launch and schedule
the usual delayed retry in five seconds. A read failure must never
request an immediate sweep. A worker lost without an exit report can still restart.
Keep snapshot restoration, first launches and other agent types
under the usual rules.

THE COPIES TO START: every other slot record naming this host that this agent
does not hold, unless this host drains or stops, the last heartbeat
failed or is stale, the record's entry says its copy LEFT FOR GOOD or
IS ASLEEP (below), the record says `draining`
and names no snapshot, or the copy backs off from its failed starts. A
stop word on a record is the word of the launch it names, and a record
whose process is gone is a copy to start whatever stop word it
carries, the new launch's attempt superseding it; this agent's own
record alone ends `serve` by its stop word (THE HOST JOB: SERVE above). A COPY
WITH A SNAPSHOT, a record naming a snapshot (THE SNAPSHOT above) whose process
is not alive, comes back from its snapshot alone: its folder is prepared
and it is restored (THE RESTORE below, this agent's own act), after a
crash, a move and a wake alike, with its memory and the records since
the snapshot; a restored tree that dies quickly is a failed start as a
started copy's is, counted and backed off the same (THE FAILED STARTS
below). Two such records are left as they stand: one whose copy is
asleep while its record is closed (below), and one that says `draining` whose
copy left on that word (its entry's `state` is `stopped` under the
attempt the record's process names: a drained copy leaves for good); a
draining copy whose process died or was ended before it left is restored
to finish what it holds and leave on its word. A record whose process is
gone while a pid stands on it has the tools that copy left
ended before its copy is started again or let go, WHAT ITS LAUNCH LEFT:
the runtime hands every command a copy runs its attempt as
`CERNANTO_PROCESS_GROUP_NONCE=<attempt>` in the command's environment,
and `cernanto-agent` is asked THE END (above) with the `how` `--left-only`,
the pid, the start and the boot the record's process names and that
word whole. THIS IS A CLEANING AND NEVER AN END OF THE PROCESS: with
`--left-only` `cernanto-agent` leaves the process the record names as it is,
whoever holds it (a record that moved here may name a process another
host started, which may still run), and ends what its launch left
alone, which is no failure when nothing is left. The launches and the
stops of one sweep run at the same time,
each awaited on its own, and a copy keeps the one launch or stop under
way until it ends. THE STARTS OF A HOST GO A FEW AT A TIME. THE COPIES
STARTING here are the launches and the restores under way and the
copies held that are not ready, carry no error and are not stopping.
A sweep begins a launch or a restore of its own only while fewer
copies are starting than the machine has processors (`cpus`, read as
one at least), each one it begins counted from that moment; a copy to
start that finds no room counts as no failed start and is left for a
later sweep. THE ORDER in
which a sweep takes the copies to start is the bring-up set's in the
set's order, then every other record by its port and then its copy
number. A record's copy is started by `cernanto-agent`, `<node>
<release>/runtime/materialize/dist/agent/bin.js --detach <port> <n>`, with
`<release>` the releases folder's `<the record's release>` when the
record's release is another release among the releases installed here
and this release otherwise; the command is given three minutes, and
exits 0 once the copy's process
is started and its pid written on the record, AND SAYS WHAT IT STARTED:
the last line of its standard output is one JSON object, `{attempt,
pid, started?, boot?, epoch}`, the process as the record's `process`
names it, and the `epoch` of the tenure it was started under, the
record's own when the launcher reserved its attempt on it. The copy is
held from then on WITH THAT PROCESS, AT THAT EPOCH, this agent saying
`holds <agentId> <port>/<n> at epoch <epoch>` with it. THE TENURE IS
THE LAUNCH'S TO SAY: the launcher reads the record when it runs, later
than the sweep that asked for the launch, so a slot given to this host
anew meanwhile is started under its new tenure and is held under that
one, never under the epoch the sweep read, which the next sweep would
take for a fence and stop the valid copy by. A launch whose output
ends in no such object (the `cernanto-agent` of an earlier release)
reads the slot again before the launch ends. Keep the process and
its address when the slot still belongs to this host at this epoch
and names the attempt that started. A stale address must never
follow another attempt. A late completion must never displace or
stop a newer copy held in the same slot.
When a newer copy is held, end only the superseded process a late
launch actually reported by its own identity and attempt. Never end a
process found only in a reread as if the old launch had reported it.
Bind a stop that waited for this launch to the attempt of the known
process, including an attempt recovered from the slot. Never let it
follow a mutable held copy to a later attempt in the same epoch.

For both a late launch and a completed restore that find a replacement
already held, keep the displaced process in the operation that brought
it until its end is confirmed. On a failed end, reuse the host's
existing process liveness check (`procAliveRaw`) on the saved identity.
While it can still be alive, wait two seconds and retry the end by that
same identity and attempt. A confirmed exit or reused pid ends the
wait. Keep the replacement untouched. Use this one rule
for both handoffs, so shutdown waits for them as it already does.
A launch that fails is a failed start with the command's words,
`cernanto-agent failed to start the copy` when it said none. THE LAUNCH'S
PATIENCE: a record whose `process` names an attempt this host's launch
wrote without a pid ten seconds after its `at` is launched again; a copy
whose process is alive but whose entry has not appeared five minutes
after the launch is a failed start, stopped by the stop word and
launched again. Preparing a new private folder, including installing
dependencies, can take minutes under load.

THE STOP of a copy is THE STOP WORD on its record, `stop: {attempt: the
stopped copy's attempt, at: the moment}`, THE ATTEMPT BEING THE ONE THIS
AGENT HOLDS THE COPY BY, AT EVERY TRY OF THE WRITE AND NEVER ONE READ
OFF THE RECORD: the word is written against the record's revision, and
a record that moved is read again and written only where its `process`
still names that attempt at this host and epoch; where it names another
attempt (the slot started again meanwhile), another host or another
epoch, or is gone, no word is written on it, since it is that copy's
record no more and a word on it would be read by another copy as its
own, and the stop goes on by the posted word and the grace. The word is
then posted to the copy as the word `stop`; its runtime leaves on it, marking its entry
stopped; this agent waits THE GRACE, 40000 milliseconds (0 for a copy
stopped under a stale heartbeat), for the process to be gone, a moment
this agent sets; a copy that still holds a call at the grace's end (above)
is looked at again a minute later (`the copy <n> of
<version> still holds a call; looked at again in a minute`, naming
the copy as the other stops do), the stop staying under way, UNLESS ITS
CALLS HAVE NO FUTURE IN IT, when it is ended there. That is JUDGED AT
THE GRACE'S END AND AGAIN AT EVERY LOOK AFTER IT, WHATEVER BEGAN THE
STOP, never once at the stop's beginning, since what makes it so may
come while the copy is already being stopped; a stale heartbeat makes
the grace nothing and ends no copy by itself, the copy being judged
then as any other. Three things make it so. THE HOST'S STOP is under way. The
copy is FENCED: its record, as the latest sweep read it, names another
host or another epoch than the copy was launched under, where its calls
are held now (a record that is gone names neither and is no fence). Or
its AGENT IS DELETED, which the controller's own word tells and nothing
else does: the agents record, the document `controller/agents`, read at
that moment, carries in its `ending` list an entry `{agentId, life}` of
the copy's agent id and of the life the copy was launched with, which a
delete writes there and which stands until the life's last version has
left. The orders tell nothing of a delete: a service's or a worker's
replacement is ordered only once the older version is gone, so a
version being replaced has no standing order of its agent for as long
as its copy finishes its calls. A document that is absent, that could
not be read or that carries no such entry tells of no delete, and the
copy waits. A copy whose agent is deleted is ended at that moment, and
its callers are told the call is over. EVERY OTHER COPY WAITS FOR THE CALLS
IT HOLDS, its record gone or standing, its order retired or standing: a
version being replaced finishes its calls, however long they take,
before the version that replaces it is started, and a copy whose record
is gone under an order that stands waits the same; each is looked at
again a minute later as above;
and then THE LAST RESORT: `cernanto-agent` is asked THE END (above) for the
process the record names, alive as above, with the stopped attempt's
word. `cernanto-agent` sends the process a term (for a copy in pid namespaces
of its own, the init of that namespace first, the holder following
it), a kill when it is still there five seconds later, and ends the
tools it left after it, what its launch left as above; a process the
answer's `left` names would not go, and is said; an answer `unknown`
ended nothing, and is said. A stop word stands
on the record until the next launch's attempt supersedes it.

A STOP ASKS NO MEASURE OF ITS OWN. Whether the process of a copy being
stopped is still there, through its grace, at every look after it and
in the look that follows the stop's end, is the system's own word for
its pid, `kill -0 <pid>`, asked once a second while the stop waits:
the stops of every copy of a host wait at the same moment, and none of
them runs a command for it. Whether a process at that pid is still
the record's is the next sweep's measure to say, and THE END's own
read before it signals anything.

THE FAILED STARTS: a copy this agent launched whose process is gone
before its entry was ever ready or within sixty seconds of becoming
ready died quickly, A LAUNCH THAT DIED BEFORE ANY SWEEP LISTED IT ALIVE
AMONG THEM (its record names the process `cernanto-agent` started, by its pid
and identity, read dead by this agent's own reading of them at that
moment, and such a death is read like any other, from its error
stream; a launch whose record names no process ten seconds after the
launch is let go and started again); the first quick death is forgiven,
and the second quick death following it, with no sixty seconds of
readiness between them, is a failed start, counted from then on. A
PROCESS THAT IS ALIVE IS A RUNNING COPY, whatever its record says or
fails to say: a copy whose entry has not appeared while its process
lives is left alone. A copy that left on the plane's word (the last
lines of its error stream say `fenced` or begin with `draining: the
heartbeat of`, `stop:`, `left:`, `parked:` or `draining:`, or its
record is gone or says `draining`, or its entry says `left` or
`parked`) left as it should, and counts as no failure.
A failure's words are `the process ended before it was ready` or `the
process ended soon after it was ready`, followed by `; it said: <its
last line>` when it said anything, and this agent says `<agentId> failed
to start <n> times on host <host>: <the words>` at each new count. The
failures ride in the heartbeat as `failed: [{agentId, port, copy,
message, at, starts}]`, `starts` the count, each kept ten minutes after
its last. THE BACKOFF: the next launch of a copy that failed waits the
lease doubled per failure beyond the first, two minutes at most, from
the failure's moment; an agent of the bring-up set is launched again
at once.

THE ADOPTION, at the first sweep of this process: every record naming
this host whose process is this host's launch and alive is held as it
runs, counted one start, this agent saying `adopted <agentId> <port>/<n>
at epoch <epoch>`; one whose order is gone or retired is stopped with
the stop word, saying the order is gone; a record naming this host whose
process is not alive is a copy to start.

A COPY THAT LEFT FOR GOOD, AND A COPY ASLEEP. A copy's entry says
`state` `left` once the copy, closed and holding nothing, left by
itself, and `parked` once the one copy of an agent that may park put
itself to sleep the same way; each is the copy's own word, read as the
copy's when the entry's `attempt` is the one the record's process
names. A worker's copy whose entry carries an `exitCode`, its run
over, and whose record carries `closed` has left for good as well. GONE IS FOR GOOD: a copy that left for good is started by
nobody, counts as no failed start, and is held no more once its
process is gone, whereupon this agent removes the copy's own files,
including its error stream, and lists it in the heartbeat no
more; the controller then removes its record, and its number is not
given again. A process that says it left and is still alive ten
seconds later is ended by THE END, holding nothing. A COPY ASLEEP
keeps its record, with its number, its log and the snapshot it names:
it is left as it stands while its record carries `closed`, and once
the record carries none, the controller having woken it, it is a copy
to start like any other, back from its snapshot when its record names
one and from its journal otherwise.

THE TIME THIS AGENT RAN is a count this agent keeps in its own
memory, in milliseconds, from zero at its start. At the beginning of
every sweep it grows by the wall clock's time since the sweep before
began, and by nothing when that time is THE LEASE or longer, or less
than zero: a host job that did not sweep for a lease did not run, its
machine asleep or its process held. So a machine that slept, a process
that was held and a clock that was set add nothing to it, and what
this agent counts on it, a copy's rest and a copy's silence, never
comes due by them.

THE REST. When a held copy's `restMs` reaches its record's `idleMs`,
this agent tells the controller, a call of `cernanto/controller` by
its id on its `copyRested` with the copy's agent by its two values,
as `copyReady` names it, its port, its number and this host, not
awaited by the sweep, a failure said (`the controller could not be
told that <key> rests: <why>`), ONCE FOR EACH REST: a copy whose
`rests` is the number already told is not told again. A record that
names no `idleMs`, and a copy that is closed, are told of never.

THE LOAD. A held copy's FIGURE is its `high` when the heartbeat
carries one for it and else its `low`. When the figure of a copy
that is ready, whose record names a `lowMark` and carries no
`closed`, is above that mark, and it was not above it at this agent's
sweep before (a figure absent then counting as not above), this
agent tells the controller, a call of `cernanto/controller` by its id
on its `copyLoaded`, named as `copyRested` names the copy, not
awaited by the sweep, ONCE FOR EACH TIME THE FIGURE GOES ABOVE THE
MARK: a word whose call failed is said (`the controller could not be
told that <key> is loaded: <why>`) and counts as not told, so the
next sweep that still reads the figure above the mark tells it.

THE TROUBLE. A held copy whose record carries no `closed` is IN
TROUBLE in three cases, each judged at every sweep from what this
agent itself read and kept in its own memory by the copy's key:
`memory` and `silent` of a copy that is ready and whose process is
alive, and `dying` of every held copy, ready or not, since a copy
that dies before it serves again is never ready. `memory`: the copy's
record names a `memoryMark`, and the copy's memory stood at or above
that mark after two whole collections in a row. The process report's
`load.collections` counts the whole collections the copy took its
`load.memory` after; this agent keeps the last two readings of the
report whose `load.collections` differ, a reading that carries the
number last kept telling of the same collection and kept no second
time, and the copy is in trouble when both carry a `load.memory` at
or above the mark, in the report's own measure, zero to one, against
the mark's thousandths. `silent`: while the copy stays ready, open and alive, process
reports have been unavailable continuously for at least three of
the record's steps and at least one lease. Count on THE TIME THIS
AGENT RAN, from the first failed poll. Ask for a sweep at the bound.
Reset the interval on a successful report, a new attempt or loss of
readiness. A copy suspended for a snapshot is excluded. There is
no timestamp or running flag to compare. `dying`: the process died
unexpectedly twice in a row while holding work (THE FAILED STARTS
distinguishes an expected exit). Keep the last reported
`holdsNothing` in memory for the copy across attempts. A miss is no
change, and without a reading do not assume the copy had work.
The count goes on
over this agent's starts of the copy, and a sweep that reads
`holdsNothing` true for the copy ends it. A copy in trouble is listed with `trouble` in the
heartbeat for as long as its record carries no `closed`, and this
agent tells the controller ONCE FOR EACH LAUNCH OF THE COPY THAT A
HEARTBEAT LISTS IN TROUBLE, a call of `cernanto/controller` by
its id on its `copyTroubled`, named as `copyRested` names the copy,
with `why` the trouble, not awaited by the sweep; a word whose call
failed is said (`the controller could not be told that <key> is in
trouble: <why>`) and is due again. A copy that keeps dying is listed
only while a launch of it is held, so each launch of it tells anew,
until the controller has closed the copy. This agent says
`the copy <n> of <version> is in trouble: <trouble>` once. It does
nothing else to such a copy: the controller closes it and starts
another, and the copy keeps what it holds.

THE RESTORE'S PREPARATION: for a record naming this host that names a
snapshot and whose process is not alive, whose copy neither left for
good nor is asleep with its record closed, and that does not say
`draining` with its copy left on that word (THE COPIES TO START
above), start THE RESTORE below. A refused restore is reported and
tried again a minute later, the copy down meanwhile.

A PAUSED COPY: a held copy whose version's control folder holds its
own word `prepared` (THE COPY'S WORDS below: suffixed by the copy's
number above zero) for more than three minutes with no `resumed` of its
own beside it was left paused by a snapshot whose taking died between its two
signals: send its init the resume signal (`kill -CONT <pid>`) every half
second for up to a minute until `resumed` appears, saying so. A
`prepared` word younger than that, with no `resumed` beside it, sets the
moment it turns three minutes old, so the sweep that finds it paused
comes.

THE HOST'S WORDS, read every sweep from the control records: the record
`control/<this host>` holding `drain` is THE DRAIN: clear the word, say
`draining: the controller moves the copies here to the other hosts`,
beat with `draining` true from then on for the life of this process,
hold every launch from then on, and let the copies go as their records
move; after ten minutes with copies still held, say so. The record
`control/upgrade/<this host>` holding a release other than this release
(the heartbeat's `release`) is THE UPGRADE: when the release is not the
highest installed here, say once `the upgrade word names <release> while
<highest> is the highest installed here: the launcher starts the
highest, so this host does not move` and clear the word; otherwise say
`upgrading to the release <release>: draining first`, drain as above
until no copy is held but the ones that are this host's by nature (this
version's own, and the copies of the bring-up set and of every order
that runs a copy on every host, which end with this host's stop and come
back under the new release) or ten minutes passed, then say `the release
<release> is installed; this host ends for its unit to start it again
under the highest installed`, ask the host's stop of itself as `stopAll`
below does with the grace 40000, `serve` answering `upgraded` in place
of `stopped`: this process ends with its call, and its unit starts it
again under the highest release, which boots the set anew. This agent
ends with the upgrade word standing: the controller clears it once this
host's heartbeat is live under the word's release. `stopAll
{grace?}` is THE HOST'S STOP, `cernanto-agent`'s word (`cernanto-agent --stop`,
which `cernanto dev down` and the unit's stop run) or this agent's own at
its upgrade, answered `{asked: true}` at once with the stop carried out
after it (`{asked: false}` when no `serve` runs here). This agent says
`the host stops: every copy here leaves within its grace`, holds every
new launch and every new restore from then on, NOTHING BEING BEGUN
ONCE THE STOP IS ASKED (a launch and a restore are begun only where,
at the moment each is begun, this host neither stops nor drains, so a
sweep that was reading when the stop came begins none after it; a
restore asked through `restore` from then on is refused, `the host
stops: no restore is begun`), WAITS FOR THE LAUNCHES AND THE RESTORES
UNDER WAY, EVERY RESTORE THIS AGENT MAKES AMONG THEM, the sweep's own
and one asked through `restore` (one that was asked before the stop
goes on to its end, and the copy it brought is held, a launch's with
what the launch said, and stopped with the copies of the first step,
at once under a grace of 0: a launch or a restore that ended after
this process had left would leave a copy that nothing holds and, where
its record is gone, that no record names), and stops every other copy here IN ORDER, each by
THE STOP above (the word on its record, posted to the copy): first every
copy that is not of the bring-up set, then the bring-up set's in the
reverse of its order, the router's, those of `cernanto/api`, the controller's, the trace
agent's, config's and last the packages agent's (`cernanto/packages`), each step once the processes of the steps
before it are gone. THE GRACE is the call's `grace` (40000 when absent)
from the moment of the call, a moment this agent sets: when it has passed,
every record's process still alive is ended by THE LAST RESORT with no
more waiting, whatever step stands, its term first as in any last
resort. A GRACE OF 0 alone asks no order and no term: every one is
ended by THE END asked with the `how` `--at-once`, which kills
with no term first and ends what the launch left.
The host's stop takes over the stop of every copy here, one already
under way included (a copy stopped before it, as not wanted, moved or
drained, whether its own grace still runs or it still holds a call and
is being looked at again a minute later): from the host's stop on, such
a copy is looked at again no more, and its process is ended by the
host's grace like every other, at the host's grace's end when its own
grace would run past it, and at once under a grace of 0.
`serve` answers `stopped` as soon as no launch and no restore is under
way, whoever asked for it, and no other copy here runs any more, the
last resort's included.

## The record check

A snapshot and a restore act on a copy the plane placed on this host and no
other: read the slot record `copies/<port>/<copy>` and refuse `no record
stands for <port>/<copy>` when there is none and `the record of
<port>/<copy> names <host>, not this host` when its host is another; the
record's `epoch` is the holder's epoch the snapshot's meta carries.

## Snapshot

`snapshot` takes the port and the copy, and answers the snapshot's meta; the
copy itself asks for it, from its runtime, once its journal has grown
past its bound. The record check first; then THE REFUSALS FINAL FOR THE
COPY'S LIFE, before anything of the process is read. For exactly the
four reasons below, return `{unavailable: <the reason in full>}`
instead of throwing. This is the only permanent refusal. Every other
failure throws, including a missing record or a failed
command, whatever words the failure contains. A successful snapshot
still answers the complete meta. The four reasons are `this copy cannot
take a snapshot: not privileged` when not privileged, `this copy cannot
take a snapshot: no CRIU on this host` when the host's system's `criu` is
`none`, `this copy cannot take a snapshot: snapshots are off on this plane`
when this agent's setting `snapshots` stands false (THE HOST JOB'S OWN SETTINGS
above, read at every snapshot), and
`this copy cannot take a snapshot: an every-host copy keeps none` when the
version's order, `versions/<port>` (THE RECORDS above), carries
`everyHost` true; then the record's `launch.agentId` is the agent, the
version's `name` is the id lowered with every character outside
lowercase letters, digits and dash replaced by a dash and `-s<port>`
appended, and the record's `process` must be alive by the identity check
above, refusing `the record of <port>/<copy> names no live process` when
it names none or its process is gone; THE COPY'S PID, the one the
signals and the `criu dump` below act on, is the pid of the init of the copy's
pid namespace when it runs in one (as the heartbeat lists it) and the
record's process's pid otherwise; `/proc/<that pid>/cwd`, read as a
link, must be exactly this launch's private working folder
`<root>/runs/<name>.<run>` (THE WORKING FOLDER), else refuse `the process
<pid> does not run <name>`. THE SNAPSHOT KEY of the plane is the file
`/etc/cernanto/snapshot.key`, read whole and trimmed; a privileged copy
without the file refuses a snapshot and a restore by name (`no snapshot key at
/etc/cernanto/snapshot.key`). THE KEY of a copy is `<the agent id with
every character outside letters and digits as _>.<port>.<copy>`; an
ARCHIVE is an object under `snapshots/` with a record of the same name,
`{name, size, at, meta}`, `meta` its own meta, and THE NAME OF AN ARCHIVE
is `<key>.<n>-e<epoch>-<eight random hex digits>.snapshot`, a name that
ends in `.snapshot`; `n` is one more than the `n` of the archive the
record's snapshot names, read off that name as the number between its key
and `-e` when the name ends in `.snapshot`, and one when the record names
none. The pause's words live in the version's control folder
`<root>/versions/<name>/control`: `prepared`, `resumed` and `failed`
for the first copy, and for the copy numbered `n` above zero each
suffixed `-c<n>` (`prepared-c1`), as its error stream is named (THE
COPY'S WORDS, the rule for every word of the pause named in this
document). Remove the three, then send the process the prepare signal
(`kill -USR2 <pid>`), and wait up to sixty
seconds for `prepared` (a JSON document naming the journals the process
holds, each call's history and the copy's program journal by its stream,
and the position each stands at), asking again with the signal every
half second meanwhile; a `failed` word there ends the wait with its text
as the refusal, and a process gone ends it with `the process <pid> is
gone`. Read where the process's standard output and error point
(`/proc/<pid>/fd/1` and `/proc/<pid>/fd/2`, read as links): `socket:[n]`
and `pipe:[n]` names are kept as the meta's `stdio`, and each
`socket:[n]` is external to the snapshot as `unix[n]`; a stream that is a
regular file is the copy's own control file (`control/stderr`,
`control/stderr-c<n>` under its version's folder), saved and
restored by its path like any file the copy holds, left out of the
meta's `stdio` and of the externals. Save the tree into a folder of this
operation's own (made fresh under `<home>/snapshots` with mode 700, removed
at the end whatever happened) with `criu dump -t <pid> -D <folder>
--leave-running --tcp-close --manage-cgroups=ignore --link-remap -v4 -o
dump.log`, the system mounts external by their cookies (`--external
mnt[/dev]:dev --external mnt[/run]:run`) and each stdio external
(`--external unix[n]`); a `criu dump` that exits non-zero is the refusal, with
the command's output and the last error and warning lines of `dump.log`,
and a `criu dump` still running after five minutes is ended (its process
killed), the copy resumed as below, and the snapshot refused `the snapshot of
<port>/<copy> ran past five minutes`. THE PROCESS GOES ON THE MOMENT ITS
TREE IS SAVED: once the `criu dump` command ended, whatever it answered
(and as well when the prepare or its wait failed), send the resume
signal (`kill -CONT <pid>`) to a process still there and wait up to
sixty seconds for `resumed`, asking again with the signal every half
second, before anything is packed or put; the resume's own failure is
said in the answer's words after the snapshot's. Pack the folder's regular
files with the `tar` command (`tar -cf - -C <folder> <the names,
sorted>` into a file of the operation's own folder), sign the archive
(the hex HMAC-SHA256 over its bytes with the snapshot key), put the file
among the objects under the archive's name (cernanto/objects, the put of
a file) and then write the archive's record `snapshots/<the archive name>`
resting on absence, `{name, size: the archive's bytes, at: the moment,
meta}`, the meta `{version: 1, key, agentId, port, copy, pid, attempt,
snapshotNumber, at, journals, stdio, bytes, snapshot, holder: {epoch, host},
hostSystem, signature}`, `attempt` the record's process attempt at the
snapshot, the life the snapshot holds, `snapshotNumber` the archive's `n`, `at` the
moment the operation began, `journals` the prepared word's, `snapshot` the
archive's own name, `bytes` the archive's size, `holder` the record's
epoch and this host, `hostSystem` this host's own system as the facts tell it.
THE COMMIT: write the record's snapshot, THE SNAPSHOT above, `{snapshot: the
archive's name, journals: the prepared word's, bytes, at: the moment,
attempt, epoch: the record's, hostSystem}`, against the record's revision
as read now, the record's other fields kept; a record that names another
host or another epoch by now is left as it stands, and the snapshot is
refused `the record of <port>/<copy> moved during the snapshot`. Say `a
snapshot of <agentId> <port>/<copy> stands: <the archive name>, <bytes>
bytes` and answer the meta. Old archive cleanup belongs to the long-lived
host sweep. When replacing a previous archive, before the slot swap
persist a cleanup request under control/snapshot-cleanup/<previous archive
name> resting on absence. Its JSON holds the previous name, the slot's
port and copy, the host and a due time at least a minute ahead. Keep
earlier requests. A failure to queue it leaves the old snapshot current.
The existing sweep reads these requests from its control records,
including after a restart. Wake the sweep for the deadline. The host
holding the slot handles it, or the named host if the slot is gone.
Confirm from a fresh read of the slot that it no longer names the
previous archive, and that a replacement has stood at least one minute
when one is present. Keep a request when the old archive is current,
when a read fails or when deletion fails. Once safe, remove only that
previous snapshot object and its snapshot record, then remove the
request by compare and set. Removal tolerates already absent values.
Use the slot and archive name together to validate each request against
the snapshot naming rule. The snapshot call returns without leaving
a timer in its own lifetime.
The snapshot and the journal are one state, kept readable at every step:
before the commit the record names the snapshot before and the copy's
journals stand uncut behind it; after the commit the record names the
new snapshot and the copy, told by the answer or at its next resume, cuts
its journals behind the positions the snapshot names. A snapshot asked while
another of the same copy runs waits for it and answers its own.

## Restore

THE RESTORE is this agent's own act for a copy with a snapshot (THE COPIES
TO START above), and `restore`, which takes the agent id, the port, the
copy and the version's `name` and answers `{restored, pid?, snapshot?,
snapshotNumber?}`, runs the same act when called. The record check first,
then refuse when not privileged. A restore asked while another of the
same copy runs waits for it and answers its own. A RESTORE ASKED
THROUGH `restore` IS REFUSED WHILE THIS HOST STOPS OR DRAINS (`the host
stops: no restore is begun`, `the host drains: no restore is begun`):
check this as it is asked and again when it gets its turn. Count the
entire operation including preparation as under way for the host's
stop, the version's folders, and the sweep. Both entry points go through
one serialized restore per slot. A queued restore that finds the
copy already restored and still running answers that result without
starting a second tree. Never prepare over a process that may be
alive. Check the current slot, agent, name, host, epoch and snapshot.
For each actual restore, even a retry at the same epoch, prepare a
fresh working folder by running
`<node> <cernanto-agent> --prepare <port> <copy>`. There are no ready
words and no reuse of a preparation from an earlier restore. Read the record again after preparation,
check that the placement and snapshot still match, and use the new
reservation for the identity checks below. This reservation is the
`attempt` returned by this successful `--prepare`, never one inferred
from reading a slot. Require it to be a nonempty string. A failed
preparation handles its own cleanup. Once it succeeds, require the
current reservation read from the slot to match the returned attempt
exactly, with no pid yet. If anything changes, clean up only the
folder named by the returned attempt with the matching mark. No failed
preparation or restore ever cleans up an attempt it merely read from
the record. Before preparation consider only this tenure's current
reservation and the actual local process held. A previous host's
stale process field is never used for a local pid check, signal, or
cleanup. Refuse an epoch change before starting preparation.
Keep the copy's own folder
under the host's home, made with mode 700. If the restore fails before a
tree starts, remove only the private run folder for that reservation
by the same rule as for a gone process. If a tree started, confirm
its death before removing its folder. A late failure can never
remove a live replacement's folder. Never signal a pid read again
from a file after failure based on presence alone. Reuse the existing
identity-checked process end for a tree known to this restore. Where
its ownership is uncertain, leave it and the folder alone and report
the failure. Keep ownership checks local to the host.
A record that names no
snapshot answers `{restored: false}`: the copy has no snapshot and is started
afresh. The candidate is THE SNAPSHOT the record names, its meta read from
the archive's record `snapshots/<the snapshot's name>` (refusing `the record
snapshots/<snapshot> is gone` when it is gone); VERIFY it, refusing by name
what fails: its `agentId`, `port` and `copy` must be the request's (`the
meta names <a>/<p>/<c>, not <agent>/<port>/<copy>`) and its `key` the
request's key (`the meta's key <k> is not <key>`); its `hostSystem` must
match this host's system (`machineImage`, `kernel`, `criu` and `arch` the same,
`the snapshot was made on another host's system` otherwise, and its
`release` this host's own or among the releases installed here, `the
release <r> is not installed on this host` otherwise; a meta without
`hostSystem` matches); the archive, fetched into a file of the
operation's own folder (cernanto/objects, the get into a file; `the
archive <snapshot> is gone` when there is none), must be as long as the
meta's `bytes` says (`the archive is <n> bytes, not <bytes>`) and its
HMAC-SHA256 with the snapshot key must equal the meta's `signature`
(compared in constant time). Unpack the archive with `tar -xf <the file>
-C <snapshot folder>` into a fresh snapshot folder under `<home>/restores`,
made with mode 700, remove a stale `resumed` and `failed` of the copy's
own (THE COPY'S WORDS above) from the version's control folder, open
the files `<folder>/stdout` and `<folder>/stderr` for appending, write
the action script `post-resume.sh` into the snapshot folder (a shell script
that touches the file `tasks-resumed` beside it when
`CRTOOLS_SCRIPT_ACTION` is `post-resume`), bind a private root for the
restore (`mount --bind / <root>` and `mount --make-rprivate <root>`,
`<root>` a fresh directory under `/run/cernanto/restore`, lazily
unmounted and removed once the tree runs or the restore ended), and run
`criu restore -D <snapshot folder> --restore-detached --tcp-close
--manage-cgroups=ignore --link-remap -v4 -o restore.log --action-script
<the script> --pidfile <snapshot folder>/root.pid --root <root>
--inherit-fd fd[1]:<the meta's stdio.out> --inherit-fd fd[2]:<the meta's
stdio.err> --external mnt[dev]:/dev --external mnt[run]:/run`, each
inherit given when the meta names the stream. The command's standard
output and error are two sockets of this process's own, drained into the
two files for as long as they stay open. The tree runs again when
`tasks-resumed` exists and `root.pid` names the root's pid in this
machine's numbering, within sixty seconds; a restore that ends or times
out before that is refused with the last error and warning lines of
`restore.log`. Then THE RESTORED PROCESS'S IDENTITY: read the slot
record again and write on it, against its revision, the record's
`process` with `pid` the root's pid, `started` its start identity and
`boot` this boot's identity (THE MEASURE asked for that pid alone: its
entry's `started` and the answer's `boot`), the
`attempt` the preparation reserved kept as it is and `restores` the
meta's `attempt`, the life the snapshot holds (a meta without one leaves
the preparation's), while the record read again still names this host,
the epoch read at the restore's start and, as its process's `attempt`,
the one the preparation reserved: a record that moved meanwhile (another
host or epoch, or another attempt reserved on it during the restore) is
left as it stands, the restored tree is ended (`kill -KILL` on the root)
and the restore is refused `the record of <port>/<copy> moved during the
restore`; a write refused for a moved revision is read and made again;
before any signal; then send the root the resume signal with `kill -CONT
<pid>` and wait up to sixty seconds for the copy's own `resumed` in the
version's control folder, asking again every half second; a tree that
does not resume is killed (`kill -KILL <pid>`) and the restore is
refused with the words. Once resumed, say `adopted the tree the host job
restored`, and answer `{restored: true, pid, snapshot, snapshotNumber}`; the
record's process is the tree's. Keep the exact slot and process just
written in this restore's own operation before resuming the copy.
At successful resume, hold that process immediately, even when this
host is stopping and the slot disappeared or changed before a reread.
Only a reread for the same host, epoch and reserved attempt can
supply its new address. A failed read loses no process. A moved or
missing slot means this host ends only the tree just restored, by
its saved identity and attempt. Never adopt a replacement from the
reread or overwrite an already held replacement. A shutdown waits
for this handoff. When the slot moved or disappeared, use the same
end and retry by saved identity as for a replacement already held.
Release the held slot only if it still tracks this restored attempt.
The pending operation keeps the original process identity across
every retry, even if the next sweep holds a replacement at the same
epoch. Never clear that replacement when the retry succeeds.
Do not inherit a pre-restore address from the slot. Even a copy
already held under this attempt takes its address from the matching
reread. The ordinary restore answer stays as it is.
A refused restore leaves the copy down over the journals cut behind its
snapshot: this agent says `the copy <copy> of <name> cannot be restored from
<snapshot>: <why>` and tries again a minute later, until the restore runs
or an operator removes what stands. The snapshot folder is removed when the
tree runs or the restore is refused.

## The firewall

`applyFirewall` takes nothing and answers `{applied}`, the count of the
fixed listener ports the table admits. Refuse when not privileged, and
when the machine has no `nft` command (`nftables is not on this
machine`). Read the plane's call-port range, this agent's setting
`call-ports` (THE HOST JOB'S OWN SETTINGS above; `{from, to}`, 20000 and
20999 when absent or not whole numbers), and the fixed ports the router's
copies on this host listen on (every `listens` entry with `fixed` true of
every copy under `live` of this host's own heartbeat whose `agentId` is
`cernanto/router`, its `protocol` and
`port`), for THE HOST'S FIREWALL TABLE: an input chain that admits the
loopback, the answers to this server's own connections, the pings, the
plane's call ports and SSH from the private address ranges alone, those
ports of the router from anywhere, and drops the rest.
Nothing is passed on to another host: the router answers on every host
by itself. Render the table and apply it with `nft -f -`, the
text on its standard input, refusing with nft's words when it exits
non-zero. THE TABLE, exactly:

```
table inet cernanto {}
flush table inet cernanto
table inet cernanto {
  chain input {
    type filter hook input priority 0; policy drop;
    iif lo accept
    ct state established,related accept
    meta l4proto { icmp, ipv6-icmp } accept
    ip saddr { 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 } tcp dport <calls> accept
    ip saddr { 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 } tcp dport 22 accept
<fixed>
  }
}
```

where `<calls>` is the call-port range as `<from>-<to>` and `<fixed>` is
one line per such port of the router, ` <protocol> dport <port> accept`,
each port once per protocol, sorted by protocol and then by port; the
lines are joined by newlines, an empty `<fixed>` contributing no line,
and the text ends with a newline.

THE TABLE IS THIS AGENT'S OWN TO KEEP, when privileged and where `nft`
is: `serve` applies it at its first sweep, and again at any sweep whose
heartbeat lists other such ports of the router than the table
last applied held, so the port the router began to listen on is admitted
from that sweep on. A table that could not be applied is said once in the
log, in nft's words, and tried again at the next sweep.

## Describe

Called with nothing, `describe` answers `{role: 'the host job',
privileged, host}`, `host` this host's name.

## Tests

Keep the precise refusal check for a caller of `crash` other than
the controller. The error must contain `only the controller may crash a copy`.

An attempt to `crash` a copy by a caller other than the controller is refused.

`describe` answers the role, whether this copy is privileged and the
host. The copy under test is the compile's candidate beside the host job
that serves, with no `serve` running in its process and no privilege: `snapshot` and
`restore` are refused by the record check, asked with a port and copy no
record stands for (the restore with a made-up agent id and version
name); `applyFirewall` is refused by the privilege; and `start`, `stop`, `gate`, `drain`, `drainHost`,
`upgrade` and `stopAll` answer `{asked: false}`. `serve` is `cernanto-agent`'s
to ring and is left alone. The snapshot, the restore, the table and `serve`
are proven on the servers by the plane's own lab and on this machine by
its local tier.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1

