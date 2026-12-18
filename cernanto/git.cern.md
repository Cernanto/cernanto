# cernanto/git

Type: job

Uses:

- cernanto/git/repository
- cernanto/git/plane
- cernanto/git/changes
- cernanto/git/notebooks
- cernanto/config-defaults
- cernanto/documents
- cernanto/webhook

Connects a namespace of the plane to a git repository: a pull deploys
what the repository's commits hold, with nothing compiled, and the
plane says which commit the namespace is level with. What runs in the
namespace is the one truth: nothing of the agents is kept here between
two acts. Every function takes the `namespace` it acts in, `default`
when absent, and names an agent by its id as that namespace writes it,
which is the agent's path in the repository. Every answer says the
`namespace` it is of, beside what its function is said to answer.

## The namespace

A namespace that the plane does not have is refused in the plane's
own words, before anything else is read or written. The namespace
`cernanto` is refused with exactly `the namespace cernanto is the
platform's own and takes no repository`. A COMMAND IN A SENTENCE HERE
names its namespace: ` -n <namespace>` ends it, and nothing is added
for `default`.

## The record

THE RECORD of a connection is the document `git/repository/<namespace>`,
JSON, one for a namespace. It is read and written whole, and every
write lands only where the record is still the text that was read; a
write that did not land reads the record again and decides again.
Its members: `connection`, sixteen hex digits drawn at the clone;
`address`; `writes`, false for a namespace that follows; `provider`,
the word of the login's way, or `none` for a repository that asks for
no login; `name` and `email`, what its commits carry, each absent
until set; `branch`, the branch the namespace is on, absent while it
stands at one commit; `stands`, there while the namespace stands at a
tag or a commit and is on no branch, as `commit` and, where a tag was
named, `tag`; `level`, the id of the commit the namespace was last
brought level with, absent until a commit was reached; `apart`, a
list of the agents an act left as they run, each `agentId`, `why`,
`level`, the commit that this agent is still level with, absent where
it was level with none, and `offered`, the commit whose version of it
was not taken; `fetched`, the commit the namespace goes to as the
repository last answered it, `commit` and `at`, the commit absent
while the branch holds none; `sync`, how the namespace is kept in
sync, below; `taken`, the agents that a person said are the
repository's to take, each `agentId` and `commit`; `merging`, a merge
of another branch that waits, below; `undecided`, a commit whose push
was never answered, below; and `act`, the act being made, below.

A WRITE THAT IS MADE WITH NO ACT HELD IS OF ONE CONNECTION. Whatever
writes the record, or the looks beside it, outside an act carries the
`connection` that its maker read, and lands only where the record still
has that connection: after a disconnect it is dropped, whatever
connection came next. A REMOVAL OF THE LOOKS IS OF ONE CONNECTION TOO:
it names the connection whose looks go, and removes the document only
where its `connection` is that one, so the looks that another connection
wrote by then are left as they are. AND ONLY AN ACT REACHES THE
REPOSITORY AS ONE THAT HOLDS THE RECORD: whatever reaches it with no act
held, a look among it, reaches it as one that holds nothing.

THE COMMIT A NAMESPACE GOES TO, at a fetch and at a pull, is the
newest commit of its branch, the level commit while the repository
does not hold its branch yet, and for a namespace that stands the
commit it stands at.

THE FACTS OF A COMMIT ARE KEPT FOR THE CODE THAT READ THEM. A commit
never changes, and what reads it does: this agent and the modules it
links, by whose reading an agent is fit to land or is not. So wherever
this agent keeps the facts of a commit, or reads kept ones, the file's
name carries THE READER'S MARK before its ending `.json`, after a dot:
the first sixteen hex digits of the sha256 of this agent's own digest
followed by its composition, as it runs, written as JSON with its
entries sorted by id. NO FILE OF FACTS IS READ OR WRITTEN UNDER A NAME
WITHOUT THE MARK, in either of the two places that have one: where a
status, a plan or an act reads the facts of a commit, and where a
commit that was just made is read back and its facts are kept. Facts
that another version of this agent kept lie under another name, so
the commit is read again; they are left where they lie until what is
kept of the connection is discarded.

A function other than `gitStatus`, `gitRemote` and `gitClone` that
finds no record fails with exactly `<namespace> is connected to no
repository: cernanto git clone ADDRESS`, the word in capitals written
as it is and the command ended as a command in a sentence is.

## Kept in sync

A NAMESPACE THAT FOLLOWS IS KEPT IN SYNC where the record's `sync` says
so: `policy`, `automated` or `none`; `interval`, the seconds between
two looks, 180 where none was set, and 0 for no timer; `allowEmpty`,
true where a sync may leave the namespace with no agent of the
repository; `hook`, sixteen hex digits drawn when the policy is set to
`automated`, the word of its webhook's address; and `last`, the last
sync, as `at`, `commit`, `policy`, `ended`, which is `synced` or
`refused`, `why`, the words of a refusal, and `again`, true once a
person changed what a refusal rested on.

THE LOOKS of such a connection are a document of their own,
`git/looks/<namespace>`, JSON, written as the record is, since a look
is no act: `connection`, the connection that the looks are of;
`heard`, when the repository last answered a look; `next`,
when the timer's next look is due; `wait`, the seconds that refused
looks doubled the wait to; `refused`, the last look that the
repository refused or that failed, as `at` and `why`; `wakes`, how
many wakes came; `answered`, how many of them a look or a sync has
answered; and `look`, a look that is being made, as `wakes`, the
count it read, and `until`, a minute after it began. A connection
with no such document, or with one of another connection, has none of
them, and counts read as 0: its first write of the looks writes them
anew.

A WAKE IS ANSWERED ONLY BY WHAT ACTED ON IT. A look or a sync reads
`wakes` before it asks the repository, and writes that count as
`answered` only when its work is done. An act of any kind on a
connection that is kept in sync, as it lets the record go, makes the
look of that connection where a wake is not answered.

A COMMIT THAT A SYNC REFUSED IS TRIED AGAIN BY NO LOOK UNTIL WHAT THE
REFUSAL RESTED ON MOVED. A look makes no sync of the commit of a last
sync that was refused under the policy that stands. It makes one again
once the repository holds another commit, and once a person changed
here what the refusal rested on: `gitRemoteSet` that was handed `sync`,
and a restore with `theirs` in a namespace that follows. Each of the
two, where the last sync was refused, writes `again` true on it with
the record its act ends with, and on a connection that is kept in sync
counts one wake, so the sync is made as that act lets the record go.

## A deploy from source

THE DEPLOYS FROM SOURCE of a namespace are a document of their own,
`git/compiling/<namespace>`, JSON, written as the record is and never
removed, since the compile of one runs with no act held and may end
after a disconnect: `last`, the last one, as `id`, `agents`, `commit`,
`began`, `ended`, the moment its compile's answer came back, `how`, each
agent with how it ended, and `forgotten`, true once a person said so;
`earlier`, the ones that gave way before their end came back, each `id`,
`agents` and `began`; and `void`, the ids of the requests whose
admission was cut before its line was written. WHAT IS ANSWERED OF THE
DOCUMENT is its `last` and its `earlier`. A DEPLOY HAS ENDED HERE when
the compiler's answer came back to the call that asked: its report, or
its refusal. One whose call died says nothing, and its compile may still
land.

## An act

AN ACT IS WRITTEN DOWN BEFORE IT IS MADE. It writes the record's `act`:
`what`, the act's word; `since`, the moment; `until`, ten minutes after
it, the moment by which it stops itself; `commit`, where it goes to one;
`lines`, its plan's lines; `request`, for the admission of a deploy from
source, the id of its request; and `then`, the record as it will stand
when the act is done. Only an act whose write of `act` landed goes on.
Every later write of the record by that act lands only where `act` is
still its own, and an act that finds it otherwise writes nothing more
and fails with exactly `another act took the record`. An act that
succeeded writes `then` as the record, with no `act`.

AN ACT THAT FINDS ANOTHER BEING MADE, its `until` not yet passed, does
nothing and fails with exactly `<what> has been under way since <since,
as an ISO date and time>: say the command again when it has ended`. A
read tells it with what it can read, and makes nothing.

AN ACT IS JUDGED OVER THE RECORD AS IT HOLDS IT. Whatever a function
refuses of the record (a namespace that writes or follows, one that
stands, a merge that waits, a connection other than the one its caller
was shown) it refuses again once its act holds the record, by the
record as held, and from there it reads the connection, the branch and
how the namespace is kept in sync. A judgement that was made before the
hold spares an act that would be refused anyway, and decides nothing. A
refusal that is made under the hold lets the record go as it was.

AN ACT THAT WAS CUT, its `until` passed, IS FINISHED BY THE NEXT ACT,
which tells `finishing the <what> that was cut at <since>` first.
WHOEVER FINISHES IT TAKES IT OVER BEFORE IT MAKES ANYTHING OF IT: it
writes the cut act's `since` as this moment and its `until` ten minutes
on, in one write that lands only where the record is still the text that
it read, and it goes on only where that write landed. One whose write
did not land reads the record again, and finds an act being made. So of
two that find one cut act, one makes its lines and the other makes
nothing. AND THE ACT IS THE FINISHER'S FROM THEN ON, by its new `since`:
the one that was cut, should it still run, finds the act no longer its
own at its next write of the record, and writes nothing more. What it
tells first is the `since` that it found. Then it makes the act's lines
again, each held first against the namespace as it now stands: a line
that someone changed since is left as it runs, and its agent joins
`apart` with the `why` `changed while an act was cut`. A LINE THAT THE
PLANE REFUSES THEN IS LEFT AS IT RUNS TOO, apart with the plane's words
as its `why`, in a namespace that follows as in one that writes: the
finishing lands a package at a time, and it never fails for what the
plane refuses, so an act that was cut holds up no act after it. Then the
record becomes the act's `then` with those agents apart, and the act
that found it goes on with its own. AN ADMISSION THAT WAS CUT IS SETTLED
ON THE DOCUMENT OF DEPLOYS FIRST, by whoever finishes it and by a
disconnect that drops it: where the document holds the act's `request`,
as the last or among the earlier ones, the deploy began; where it does
not, that id is written among `void`, and only then is the record
written.

AN ACT THAT FAILS BEFORE ITS LANDING BEGAN LETS THE RECORD GO: it
writes the record back as it was before the act, with no `act`, and
then fails with its own failure. One that fails once its landing
began leaves its `act` in the record, to be finished.

A RESTORE AND THE DROPPING OF A MERGE WRITE NOTHING AHEAD. They have no
plan and no lines, so no other act could finish them: their `then`
stays the record as it was while they land and remove, and the record
is written as they leave it only once all of that was made. Where the
plane refuses a landing or a removal of theirs, or one fails otherwise,
the act lets the record go as it was, at once, as an act whose landing
never began, and fails with that failure: what was made stays made, the
agent's line in `apart` and a merge that waits stand as they stood, and
the same word is said again.

AN ACT THAT GOES TO A COMMIT brings the clone up to the repository and
makes the plan. Where its caller handed the id of a plan and the plan
made now has another, it fails with exactly `the plan is no longer the
one that was shown: read it again`, and nothing is changed. Only then
are the removals that it was handed allowed. A NAMESPACE THAT WRITES
makes a plan that leaves things, and a landing that the plane refuses is
made again there a package at a time. A NAMESPACE THAT FOLLOWS TAKES A
COMMIT WHOLE OR NOT AT ALL. An agent of the commit that is not fit to
land counts as left there, with its `why`, WHETHER THE PLAN HAS A LINE
FOR IT OR NONE: a package that already runs may be one that its commit's
source has moved from. Where anything is left the act ends with exactly
`<count> left, and a namespace that follows takes a commit whole or not
at all`, each one that is left told, and nothing is changed but
`fetched`, which names the commit that was refused, and for a sync the
last sync's word; and a landing that the plane refuses ends the act
there, with the plane's own words: no removal is made, the act lets the
record go as it was but for `fetched`, as an act whose landing never
began, and for a sync the last sync's word is that it was refused, in
those words. WHAT LANDED BEFORE THE REFUSAL IS SAID, AND IS NOT TAKEN
BACK: a plan that holds packages of the registry is two landings, and
where theirs landed before the plane refused the rest, each of them is
told as landed, and the act's failure, and with it the last sync's
`why`, is the plane's words followed by `; <their ids, joined ", "> of
<the commit's first seven signs> landed before it and run now`. A
LANDING THAT FAILS OTHERWISE IS NO REFUSAL, IN A NAMESPACE THAT WRITES
AS IN ONE THAT FOLLOWS, the store's failure to take a package among it:
the act lets the record go as it was, as an act whose landing
never began, with `fetched` naming the commit in a namespace that
follows, and fails with that failure; and a sync writes no last word for
it, so that no look takes the commit for one that was refused, and it is
tried again. WHAT LANDED BEFORE THE FAILURE IS SAID AS WHAT LANDED
BEFORE A REFUSAL IS: a package may fail to be put again after the
registry's packages of the plan have landed, so the landing's answer
names what landed with its failure too, each of those is told as
landed, and the act's failure is the failure's own words followed by
the same `; <their ids, joined ", "> of <the commit's first seven
signs> landed before it and run now`. Nothing is said to have landed
or not by anything but the landing's own answer. The lines that land
are landed, and the removals follow. An
agent that the plane refused is left as it runs, with the plane's words
as its `why`. IT TELLS WHAT IT DID AS IT DOES IT, a line for each agent:
`landed <agentId>`, `removed <agentId>`, and `left <agentId>: <its why>`
for a line that is left. The record then stands level with the commit,
with `fetched` that commit.

`apart` IS WRITTEN ANEW BY EVERY ACT THAT GOES TO A COMMIT: it is then
the agents that this act left and no other, each with its `why`, with
the level commit it had before the act, which for an agent that was
apart already is the `level` kept there, and with the act's commit as
`offered`. So an agent that an act no longer leaves is apart no more,
whatever became of it. An act that goes to no commit leaves `apart` as
it was.

## The notebooks

A NAMESPACE'S NOTEBOOKS ARE CARRIED WITH ITS AGENTS. Every rule of a
notebook in a repository is `cernanto/git/notebooks`'s: where one lies
in a commit, what a version is, where one stands, the lines of an act,
the bringing and the laying. This agent asks that module, hands it the
folders, and decides nothing of a notebook itself. A notebook is told
by its `name`. In that same collection each workspace data file
has an independent key `file:<path>`. Treat this as its own entry in
status, plans, commits, restores and synchronization. A diff for one
of these entries lists only the path change with no Markdown diff.
Saving or removing a notebook never changes any other path.
For a data path say `file <path>` in place of `notebook <name>`
when telling what was written, removed or left.

THE NOTEBOOKS OF A COMMIT are read from the commit's folder wherever
the facts of that commit are read from it, and kept where its facts
are kept: in a file beside the facts' own, under the facts' own name
with `.notebooks` before its ending `.json`, so the name carries the
reader's mark. Kept ones are read in the folder's place wherever that
file is there, and where it is not the commit's folder is made for
them.

WHERE THE NOTEBOOKS STAND is asked with the namespace's own notebooks,
the level commit's, and the notebooks of the commit that `fetched`
names; an act that goes to a commit asks with that commit's in their
place. With no level commit the level holds none.

THE NOTEBOOKS GO WITH THE LEVEL. Whatever writes the record level with
another commit than the one it was level with first brings the
notebooks to that commit: it reads the namespace's own, has their
standing told against the commit the record was level with and the
commit it goes to, has the lines made, a mirror's for a sync, and has
them made in the namespace from that commit's folder. An act that goes
to a commit does so once its agents' lines were made; whoever finishes
an act that was cut does so before the record becomes that act's
`then`; and the commit of a merge does so for the commit that it made.
It tells each line as it was made, after the agents' own: `wrote
notebook <name>`, `removed notebook <name>`, and `left notebook
<name>: <its why>` for a line that was left and for one that was not
made. A commit that takes the namespace's own notebooks brings
nothing: what it holds of them is what the namespace holds.

NOTEBOOKS HOLD NO ACT UP. A line that is left, and one that was not
made, changes nothing else of an act, in a namespace that follows as
in one that writes: the agents land, the record becomes level, and the
notebook then stands as not committed against the new level commit. So
no notebook is written to `apart` or to `taken`, none is counted among what a namespace that follows leaves,
and a failure of the bringing other than a line that is left fails the
act as a landing that failed otherwise does.

A COMMIT TAKES NOTEBOOKS AS THE NAMESPACE HOLDS THEM. THE CHOSEN
NOTEBOOKS are the ones it was handed, and, where it was handed neither
agents nor notebooks, every notebook that is not committed, beside
every agent that is not committed; where it was handed agents alone it
takes no notebook, and where it was handed notebooks alone no agent. A
chosen notebook that is in both is refused with exactly `<name> is
changed here and in the repository: settle it first`, and one that is
not `not committed` with exactly `<name> is not changed here`, each
with the refusals of the chosen agents and before anything is laid.
The chosen notebooks are laid over the files of the commit before,
after the chosen agents and before the commit is made, and every path
that the laying wrote is among the files that the tree read back must
hold. `nothing to commit` is said only where no agent and no notebook
is chosen. THE COMMIT OF A MERGE TAKES NO NOTEBOOK, whatever it was
handed: what git merged of them stands in it, and a notebook that is
not committed stays so.

WHAT THE FUNCTIONS TAKE AND ANSWER OF THE NOTEBOOKS, beside what each
is said to take and answer below:

- `gitStatus` answers `notebooks` for a namespace that is connected,
  as `notCommitted` and `toPull`, each a list of `name` and `change`,
  and `inBoth`, the names; and its `clean` is true only where no
  notebook is not committed either.
- `gitPlan` answers `notebooks`, the lines that the act would make of
  the notebooks, each `name`, `does`, `change` where it has one and
  `why` where it is left; a mirror's lines for the word `sync`, and
  for a merge the changes from OURS to Git's merged tree. A sync
  plan covers the local revisions that it would replace, including
  missing paths. Apply it using the same observed revisions.
- `gitClone`, `gitPull`, `gitSync` and `gitSwitch` answer `notebooks`,
  the lines of the notebooks, each with `done`, an empty list where
  the level did not move except for an explicit mirror sync. `gitMerge` answers them where it made the
  commit of the merge.
- `gitCommit` takes `notebooks`, the names of the chosen notebooks, as
  its last parameter, and answers `notebooks`, each `name` and
  `change`, the ones that the commit took.
- `gitDiff` takes `notebook`, a notebook's name, as its last
  parameter, and answers `notebooks` beside `diffs`. With a `notebook`
  it answers that notebook alone and no agent; with an `agentId` and
  no `notebook`, no notebook; and with neither, every notebook that a
  status lists as not committed or as in both, beside the agents. For
  each it answers `name`; `change`, `new`, `changed` or `removed` by
  its two sides; `diff`, the difference between the text of
  `notebooks/<name>.md` as the level commit holds it and the
  notebook's text as the namespace holds it, as git prints one, a
  side that holds none being absent; and `files`, the files that the
  two versions hold otherwise, each `path` and `change`. WITH `toPull`
  TRUE the notebooks are the ones that a status lists as to pull or as
  in both, and the second side is the commit that `fetched` names.
  With `commit`, compare the commit against its first parent or an
  empty tree for a root commit. Include changed Markdown and independent
  files, applying the same notebook and agent selectors as above.

`gitNotebookRestore` throws away what was changed here of one
notebook: it brings the notebook back to what the level commit holds.
It takes `name`. Refuse, the first that holds: a notebook that is new
here, which the level commit does not hold, with exactly `<name> was
never the repository's: cernanto notebook rm <name>`, the command
ended as a command in a sentence is; and one that is neither not
committed nor in both, with exactly `<name> is not changed here`. It
writes the notebook as the level commit holds it, from that commit's
folder, over what the namespace holds, and one that was removed here
is written again. It is no act: it writes nothing of the record, and
a namespace that follows takes it as one that writes does. Where the
notebooks agent refuses the write, it fails with the agent's words.
It answers `name`, and what `gitStatus` answers under `status`. A
notebook that was in both then stands as to pull, and the next pull
brings what the repository holds of it.

## A commit

A COMMIT TAKES AGENTS AS THEY RUN, AND IS PUSHED AT ONCE. THE CHOSEN
AGENTS are the ones it was handed, and with none every agent that is
not committed. THE COMMIT BEFORE is the newest commit of the branch,
and the level commit while the repository does not hold the branch
yet; a repository with no commit has none.

ITS STEPS, in this order. The chosen agents are laid, as the plane
holds them, over the files of the commit before. The commit is made
there,
under the record's `name` and `email`; where nothing changed, the act
lets the record go and fails with exactly `nothing to commit`. The
commit is read back, and a file that was laid and that the tree read
back does not hold refuses the commit with exactly `git keeps <path>
out of the commit: <the rule that keeps it out>`, and with exactly
`git keeps <path> out of the commit` where git names no rule. The
tree is judged against the commit before, and a judgement that
refuses is the act's failure, in its words. Then the commit is
pushed, NAMING THE COMMIT THAT THIS ACT FOUND THE BRANCH AT when it
brought the clone up to the repository, or that it found no such
branch there: the push expects the branch where the commit was made on
it, whatever a clone holds by then. A commit that was refused lets the
record go and pushes nothing.

AN UNDECIDED COMMIT IS A NOTE, AND CHANGES NOTHING. Where the push was
never answered, the record takes `undecided`, as `commit`, `branch`,
`expected`, the commit before where there was one, and `since`, and
nothing else of the act is applied; the function fails with exactly
`the push was not answered: <the commit's first seven signs> may
still reach <branch>`. A fetch takes the note away where the branch
holds the commit by now, and so does a commit of this namespace that
lands on that branch.

## A merge

A MERGE TAKES ANOTHER BRANCH INTO THE ONE THE NAMESPACE IS ON. OURS is
the level commit, THEIRS the other branch's newest commit, and THE
SHARED COMMIT the one that git says the two share. It is git's own
merge of the two, made in a folder for it under the record's `name`
and `email`.

ITS PLAN is the plan of an act that goes to THEIRS, made with the
shared commit in the level commit's place. So what only the other
branch changed lands or is removed, as a pull would have it; what
only this branch changed is on no line; and an agent that both
changed is left. A path that git could not merge and that is no
agent's, by the facts of the three commits, refuses the merge and its
plan before anything is changed, with exactly `<the paths, joined ",
"> changed on both branches and are no agent's files: settle them in
the repository itself`.

A PATH THAT GIT COULD NOT MERGE IS SETTLED BY A PERSON'S WORD, AND
NEVER BY THE LAYING ALONE. An agent that owns such a path is one that
a person settles with `ours` or `theirs`, and it is so only where the
plan leaves it as changed here and in the repository. Where the plan
does not, this branch's commit holds a change of that agent that no
package carries, and what runs is neither branch's text of it: laid
as it runs, the agent would write over both. So THE MERGE AND ITS
PLAN ARE REFUSED BEFORE ANYTHING IS CHANGED, with exactly `<the paths
of such agents that git could not merge, joined ", "> changed on both
branches, and this branch's change is in no package: settle them in
the repository itself`.

THE AGENTS OF A MERGE are the agents that its plan leaves as changed
here and in the repository. Every agent that owns a path which git
could not merge is one of them, by the rule before. They are laid
into its commit as they run, each once a person has settled it.

A MERGE IS AN ACT THAT GOES TO THEIRS, AND IT ENDS OTHERWISE THAN A
PULL: the record's `level` and `fetched` stay, and it takes `merging`,
as `branch`, the other branch's name; `commit`, THEIRS; `base`, the
shared commit; `agents`, the agents of the merge; `unsettled`, those
of them that no person has settled yet, which at first is every one
of them; and `landed`,
the ids of the lines that it made. Each agent that its plan left is
written to `apart` with the shared commit as its `level` and THEIRS
as its `offered`. Where nothing is unsettled the merge goes on, in
the same act, to its commit.

WHILE A MERGE WAITS an agent among `unsettled` is in both, whatever
it would show as otherwise, and it leaves `unsettled` when a restore
settles it with `ours` or `theirs`. A pull, a switch, a new branch
and another merge are refused then, with exactly `a merge of <branch>
is being made: settle its agents and commit, or cernanto git merge
--abort`, the command ended as a command in a sentence is.

THE COMMIT OF A MERGE is a commit with two parents, OURS and THEIRS.
It is refused while an agent is unsettled, with exactly `the merge of
<branch> waits for <the ids, joined ", ">: settle each first`. WHAT
GIT MERGED STANDS IN IT. It takes every agent of the merge, each of
which a person settled, and every agent that is not committed and
that a person's own work runs: one that runs another version of it
than THEIRS holds. AN AGENT THAT THE MERGE ITSELF BROUGHT IS NOT
TAKEN, AND SO IS NOT LAID. An agent that is not of the merge and that
runs the version of it which THEIRS holds, or that runs no more where
THEIRS holds none of it, has its files in git's own merge already,
with whatever this branch changed in them: laid as it runs, it would
write THEIRS's files over those, and a change that this branch made
to its source, or to a file that its source names, and that git had
merged, would be gone from the commit. WHETHER IT RUNS THEIRS'S
VERSION is the word that a status rests on: it does where it stands
as `level` with THEIRS read as the level commit. This holds whatever
was handed, and its steps are a commit's, but for these. Its
folder is git's merge of OURS and THEIRS, made again. Where an
agent's files lie is read from OURS, and from THEIRS for an agent
that OURS does not hold. An agent of the merge that does not run is
laid as removed, and one that is not `not committed` as changed. A
path that git could not merge, and that the laying neither wrote nor
took out, refuses the commit with exactly `<path> is in conflict, and
no agent of the merge holds it`. And the tree is judged against OURS,
with THEIRS as the second commit. Where the commit landed, `merging`
goes with the rest that a commit applies, and it tells `merged
<branch> into <the namespace's branch>`.

## The functions

`gitLsRemote` answers the branches of a repository that the namespace
is not connected to yet, so that a person chooses one before a clone.
It takes the `address`; the `namespace`; an optional `provider`; and
`attended`, each as `gitClone` takes it. It reads, and writes no
record. Refuse a namespace that has a record: `<namespace> is
connected to <the repository's place>: cernanto git branch`, the
command ended as a command in a sentence is. With `attended` true it
first signs in, as a namespace that commits, so a login that the
repository asks for is asked of the person who is there and kept as
the namespace's own, which a clone then finds. Then it asks the
repository itself for its branches. It answers `place`, the
repository's place; `asksLogin`, true where the repository asks for a
login that nobody was there to give, and absent otherwise;
`branches`, each `name` and `commit`, a list that is always answered
and is empty where the repository asks for a login or holds no
commit; and `branch`, the one that the repository says is its own,
absent where it says none.

`gitClone` connects the namespace to a repository and deploys what the
namespace does not hold. It takes the `address`; the `namespace`; an
optional `branch`; `follow`, true for a namespace that never writes
the repository; an optional `provider`; and `attended`, true when a
person is there to answer a login's ask. Refuse a namespace that has a
record: `<namespace> is connected to <the repository's place>:
cernanto git remote remove`, the command ended as a command in a
sentence is. It signs in, the namespace committing where it does not
follow; draws the connection's id; makes the clone; and takes the
branch: the one named, else the one the repository says is its own,
else `main`. A branch that was named and that a repository with
commits does not hold is refused: `<the repository's place> has no
branch <branch>`. It writes the record where none stands, so of two
clones of one namespace made at once one goes on and the other is
refused as connected. THE NAMESPACE IS CONNECTED FROM THAT WRITE ON,
whatever comes after; a clone that fails before it discards what it
kept of the connection. A REPOSITORY WITH NO COMMIT brings nothing:
the record has no `level`, and the function tells `an empty
repository: nothing to deploy`. Otherwise it then makes the act of a
pull, with no level commit and no removal, and where that act fails
the function fails with exactly `connected, and nothing deployed: <the
act's failure>`. It answers `connection`, and what `gitStatus` answers
under `status`.

INITIAL INTERFACE PROVIDERS. Only a clone into a namespace that
held no agents before its first landing takes initial providers.
After the successful first pull, read the root `cernanto.json` of
the exact commit reached, from a temporary folder of that commit.
Always release the folder. Read only a regular file, never follow a
link. A missing marker or an absent `defaultImplementors` member
needs no action. Refuse unreadable or malformed markers and a present
member that is not a map of local agent ids. Never read settings from
any other file.

For a present map, initialize the interface providers through
cernanto/config-defaults in that namespace. Tell how many were
added and how many already stood. On a failure of this step, including
a malformed marker, fail the clone call with an error beginning
`the clone landed but initial providers could not be set: ` followed
by the reason. A log line alone cannot tell the caller it failed.
Do not undo the successful landing or report that nothing deployed.
Never apply the map on a later pull, restore, switch, merge or sync.
Do not take it on a clone into an occupied namespace, even if some
interfaces have no provider. The marker belongs to the repository,
never write the namespace's own settings back to it.

`gitRemote` answers the connection: `connected`, false with nothing
else where the namespace has no record; and from the record
`connection`, `address`, `place`, the repository's place, `writes`,
`provider`, `branch`, `stands`, `level`, `name` and `email`, each
where it has one; and `login`, the login as a person reads it. It
answers `sync` too, as `policy`, which is `none`
where none was set, `interval` and `allowEmpty`, and for a connection
that is kept in sync `webhook`, the address that a provider posts
to: the address of the agent
`cernanto/git/sync` of the namespace `cernanto`, with `?hook=` and
the record's `hook` after it.

`gitRemoteSet` sets what the namespace's commits carry, `name` and
`email`, and how it is kept in sync, `sync`, as `policy`, `interval`
and `allowEmpty`, each where it is handed, as an act, and answers the
connection as `gitRemote` does. Refuse: a policy that is neither
word, with exactly `a sync policy is automated or none, not
"<policy>"`; `automated` in a namespace that writes, with exactly
`<namespace> writes its repository, and only a namespace that follows
is kept in sync`; `automated` in a namespace that stands, with
exactly `<namespace> stands at <the tag, or the commit's first seven
signs>: a namespace is kept in sync with a branch`; and an interval
that is neither 0 nor 60 at the least, with exactly `a look is made
every 60 seconds at the least, or never, with 0`. Setting the policy
to `automated` draws a new `hook` and counts one wake, so the
namespace is looked at once the act has let the record go. AN
`interval` THAT IS HANDED STARTS THE TIMER ANEW: it takes `next` out of
the looks of the connection, so no look is due by a time that the
interval before had set.

`gitRemoteLogin` signs in anew, under the `provider` word that it was
handed or else the record's own, with `attended` as `gitClone` takes
it. Where the word is another than the record's, the login of the
provider before is forgotten once the new one was taken, and the
record takes the new word, as an act. It answers the connection as
`gitRemote` does.

`gitRemoteRemove` disconnects. It takes the `connection`, the id that
its caller was shown, and refuses another than the record's:
`<namespace> is connected otherwise by now: read it again`. It waits for
nothing: an act being made refuses it as it refuses any act, and an act
that was cut is dropped, what it landed left as it runs. IT TAKES THE
RECORD BEFORE IT FORGETS ANYTHING: it writes itself into the record as
an act does, with the word `disconnect` and with the record as it
stands, the act that was cut taken out, as its `then`, in one write that
lands only where the record is still the text that it read; and it goes
on only where that write landed, so no act that began in between is left
with no login. Then it has the namespace's login forgotten. WHERE THE
LOGIN COULD NOT BE FORGOTTEN, THE DISCONNECT LETS THE RECORD GO AS IT
WAS, AT ONCE, and fails with that failure: it writes the record back
with no `act`, in a write that lands only while the record's act is
still its own, so the namespace stays connected, nothing holds its
record, and the disconnect is said again. Else it removes the
record, in a write that lands only while the record's act is still its
own, discards what is kept of the connection, removes the looks of that
connection, and answers `disconnected` true. Every agent goes on
running. A disconnect that was cut leaves the namespace connected, its
login perhaps forgotten: it is said again.

`gitFetch` asks the repository what is new, as an act: it brings the
clone up to the repository, writes `fetched`, and takes an
`undecided` note away where the branch holds its commit by now. It
answers what `gitStatus` answers.

`gitStatus` answers where the namespace stands against the commit
that `fetched` names, and asks the repository nothing: `connected`;
`place`; `branch` or `stands`; `writes`; `level`, as `commit`,
`subject`, `author` and `date`; `fetched`; `clean`, true when no
agent is not committed and none is apart; `ready` and `starting`;
`notCommitted`, `toPull`, `inBoth`, `hidden` and `notFit`; `apart`;
`undecided`, as `commit`, `branch` and `since`; `merging`, a merge
that waits, as `branch`, `commit` and `unsettled`; `deploying`, the
deploys from source that have not ended here and are not forgotten,
each `id`, `agents` and `began`; `lastDeploy`, the id of the last
deploy from source of the namespace, where there was one; and `act`,
the act being made or cut, as `what`, `since` and `until`. Of a connection
that is kept in sync it answers `sync` too: `policy`; `interval`;
`status`, `Synced` when the namespace is level with the commit that
`fetched` names, clean, and its last sync was not refused, and else
`OutOfSync`; `why`, the words of a last sync that was refused;
`heard`; and `refused`, the look that was refused, as `at` and
`why`. With
`allNamespaces` true it answers `statuses`, one such answer for each
namespace of the plane that has a record, sorted by name, each with
its `namespace`.

`gitPlan` answers what an act would do, and of its own it changes
nothing but `fetched`. It takes `act`, the act's word, `pull` when
absent, `switch` with `to` as `gitSwitch` takes it, or `merge` with `to`
as the other branch. AS AN ACT OF ITS OWN it brings the clone up to the
repository and writes `fetched`, and it makes no look as it lets the
record go; the plan is made after that, with nothing held. AS EVERY ACT
IT FIRST FINISHES AN ACT THAT WAS CUT, which lands and removes what that
act had still to make: the one thing a plan may change of what runs,
which its contract says. It answers `plan`, the plan's id; `connection`;
`commit`, the commit the act goes to; `from`, the level commit;
`shared`, for a merge the shared commit; and `lines`. With the word
`sync` the plan is a mirror's, and it is refused for a namespace that
writes and for one that stands, as the sync refuses each. The plan of a
merge is refused as the merge is. Refuse any other word: `"<act>" has no
plan: pull, switch, sync or merge`; `switch` with no `to`: `switch names
a branch, tag or commit`; and `merge` with no `to`: `merge names a
branch`.

`gitPull` makes the namespace level with the commit it goes to, as an
act that goes to a commit. It takes an optional `plan`, the id of the
plan that its caller was shown, and `removals`, the ids of the
removals that were allowed. It answers `commit`; `lines`, each with
`done`, true where it was made; and what `gitStatus` answers under
`status`. A branch that holds no commit, and a namespace that is
level and clean, change nothing.

`gitSync` makes a namespace that follows a mirror of the commit it goes
to, as an act that goes to a commit, with a mirror's plan: what changed
in the repository lands, what left it is removed with no removal to
allow, and what was changed here by hand is brought back. THE AGENTS OF
`taken` THAT IT TAKES are the ones whose word still holds: an agent that
the sync's commit and the commit that was named with the word hold the
same. One whose word holds no more is left, as any agent that runs here
and was never the repository's, and the plan of a sync is made the same
way. It takes `plan` as a pull does. Refuse a namespace that writes,
with exactly `<namespace> writes its repository, and only a namespace
that follows is synced`; and one that stands, with exactly `<namespace>
stands at <the tag, or the commit's first seven signs>: a sync follows a
branch`. A plan that leaves an agent which runs here and was never the
repository's ends the sync with exactly `<agentId> runs here and was
never the repository's, and <the commit's first seven signs> brings
another: cernanto git restore <agentId> --theirs`, the command ended as
a command in a sentence is; any other plan that leaves something ends it
as it ends every act of a namespace that follows. A SYNC WHOSE COMMIT
HOLDS NO AGENT, AND WHOSE PLAN WOULD REMOVE ONE, is refused, unless
`allowEmpty`, with exactly `the sync would leave <namespace> with no
agent of the repository: cernanto git remote set --allow-empty`, the
command ended the same way: what counts is what the namespace would run
of the repository after it, whatever was removed here by hand before it.
EACH REFUSAL OF A SYNC WRITES `fetched` TOO: the record that a refused
sync lets go carries `fetched` as the commit that it refused, with the
moment, beside the last sync's word, in each of its four refusals: a
plan that leaves something, an agent that was never the repository's, a
sync that would leave no agent, and a landing that the plane refused. So
a status after any of them names that commit as the one to go to, with
what it would land and remove. THE LAST SYNC IS WRITTEN BY THE ACT
ITSELF, whether the sync was made or refused, as `sync.last`: a sync
that was made writes it with the record it ends with, and one that was
refused writes it with the record it lets go. Nothing writes it with no
act held, so it is always the word of the act that last held the record.
A sync that ended either way answers every wake that it read before it
began. A line of an agent that is brought back has the `change` `back`,
in the plan of a sync as in its answer. It answers what a pull answers,
and `back`, the ids of the agents it brought back.

`gitSwitch` makes the namespace level with another branch's newest
commit, or with a tag or a commit, as an act that goes to a commit.
It takes `to`, the name that was said, and `plan` and `removals` as a
pull takes them. Where the repository holds no branch, tag or commit
of that name, refuse with exactly `<the repository's place> has no
branch, tag or commit <to>`. The record then stands on what was
named: for a branch its `branch`, with no `stands`; for a tag or a
commit no `branch`, and `stands` with the commit and, for a tag, its
name; and `fetched` is that commit. A NAMESPACE THAT STANDS IS LEVEL
WITH ONE COMMIT UNTIL IT IS SWITCHED AGAIN: a fetch leaves its
`fetched` there, and a pull finds nothing new. A switch to a tag or a
commit of a namespace that is kept in sync sets its policy to `none`,
and tells `no longer kept in sync: it stands at <the tag, or the
commit's first seven signs>`. It answers what a pull answers.

`gitCommit` commits agents as they run and pushes the commit, as an
act. It takes `message`; `agents`, the ids of the chosen; and `prune`
and `replace`, the laying's two ways. Refuse,
the first that holds: a namespace that follows, with exactly
`<namespace> follows its repository and commits nothing`; a namespace
that stands, with exactly `<namespace> stands at <the tag, or the
commit's first seven signs> and is on no branch: switch to a branch
first`; a record with no `name` or no `email`, with exactly `set what
the commits carry first: cernanto git remote set --name NAME --email
EMAIL`, the two words in capitals written as they are; and a message
that is empty, with exactly `a commit needs a message`. It brings the
clone up to the repository. Where the repository holds the branch and
its newest commit is another than the level commit, it fails with
exactly `the repository moved: cernanto git pull`. A chosen agent
that is in both is refused with exactly `<agentId> is changed here
and in the repository: settle it first`, and one that is not `not
committed` with exactly `<agentId> is not changed here`; with none
handed and none not committed it fails with exactly `nothing to
commit`. A command in one of these sentences is ended as a command in
a sentence is. Where the commit landed, the record is level with it,
`fetched` is that commit, the chosen agents are apart no more, an
`undecided` note of that branch goes, and the clone is brought up to
the repository. It tells `committed <the commit's first seven signs>,
pushed to <branch>`, and for each agent of a tree that is not whole
`not whole: <agentId> is not fit to land`. It answers `commit`;
`branch`; `agents`, each `agentId` and `change`; `whole`; `notWhole`;
`kept`; `pullRequest`, the address that the push answered, where it
answered one; `merged`, the branch that the commit of a merge took;
and what `gitStatus` answers under `status`.

`gitMerge` takes another branch into the one the namespace is on, as
an act. It takes `branch`, the other branch; `plan` and `removals` as
a pull takes them; `message`, for a commit that it makes itself,
`Merge branch '<branch>' into <the namespace's branch>` when absent;
and `abort`. Refuse, the first that holds: a namespace that follows
and one that stands, each as a commit refuses it; a record with no
`name` or no `email`, as a commit refuses it; the namespace's own
branch, with exactly `<namespace> is on <branch> already`; and a
namespace that is not clean, with exactly `<namespace> is not clean:
commit what was changed here and settle what is apart first`. Once
the clone was brought up to the repository, refuse a branch that the
repository does not hold as `gitClone` refuses one, and a repository
that moved as a commit refuses it. Where OURS holds THEIRS already it
changes nothing and tells `<branch> is in <the namespace's branch>
already: nothing to merge`. It answers `branch`; `commit`, THEIRS;
`lines`, each with `done`; `unsettled`; `merged`, the commit of the
merge, where it was made; `pullRequest`, as a commit answers it; and
what `gitStatus` answers under `status`.

WITH `abort` it drops a merge that waits, as an act, and takes
nothing else: every agent among `landed` and `agents` that is not
committed is brought back to the level commit's version, as a restore
with `discard` brings one back, and one that is new here is removed
under the life that the plane's listing holds; `merging` goes, and
the lines that the merge wrote leave `apart`. With no merge waiting
it is refused with exactly `no merge is being made`. It answers
`aborted` true and what `gitStatus` answers under `status`.

`gitBranch` puts the namespace on a new branch, which the repository
holds from the first commit that is pushed to it. It takes `name`.
Refuse a namespace that follows as a commit refuses it; a name that
git takes for no branch, with exactly `"<name>" is no name of a
branch`; and, once the clone was brought up to the repository, a
branch that the repository holds, with exactly `<the repository's
place> has a branch <name>: cernanto git switch <name>`, the command
ended as a command in a sentence is. As an act it writes `branch` as
the name, with no `stands`, and `fetched` as the level commit.
Nothing is deployed and nothing is pushed. It answers `branch`;
`from`, the branch it left, or the tag or the commit it stood at; and
`commit`, the level commit, where there is one.

`gitRestore` brings one agent to another version, or settles one that
an act left apart. It takes `agentId`; `way`, one of `source`,
`discard`, `ours`, `theirs` and `merge`; and `commit`, which `source`,
`ours` and `theirs` need. Refuse a way that is none of the five with
exactly `"<way>" is no way of a restore: source, discard, ours,
theirs or merge`, and one of the three with no commit with exactly
`<way> names a commit`. In a namespace that follows only `discard`
and `theirs` are taken, and any other way is refused as a commit is
refused there. `theirs` there is of an agent that runs here and was
never the repository's, and that the commit named, which is the
commit that `fetched` names, brings: it says that the id is the
repository's to take, writes it to `taken` with that commit, as an
act, and lands nothing; the next sync takes the agent with all that
the commit brings. THE WORD IS OF THAT COMMIT'S VERSION OF THE AGENT:
a later commit that holds the agent otherwise asks for the word
again. Another commit than the fetched one is refused
with exactly `the repository moved on for <agentId>: it holds <the
fetched commit's first seven signs> now`.

- `source` deploys what an earlier commit held, as an act. Its commit
  is read as a switch reads the name it is handed. Refuse an agent
  that is not committed or in both, with exactly `<agentId> is changed
  here: commit it or discard the change first`; an agent that the
  commit does not hold, with exactly `<the commit's first seven signs>
  holds no agent <agentId>`; and one that is not fit there, with
  exactly `<agentId> is not fit to land in <the commit's first seven
  signs>: <its why>`. It lands that commit's package of the agent, in
  a landing of the one. The record's level stays, so the agent then
  shows as changed here.
- `discard` throws away a change that was made here, as an act: the
  level commit's version of the agent is landed over what runs, and
  an agent that was removed here is landed again. Refuse an agent
  that is new here with exactly `<agentId> was never the
  repository's: cernanto delete <agentId>`, the command ended as a
  command in a sentence is, and any other agent that is not `changed
  here` or `removed here` with exactly `<agentId> is not changed
  here`.
- `ours` and `theirs` settle an agent that is in both and apart, an
  agent that a merge has not settled among them. `theirs` TAKES NO
  VERSION THAT IS NOT FIT TO LAND, AND THAT IS ASKED FIRST: an agent
  that has a line in `apart`, and that the line's `offered` commit
  holds not fit to land, is refused before anything else is judged
  of it, as `source` refuses such an agent, with exactly `<agentId>
  is not fit to land in <the offered commit's first seven signs>:
  <its why>`; it stays apart, and nothing is settled. A package that
  happens to be the one that runs makes nothing taken: a commit
  whose source has moved from its package holds that package still.
  A `theirs` THAT WAS CARRIED OUT AND NEVER WRITTEN DOWN IS SAID
  AGAIN, AND ENDS SO: an agent that has a line in `apart`, whose
  `offered` commit holds it fit to land, and that already runs that
  commit's version of it, or that no longer runs where that commit
  holds none of it, is settled by `theirs` with nothing landed,
  whatever it shows as by then: the `commit` is held to the line's
  `offered` as below, and the agent leaves `apart`, and `unsettled`
  where a merge waits for it. WHETHER AN AGENT RUNS A COMMIT'S
  VERSION OF IT IS THE WORD THAT A STATUS RESTS ON, and no
  comparison of two digests that is made here: it does where it
  stands as `level` with that commit read as the level commit, so an
  agent of the registry is known by its package's own file as a
  status knows it. Else refuse an agent that
  is in both and that no act has left apart yet, with exactly
  `<agentId> is settled once a pull has left it: cernanto git pull`,
  the command ended as a command in a sentence is; and any other agent
  that is not in both, with exactly `<agentId> is not changed here and
  in the repository`. The `commit` is the one that the
  agent's line in `apart` names as `offered`, whole or shortened;
  another is refused with exactly `the repository moved on for
  <agentId>: it holds <offered's first seven signs> now`. `ours` lets
  what runs stand: as an act the agent leaves `apart`, so it shows as
  changed here and the next commit takes it. `theirs` lands the
  offered commit's version of the agent over what runs, as an act,
  and the agent leaves `apart`; where that commit holds none of it
  the agent is removed, under the life that the plane's listing
  holds; and where it holds it not fit, the way is refused as
  `source` refuses such an agent.
- `merge` merges the agent's text three ways and changes nothing: it
  writes no record and lands nothing. The three texts are BASE, the
  source as the agent's own level commit holds it, which is the
  `level` of its line in `apart` and else the record's; HERE, the
  source of the package that runs; and REPOSITORY, the source as the
  fetched commit holds it, and for an agent that a merge has not
  settled as the merge's commit holds it. The same is done for each
  granted file that one of the three packages carries. It answers
  `merged`, as `source`, the merged text, and `files`, each `path`, as
  a package carries it, with its `text`, or with `binary` true and no
  text where git merges none; and `conflicts`, the sum of the places
  that could not be merged.

Every way but `merge` answers `agentId`, `way`, and what `gitStatus`
answers under `status`.

`woken` counts a wake of the connection that a webhook's address names.
It takes `word`, which the contract marks as a secret, and counts one
wake more on the looks of the connection whose `sync.hook` it is. A
word that no connection holds counts nothing. It answers `counted`.

`look` looks at every connection that is kept in sync and is due, and
answers `next`, the earliest moment at which a look is due, absent where
no connection is kept in sync with a timer. A connection is due when a
wake of it is not answered, or, where it has a timer, when its `next`
has come. WITH THE INTERVAL 0 IT HAS NO TIMER: a `next` that an interval
before had left counts for nothing, and only a wake makes it due. A
connection with a timer that was never looked at is due at a moment
drawn at random within its interval from now. A namespace that the plane
does not have is passed over. FOR EACH DUE CONNECTION IT FIRST CLAIMS
THE LOOK: it writes `look`, with the count of wakes it read and its
moment, and `next`, the moment one interval on, or one `wait` on where
looks were refused, in one write that lands only where the looks are
still the text that was read. A connection whose `look` is not past its
moment, and is for a count no lower than the one read, is passed over,
and so is one whose write did not land. Then the repository is asked for
the commit of the branch, as by one that holds nothing, since a look is
no act. WHERE THE ANSWER IS THAT THE LOGIN RAN OUT AND IS RENEWED UNDER
THE HOLD OF THE RECORD, the look takes the record as an act does, asks
again as one that holds it, and lets the record go as it was, making no
look for that; where another act holds the record, the look has failed
for now. Where the branch is at another commit than the namespace's
level, and not at the commit of a last sync that was refused under the
policy that stands and has no `again`, it makes the sync, AS THE LOOK
ASKED IT: the sync is made only where the record, as the sync's own act
holds it, still has the connection and the branch that the look asked
the repository about and is still kept in sync by the policy
`automated`. Where it is otherwise by then, the act lets the record go
as it is and makes nothing, and the look has ended. AND IT IS MADE
ONLY WHERE THE NAMESPACE IS STILL BEHIND, judged once more by that
act: where the commit that it finds the branch at, once it holds the
record and has brought the clone up, is the commit that the record is
level with by then, or the commit of a last sync that was refused
under the policy that stands and has no `again`, the act lets the
record go as it is and makes nothing, and the look has ended. The
namespace was brought there since the look asked, by a sync of a
person's own, and a change that a person made in it after that is no
look's to take back: only the next commit does, or a sync that a
person asks for. Where another act
holds the record, the wake is left as it stands. A look that the
repository answered writes `heard`, takes `wait` and `refused` away,
and, where no sync was owed or the sync ended, writes `answered` as the
count it read. A look that the repository refused, or that failed,
writes `refused` and doubles `wait`, from the interval to an hour at the
most. A LOOK THAT FAILED IS NOT MADE AGAIN FOR THE SAME WAKES BEFORE
ITS WAIT IS OVER. It writes into `refused`, beside `at` and `why`, the
count of wakes that it was made for, as `wakes`, and the moment that
its doubled wait ends, as `until`, with the interval 0 as with a
timer. While that moment lies ahead, a connection whose wakes are no
more than that count is not due, although a wake of it is not
answered, and that moment is when it is next due: the wake that
failed waits out its wait, and only a wake that came since is looked
at at once. So one wake that the repository does not answer makes
one request of it at each wait's end, however often `look` is asked.
A LOOK WRITES AT ITS END ONLY OVER WHAT IS ITS OWN. A look for a later
wake may have been claimed, and may have failed, while an earlier one
was still on its way, so the earlier one's end is held to the count
of wakes that it claimed with: it takes `look` away only where `look`
still names that count; a look that the repository answered takes
`wait` and `refused` away only where `refused` is of a count no
higher than its own, and a look that failed writes `refused` and
`wait` only where none of a higher count stands; and `answered` only
ever grows. So a look that comes back late, with an answer or with a
failure, leaves the wait of a later look that failed as it stands.

`gitDeploy` deploys agents from the source that the namespace's
commit holds: the plane's ordinary compile and deploy, the one act
here that compiles. It takes `request`, what its caller was shown:
`id`, an id that the caller drew for this deploy; `saw`, the id of
the last deploy from source that the caller read, absent where it
read none; `connection`; and `commit`, the commit whose sources it
was shown. It takes too `agents`, the ids to compile, and with none
every agent of that commit that is not fit to land; `again`, true to
begin where the last one has not ended here; and `forget`, the id of
a deploy whose end a person no longer waits for.

With `forget` it changes that one line and nothing else: an earlier
one is taken out, and the last one is marked `forgotten`; an id that
the document does not hold is refused with exactly `no deploy from
source <id> is waited for`. It answers the document. With neither
`forget` nor a `request` it is refused with exactly `a deploy from
source names what it was shown`.

Else refuse a namespace that follows, with exactly `<namespace> follows
its repository, and what runs there was compiled elsewhere`. ITS
ADMISSION IS AN ACT, AND ITS COMPILE IS NOT. As an act it holds the
request to what it was shown: another connection than the record's, or
another commit than the record's `level`, is refused with exactly `the
namespace moved since this was shown: read it again`. ITS AGENTS ARE
SETTLED BEFORE ANY OF THEM IS JUDGED: the ids it was handed, and with
none every agent of that commit that is not fit to land; with none
handed and every agent of the commit fit, the deploy is refused with
exactly `every agent of <the commit's first seven signs> is fit to land:
nothing to deploy from source`. THEN EACH OF ITS AGENTS, HANDED OR NOT,
is refused, the first that holds: one that is changed here, with exactly
`<agentId> is changed here: commit it or discard the change first`; one
that the commit does not hold, with exactly `<the commit's first seven
signs> holds no agent <agentId>`; and one that has no source there, with
exactly `<agentId> has no source in <the commit's first seven signs>`.
Then it reads the document of deploys. Where it holds the request's own
`id`, as the last or among the earlier ones, the deploy began already:
it begins nothing, and answers the document. Where the last is another
than `saw`, it is refused with exactly `the last deploy from source is
not the one that was shown: read it again`. Where the last has not ended
here and is not forgotten, it is refused without `again`, with exactly
`a deploy from source began at <began, as an ISO date and time> and has
not ended here; its compiles may still land: cernanto git deploy
--again`, the command ended as a command in a sentence is; and with
`again` that one joins `earlier`. It writes the request as `last`, with
its agents, the commit and `began`, unless the document holds the
request's `id` among `void`: an admission that was cut and settled
writes nothing, at any attempt of that write, and fails with exactly
`the deploy from source was cut before it began: say it again`. Then the
act lets the record go. Only then is the compile asked for, from that
commit's folder, with the request's `id` as the id of the compile, and
the call waits for its answer. WHEN THE ANSWER COMES BACK it writes the
end: where the request is still `last`, its `ended` and `how`; where it
is among `earlier`, that line is taken out. A refusal of the compiler is
such an end, with its words as the `how` of every agent. Each write of
the document lands only where it is still the text that was read, and is
made again on what it then holds, by what it then says of the request.
AN AGENT WHOSE COMPILE ENDED WELL, in the compiler's word `compiled` or
`current`, IS LEVEL WITH THE COMMIT IT WAS COMPILED FROM, IN THE RECORD
THAT ASKED FOR IT. As an act of its own, and judged under that act's
hold, the agent leaves `apart` where the record still has the request's
connection and is still level with the request's commit; so it shows as
changed here. In a record that moved since, by either of the two,
nothing is changed. AND IT LEAVES BY THE LINE THAT THE ADMISSION SAW:
the admission keeps, for each of its agents, the `offered` of the line
that `apart` held for it then, and only a line with that `offered`
leaves. A line that an act wrote since, a pull's or a merge's, is
another line and stays; an agent that had no line then has none to
leave; and an agent that a merge which waits holds among `unsettled`
keeps its line, whatever it is. Where another act holds the record it
stays apart, and the deploy says so in what it tells. It answers
`deploy`, the request's id; `agents`, each `agentId`, `ended` and `why`;
and what `gitStatus` answers under `status`.

`gitBranches` answers the repository's branches and tags as the clone
holds them, with `branch`, the one the namespace is on, and asks the
repository nothing.

`gitLog` answers a page of the history as the clone holds it, and
asks the repository nothing. It takes an optional `agentId`, for the
commits that changed one agent; `all`, true for every branch and tag
in the place of the namespace's own branch; `from`, the ids that an
earlier page answered under that name; `skip`, how many commits the
pages before this one held; and `graph`, true for git's own drawing
beside the list. A first page starts at the commit the namespace goes
to. For one agent the page keeps the commits that changed its source,
its package or a file its source names, by the paths that the facts
of the fetched commit name for it, else those of the level commit; an
agent that neither holds is refused with exactly `no agent
"<agentId>" in the repository`. To each commit it adds `namespaces`,
the names of the namespaces that are at it: every record of this
agent's whose namespace the plane lists and whose `level` is that
commit, sorted.

`gitDiff` answers what was changed here, as git prints a diff, and
asks the repository nothing. It takes an optional `agentId`, and with
none every agent that a status lists as not committed or as in both:
an agent that is in both was changed here too, and its change is
shown as long as it waits to be settled, after the pull that left it
as before. For each it answers the difference between the source as
THE COMMIT THAT THE AGENT IS LEVEL WITH holds it, which for an agent
that is apart is the `level` of its line there and else the level
commit, and the source of the package that runs. The path is the
source's path in that commit, and for an agent that it holds none of
`<agentId>.cern.md`. A side with no source is absent: the first for
an agent that is new here, the second for one that runs no more. It
answers `diffs`, each `agentId`; `change`, as a status has it for an
agent that is not committed, and for one that is in both `new`,
`changed` or `removed` by those two sides; `diff`; and `files`, the
granted files that the package which runs carries otherwise than the
package of that commit, each `path`, as a package carries it, and
`change`, which is `changed`, `new` or `removed`. An agent that is
named and is neither not committed nor in both answers an empty
`diff` and no file.

WITH `toPull` TRUE IT ANSWERS WHAT WAITS TO BE PULLED INSTEAD, the
other side of the same comparison, and still asks the repository
nothing. It takes the same `agentId`, and with none every agent that a
status lists as to pull or as in both. For each it answers the
difference between the agent's source as the commit that it is level
with holds it, which for an agent that is apart is the `level` of its
line there and else the level commit, and its source as THE COMMIT
THAT IT WOULD BE TAKEN TO holds it. For an agent that is to pull that
is the commit which `fetched` names, the one the next pull goes to,
whatever an earlier pull offered and left: an agent whose removal was
left, and that the repository has brought back since, is shown as the
next pull will take it, and never as the removal that was left. For
an agent that is in both and apart it is the `offered` of its line,
the version that `ours` and `theirs` settle against, and for one that
is in both and not apart yet the fetched commit. The path is the
source's path in that commit, and its path in the level one for an
agent that it holds no more. A side with no source is absent: the
first for an agent that the repository brings new, the second for one
that it took out. `change` is `new`, `changed` or `removed` by those
two sides. `files` ARE TOLD BY THE TWO COMMITS' OWN TREES, AND NEVER
BY THEIR PACKAGES: each file that the agent's source names in one of
the two commits and that the other holds with other bytes, or holds
none of, by the facts of the two, told under the path that a package
carries it under. A commit that changed a granted file and compiled
nothing holds the same package as the commit before, and still
answers that file. An agent that is
named and is neither to pull nor in both answers an empty `diff` and
no file.

WITH `commit` IT ANSWERS WHAT ONE COMMIT CHANGED, as the clone holds
it, and asks the repository nothing. The name is read as a switch
reads the one it is handed, a branch, a tag or a commit, and one that
the clone holds no commit for is refused as a switch refuses it. THE
COMMIT BEFORE is the first of the commits that it was made on. For
each agent that the two commits hold otherwise, or that one of the two
alone holds, it answers the difference between the agent's source as
the commit before holds it and as the commit holds it, with the path,
the absent side, `change` and `files` told by those two sides as they
are for what waits to be pulled. A commit that was made on none
answers every agent of it as new. With `agentId` it answers that agent
alone, with an empty `diff` and no file where the commit did not
change it. `toPull` and `commit` together are refused with exactly `a
diff is of what waits to be pulled or of one commit: say one`.

A DIFF COSTS WHAT IT ANSWERS, AND NOT WHAT THE COMMITS HOLD. The facts
of a commit are read once in a call, however many agents are told
from them. Which agents two commits hold otherwise is asked once for
the two commits, in one answer; and where `agentId` names one agent,
that agent alone is compared, and no other agent of the commits is
looked at.

## Tests

Uses: cernanto/controller, cernanto/notebooks, npm:fs-extra, npm:simple-git

The tests make their repositories themselves. Each is a bare
repository in a folder that the tests make with the granted file
package, under a name of their own that the path module resolves to a
whole path, removed when the tests end, and named to this agent by
that path. They commit to it from a scratch clone beside it with the
granted git package, which runs the machine's `git`, under a name and
an email of their own and with `commit.gpgsign` false, and push to
its branch `main`. Each test makes a namespace of its own on the
plane, of a name of its own making that begins `git-test-`, and
removes every notebook that it saved there, its connection and that
namespace when it ends. Every clone
names the branch `main`. They land nothing: a landing is proven by
the plane's own tier. They prove:

- A status of a namespace that was never connected answers
  `connected` false.
- A clone of a repository with no commit connects and leaves no
  `level`; `gitRemote` then answers the path as its `place`, `none` as
  its `provider`, and a `login` whose `way` is `none`.
- A second clone of the connected namespace is refused, in words that
  name the repository's place.
- `gitLsRemote` of the address of a repository whose `main` holds a
  commit, in a namespace that was never connected, answers that one
  branch with its commit, `main` as `branch`, the path as `place`
  and no `asksLogin`; and in a connected namespace it is refused, in
  words that name the repository's place.
- The address `https://dana:secret@example.com/desk.git` is refused,
  and so is the address `desk.git`; a namespace that the plane does
  not have is refused in words that name it, and the namespace
  `cernanto` in its exact words.
- After two commits of a repository whose one source,
  `probe/notes.cern.md`, names the file `notes/team.md` on its `Uses:`
  line, the second of which changed that file alone, `gitDiff` with
  the second commit as `commit` answers the one agent `probe/notes`
  as `changed`, with an empty `diff` and with the path
  `files/team.md` among `files` as `changed`.
- `gitRemoteSet` keeps a name and an email, which `gitRemote` then
  answers.
- After a commit that holds the one file `probe/hello.cern.md`, a
  source of two sentences, was pushed to the repository: `gitFetch`
  answers `fetched` with that commit and no `level`; `gitStatus` lists
  `probe/hello` under `notFit` with the `why` `no package beside its
  source`; `gitPlan` answers one line that leaves it with that `why`;
  and `gitPull` leaves it, answers that line with `done` false, and a
  status then names it in `apart`. `gitBranches` then answers `main`
  as the `branch` and one branch, `main`, at that commit; `gitLog`
  answers one commit, that one, with no parents, the branch `main`
  and the test's namespace among its `namespaces`, the commit as its
  `from` and no `next`; `gitLog` with `graph` answers a `drawing` of
  one line that carries the commit; and `gitDiff` answers no diff.
  After the same commit was pushed to a second branch, `next`:
  `gitPlan` with `switch` and `next` answers that commit; `gitSwitch`
  to `next` leaves `gitRemote` answering `next` as its `branch`;
  `gitSwitch` to the commit's own id leaves it answering no `branch`
  and `stands` with that commit, and a pull then answers the same
  commit; and `gitSwitch` to `nowhere` is refused in its exact words.
- `gitBranch` with the name `a..b` is refused in its exact words, and
  with the name of a branch that the repository holds in words that
  name it. `gitBranch` with a new name leaves `gitRemote` answering
  that name as its `branch`, and a fetch then leaves the level commit
  where it was.
- `gitCommit` is refused in its exact words: with an empty message;
  while no name and email are set; in a namespace that follows; in a
  namespace that stands at a commit; and, with a name and an email
  set and nothing changed here, with `nothing to commit`.
- `gitRestore` is refused in its exact words: with the way `back`;
  with the way `source` and no commit; with the way `ours` and a
  commit for an agent that is not in both; with the way `discard` for
  an agent that is not changed here; and, in a namespace that
  follows, with the way `ours`.
- A clone of that repository with `follow` true, into a second
  namespace, fails with exactly `connected, and nothing deployed: 1
  left, and a namespace that follows takes a commit whole or not at
  all`, and a status there answers `connected` true and no `level`.
- In the namespace that follows: `gitRemoteSet` with the policy
  `sometimes` is refused in its exact words, and with the interval 30
  in its exact words; with the policy `automated` it answers a `sync`
  whose policy is `automated` and whose interval is 180, and a
  `webhook` that ends with `?hook=` and sixteen hex digits; a status
  then answers a `sync` whose `status` is `OutOfSync`; `gitSync`
  there fails with the exact words of a namespace that follows; and
  `gitSwitch` to the commit's own id then leaves the policy `none`.
  `gitSync` in the namespace that writes is refused in its exact
  words, and so are `gitPlan` with `sync` and `gitRemoteSet` with the
  policy `automated` there.
- `gitMerge` is refused in its exact words: in the namespace that
  follows; with `abort` where no merge waits; of `main`, in a
  namespace that is on `main` with a name and an email set; and of
  `next` there while an agent is apart, as a namespace that is not
  clean. `gitPlan` with `merge` and no `to` is refused in its exact
  words.
- Check notebook and file history, including an initial commit,
  a filtered comparison and a removal. Verify that explicit sync
  restores tracked changes even at the same commit, refusing a stale plan.
- A clone of a repository whose one commit holds the notebook
  `notebooks/probe-notes.md`, with one file under
  `notebooks/probe-notes.files/`, and no agent, answers separate file and Markdown lines of
  `notebooks`, a `write` that is done, and tells `wrote notebook
  probe-notes`. `cernanto/notebooks` then holds that notebook in the
  test's namespace, with the commit's text and a separate workspace file, and holds
  none of that name in the namespace `default`; and a status lists no
  notebook as not committed and is clean.
- Once the tests saved that notebook in the namespace with another
  text, a status lists it among the `notebooks` that are not committed
  as `changed` and is not clean; `gitDiff` answers one entry of
  `notebooks` for it, `changed`, whose `diff` takes the old line out
  and adds the new one; and `gitCommit` with that name among
  `notebooks`, in a namespace with a name and an email set, answers it
  among `notebooks` as `changed`, after which the repository's `main`
  holds the new text at `notebooks/probe-notes.md` and a status is
  clean. A commit that is handed a notebook which is not changed is
  refused in its exact words.
- A notebook that the tests saved in the namespace under another name
  is `new` among the notebooks that are not committed, and
  `gitNotebookRestore` of it is refused in its exact words. Once the
  tests saved `probe-notes` with a third text, `gitNotebookRestore` of
  it answers its name, and the notebooks agent then holds the text
  that the level commit holds.
- After the tests pushed a commit that changed that notebook's text
  and took its file out, `gitFetch` lists it among the `notebooks` to
  pull as `changed`; `gitPlan` answers a `write` line for it among
  `notebooks`; and `gitPull` answers that line as done, after which
  the notebooks agent holds the new text and no file. Saved here with
  another text before a further commit changed it again, it is in
  both after the fetch; the pull leaves it, tells `left notebook
  probe-notes: changed here and in the repository`, and the namespace
  still holds the text that was saved here.
- `woken` with a word that no connection holds answers `counted`
  false.
- `gitDeploy` in the namespace that follows is refused in its exact
  words; in the namespace that writes, with a request whose `commit`
  is forty zeros it is refused with the exact words of a namespace
  that moved; and with `forget` and an id that nothing holds it is
  refused in its exact words.
- `gitRemoteRemove` with another id than the connection's is refused
  in its exact words; with the connection's own it answers
  `disconnected` true, and a status then answers `connected` false.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
