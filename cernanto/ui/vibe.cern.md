# cernanto/ui/vibe

Type: job

Uses:

- cernanto/assistant
- cernanto/config
- cernanto/controller
- cernanto/machine
- npm:fs-extra
- file:vibe/

The coding assistant behind the web UI: a person writes what they want
of the plane's agents, and the plane's coding assistant does it by
itself in one folder, as its operator runs it, with the `cernanto`
command at hand. One conversation is one session of the coding
assistant, continued turn by turn. The surface is three exported
functions, `assistantAsk`, `assistantCommands` and `assistantModels`.

## A turn

`assistantAsk` runs one turn. It takes the `message`; the `conversation`, an id
the caller made for the conversation, and the `turn`, an id the caller
made for this turn, each made of letters, digits, `-` and `_` alone,
one to sixty-four of them, and any other id is refused in words; and
optionally `about`, what the caller's screen shows (`namespace`, the
namespace the screen shows; `agent`, an
agent's id as that namespace writes it; `tab`, the tab of that agent on screen; `call`, a call's
id; `selected`, a text selected in a source), `files`, the files
handed with the message, each a `name` and its `text`, and `settings`
(`model`, `effort` and `mode`, each handed on to the coding assistant
as it is when named). It answers `text`, the coding assistant's last
words; `status`, `completed` or `failed` as the coding assistant's
turn ended; `mode`, the one the turn ran in; `model`, when the coding
assistant reports one; and `began`, true when this turn began the
coding assistant's session, the conversation's folder holding no
`session` before it, and false when it went on with one. Everything
the coding assistant does in the turn is narrated on the console by
the coding assistant itself.

A TURN RUNS ONCE. Once what it was handed is accepted (its ids, and
THE NAMESPACE OF THE TURN below), and before anything else, `assistantAsk`
writes the turn's mark,
an empty file named by the turn's id in the folder `turns` of THE
CONVERSATION'S FOLDER, made so that the write fails when the file is
there. A turn whose mark is there was started before, by a body the
plane ran again after a failure: it runs nothing and answers `status`
`failed` with exactly the text `this turn was cut short and is not
run a second time: send the message again to go on`, `mode` empty and
`began` false.

## The folders

This agent's data folder is the folder `vibe` under the plane's root,
so it outlives a version of this agent: the plane's root is the `root`
entry of the `machine` object of `cernanto-agent`'s mark, the file
`materialized.json` in this copy's working folder, read with the file
system's own read (`machine.root`), and the working folder itself when
the mark cannot be read or names none. THE CONVERSATION'S FOLDER is
`conversations/<the conversation's id>` under it, holding `turns`,
`files`, `narration` and `session`, a text file with the coding
assistant's session id.

THE NAMESPACE OF A TURN is the `namespace` its `about` names, and
`default` when it names none; one that is not a namespace's name (one
segment of an id: lowercase letters and digits, with single hyphens
inside) is refused in words. A NAMESPACE IS MADE BEFORE IT IS USED:
the turn's namespace is one of the plane's namespaces, asked of the
plane at every turn, and a turn of a namespace the plane does not
list is refused with exactly `no namespace "<the namespace>" on this
plane: cernanto namespace create <the namespace>`. Both refusals come
BEFORE ANYTHING OF THE TURN IS WRITTEN, its mark, the conversation's
folder and the working copy among it, so a name that was mistyped, or
that the plane removed, stands nothing up. A NAMESPACE'S SOURCES ARE ITS OWN: two
namespaces hold agents of the same ids, so each has a folder of its
own, and a turn never writes in another namespace's.

THE FOLDER the coding assistant works in, for a turn of the namespace
`default`, is the one the configuration
names under `folder`, an absolute path read through cernanto/config
fresh at every call. A setting that names a folder which is not there
fails the call with exactly `the folder "<the value>" is not there:
cernanto config cernanto/ui/vibe folder=<a folder of this machine>`. With no setting, and for a turn of any other
namespace whatever the setting names, it is the folder
`workspace/<the turn's namespace>` under this
agent's data folder, made when it is missing: THE WORKING COPY of that
namespace. `assistantCommands` and `assistantModels` are asked in the folder of the
namespace `default`.

## The cli

THE CLI is the `cernanto` command of this plane, and it is found
fresh at every call. Where the release holds one it is the release's
own: the file `cli/dist/main.js` under `<release>`, the folder
`cernanto-agent`'s mark names (`machine.release.folder` of the file
`materialized.json` in this copy's working folder, read with the file
system's own read). This agent then runs it with the node of that
release, the file as the first argument: the release's own
`<release>/bin/node` when that file exists, otherwise the program
`node` in the folder cernanto/machine answers for the node the plane
runs on, and the program `node` found by its name when it answers no
folder; the program is named `node` on every system. The folder `bin`
under this agent's data folder holds one link named `cernanto` to the
cli's file, made through cernanto/machine when it is missing or leads
elsewhere. THE PROGRAM FOLDERS of a turn are
then that `bin` folder and the folder of the node the plane runs on as
cernanto/machine answers it, in that order, the second left out when
it answers none. Where the release holds no such file, THE CLI is the
`cernanto` command on the `PATH` of the machine's basics. When the
basics name a command interpreter in `ComSpec`, this agent runs the
command through it. THE PROGRAM FOLDERS are then none. When the
machine has no `cernanto` command, the call fails with exactly `the
cernanto command is not on this plane's PATH: npm install -g cernanto,
and start the plane from a shell that has it`.

A run of THE CLI by this agent is started with the child process
module directly, hidden, in THE FOLDER, under the basics of a child's
environment as cernanto/machine answers them, and given sixty seconds.
One that exits otherwise than 0 fails the call with the last line it
printed that is not empty; one that a signal ended before its sixty
seconds were over was stopped with the call that owns the turn, and
the call fails retryable saying the turn was stopped with its call.

THE SKILL is laid by THE CLI itself. At the first turn of a
conversation, one whose folder holds no `session`, this agent runs
THE CLI with the one argument `skill`, which lays the author's skill
for the coding assistants in THE FOLDER or leaves a current one as it
is, and tells each line it printed on the console as it is.

THE PLANE'S NAME is asked of THE CLI at every turn, with the one
argument `context`: it prints the planes this machine knows, a line
each, an optional `*`, the name, a tab and the address. When a line
names `local`, every command of the turn carries `--context local`;
otherwise a command goes bare.

## What the coding assistant is handed

THE INSTRUCTIONS of a turn are the text of the granted file
`instructions.md`; then the text of `working-copy.md` when THE FOLDER
is THE WORKING COPY and of `own-folder.md` when the configuration
names it; then, when the plane is named, the sentence `Every cernanto
command carries --context local, right after the word cernanto: the
person's own cli may point at another plane.`; then, for every turn,
the namespace `default` among them, the sentence `Every cernanto
command that names or lists agents carries -n <the turn's namespace>,
right after its verb: the person's screen shows the namespace <the
turn's namespace>, and the cli's own context may keep another.` The parts are joined by
one blank line, each trimmed.

THE INPUT of a turn is the message as it is when it begins with `/`,
a command of the coding assistant's own. Any other message is led by
what the screen shows and what was handed with it, a line each, only
the lines that have something to say, and one blank line before the
message:

- `On the person's screen: the agent <agent>`, followed by `, its
<tab> tab` when a tab is named and by `, the call <call>` when a
  call is named; a screen that names a call and no agent reads `On
the person's screen: the call <call>`;
- `Selected there:` and the selected text between double quotes, its
  line ends turned into spaces;
- `Files handed with this message:` and the paths of the files,
  joined by `, `.

A file handed with the message is written, before the turn, into the
folder `files/<the turn's id>` of THE CONVERSATION'S FOLDER under its
own name, which must be a plain file name (no separator of a path, no
`..`, one to two hundred characters), any other name refused in words;
its path is the absolute one.

The turn is then run as an operator's turn of the plane's coding
assistant, in THE FOLDER, on THE INPUT, with THE INSTRUCTIONS, THE
PROGRAM FOLDERS, the settings the call names, the session id the
conversation's `session` file holds when it holds one, THE NARRATION's
file, and one hour for the turn. When it answers, its session id is
written to the `session` file.

THE NARRATION of a turn reaches this agent's own console, where the
caller's stream reads it. The turn is handed a file to tell its
narration into, `narration/<the turn's id>` in THE CONVERSATION'S
FOLDER, made empty before the turn. While the turn runs, this agent
tells each line added to that file on its console as it is, in order
and each once, reading the file as it grows (the file system's own
watch of it, with what a watch misses read at the next change), and it
reads the file to its end once more when the turn answers or fails, so
that no line is left untold. Only a line that ended is told; what the
file holds after its last line end waits for its end.

## The commands and the models

`assistantCommands` answers `{commands}`, the commands the plane's
coding assistant offers in THE FOLDER, and `assistantModels` what it
offers to choose there, each as the coding assistant answers it.

## Tests

Uses: npm:fs-extra
Mocks: cernanto/assistant, cernanto/config, cernanto/controller

The tests hand this agent a temporary folder of their own as its
setting `folder`, through a mock of cernanto/config answering that
name, a mock of the plane's namespaces that lists `default`,
`staging` and `cernanto`, and a mock of the coding assistant whose operator's turn records
what it was handed and answers a session id, `completed`, a text of
the test's own and the mode it was handed. They prove that `assistantAsk`
answers that text and that mode, and `began` true at a conversation's
first turn and false at its second; that the coding assistant was handed
the temporary folder, an input that ends with the message and whose
first line names the agent and the tab the call named, instructions
that are not empty, and a narration file that is there; that a second turn of the same
conversation hands on the session id the first answered; that the same
turn asked a second time answers `failed` with the words of a turn cut
short and reaches the coding assistant no second time; that a file
handed with a message lies under the conversation's folder with its
text and that the input names its path; that a message beginning with
`/` is handed as it is; that a conversation id holding a `/` is
refused; that the instructions of a turn that names no namespace carry
`-n default`; that a turn whose screen shows the namespace `staging`
is handed a folder that ends in `workspace/staging`, whatever the
setting names, and instructions that carry `-n staging`; that a
namespace that is no namespace's name (`Team`) is refused; that a
turn whose screen shows `former`, a name of the right form that the
plane does not list, is refused with exactly `no namespace "former" on
this plane: cernanto namespace create former`, reaches the coding
assistant not at all, and leaves no folder `workspace/former` and no
folder of its conversation behind; and that `assistantCommands` and `assistantModels` answer what the mock
answers, the commands under `commands`. They remove the temporary folder after, and the folder the
turn of `staging` was handed.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
