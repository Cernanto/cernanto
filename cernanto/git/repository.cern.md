# cernanto/git/repository

Type: module

Uses:

- cernanto/git/provider
- cernanto/machine

Runs the `git` program for a namespace's connection to a repository:
it keeps a clone of the repository and brings it up to date, reads
commits out of it, makes a commit in a folder and pushes it, and
hands git the login of the namespace, which the provider of that
login keeps.

A CONNECTION, as a function here is handed one, is `namespace`;
`connection`, its id of sixteen hex digits; `address`; and `provider`,
the word of its login's way. A COMMAND IN A SENTENCE HERE names its
namespace: ` -n <namespace>` ends it, and nothing is added for
`default`.

## The data folder

THE DATA FOLDER is the folder `git` under the plane's root: the
plane's root is the `root` entry of the `machine` object of
`cernanto-agent`'s mark, the file `materialized.json` in this copy's
working folder, read with the file system's own read (`machine.root`),
and the working folder itself when the mark cannot be read or names
none. Nothing in it is a truth: every file there is made again from
the repository by whichever copy lacks it. A FILE OR A FOLDER MADE
THERE FOR ONE USE is named by sixteen hex digits drawn for it, with
the ending its use asks, and no name there holds a call's id or an
agent's. One that this module makes for a command of its own is
removed when the command ends, however it ended. A file that is kept
is written whole under such a name beside its place, and then renamed
onto it.

## Running git

GIT IS THE `git` PROGRAM, found by its name on the `PATH` of the basics
of a child's environment, started with the child process module
directly, hidden, with its arguments as a list and never through a
shell. `git --version` is asked once in a process: where the machine
has none every function that needs git fails with exactly `git is not
on this plane's PATH: install git, and start the plane from a shell
that has it`, and a version below 2.31 with exactly `git <version> is
older than 2.31, which the plane's git takes`.

EVERY GIT COMMAND RUNS UNDER ONE ENVIRONMENT AND ONE POLICY, and reads
no setting of the machine. Its environment is the basics of a child's
environment with `GIT_TERMINAL_PROMPT=0`, `GIT_CONFIG_NOSYSTEM=1`,
`LC_ALL=C` and `GIT_CONFIG_GLOBAL` naming an empty file `gitconfig` in
the data folder, and with no `GIT_ASKPASS`, `SSH_ASKPASS`, `GIT_SSH`
or `GIT_DIR` of the plane's own. Its first arguments are `-c
init.defaultBranch=main -c core.autocrlf=false -c core.eol=lf -c
core.quotepath=false -c advice.detachedHead=false`. A COMMIT IS READ
AS THE SAME BYTES ON EVERY SYSTEM: a file that a repository marks as
text is checked out with the line endings it is committed with, where
git by itself would write the system's own; and whatever the
repository's own attributes say of a file, a commit's folder holds its
bytes (A COMMIT'S FOLDER, below). A command that reaches the
repository is given three minutes and any other one minute; one that
outlives its time is ended and fails with exactly `git did not answer
in time: <the subcommand>`. A command that ends in failure fails with
GIT'S OWN WORDS: the lines it printed on its error stream that are not
empty and do not begin `hint:`, joined by one space.

THE ADDRESS is one of three kinds. An http or https url is THE HTTPS
KIND, and its host is the url's host in lowercase, with its port where
it names one. `ssh://…` and `<user>@<host>:<path>` are THE SSH KIND.
Any other text is A PATH on the plane's machine, from its root.
Refuse a path that is not absolute, with exactly `"<address>" is no
address: an https or an ssh address, or a folder of the plane's
machine by its whole path`. Refuse an address of the https kind that
carries a user or a password before its host, with exactly `the
address carries a login: give it without one, and the plane asks for
the login; a token that came this far is to be revoked where it was
made`. THE REPOSITORY'S PLACE, in what is told, is the host and the
path without a closing `.git` (`github.com/acme/desk`), and for a
path the path.

## The login

THE WAY OF A LOGIN is known by the `provider` word that was said, and
else by the address: the https kind is `token`'s, the ssh kind is
`ssh`'s, and a path has none, `none`. The words are `token`, `ssh`,
`github`, `gitlab` and `bitbucket`, and the implementor that is bound
is `cernanto/git/provider/<the word>`, named at every bind. Refuse a
word that is none of the five: `"<word>" is no way of logging in:
token, ssh, github, gitlab or bitbucket`; a word other than `ssh` at
an address of the ssh kind: `an ssh address logs in with a key: leave
--provider out`; `ssh` at the https kind: `an https address logs in
with a token or a sign-in: leave --provider out, or name github,
gitlab or bitbucket`; any word at a path: `a path on the plane's
machine takes no login`; and, at the hosts `github.com`, `gitlab.com`
and `bitbucket.org`, a sign-in other than the host's own: `<host>
signs in with --provider <its own word>`.

WHAT GIT IS HANDED FOR A LOGIN is asked of the provider for the one
command, rides in that command's environment, and is written nowhere
else. For a user name and a password: `GIT_CONFIG_COUNT=1`,
`GIT_CONFIG_KEY_0=http.<the address's scheme and host>/.extraheader`
and `GIT_CONFIG_VALUE_0=Authorization: Basic <the base64 of
username:password>`. For a key: the private half and the host's keys
are written as two files that only their owner reads, in a folder
made for the one command under the data folder and removed when the
command ends, and `GIT_SSH_COMMAND` is `ssh -F none -i "<the key's
file>" -o IdentitiesOnly=yes -o IdentityAgent=none -o
UserKnownHostsFile="<the host keys' file>" -o
StrictHostKeyChecking=yes -o BatchMode=yes`. Nothing of a login is
told on the console, carried in an answer or a failure, or handed to
whoever called.

A REPOSITORY ASKS FOR A LOGIN, OR REFUSES ONE, when git's own words
hold one of `could not read Username`, `could not read Password`,
`Authentication failed`, `Permission denied`, `Access denied`,
`returned error: 401` or `returned error: 403`, whatever the case of
their letters.

WHERE A LOGIN WAS HANDED TO THE COMMAND and git's words hold `could
not read Username` or `could not read Password`, the server refused
that login: git then asks for another, and says only that nobody is
there to type one. THE WORDS OF THAT REFUSAL, wherever they are told
or handed on in git's place, are exactly `the login that was handed
is not taken there`.

THE LOGIN ROUND gets a login that the repository takes, and is made by
`signIn` alone:

1. The provider is asked what git is handed.
2. The repository is tried: `git ls-remote --heads <address>`, with
   what was handed. An address of the ssh kind with nothing handed is
   not tried.
3. Where it answers, the login is good: where one was handed, the
   provider is told that it was taken.
4. Where the repository asks for a login or refuses the one handed,
   the provider is asked for a login, with whether the namespace
   commits, whether a person is there, and git's own words where a
   login was refused. A provider that answers that none is given ends
   the function with the provider's words as its failure. One that
   gave a login goes back to the first step, and the repository is
   tried three times at the most; after the third the function fails
   with exactly `<host> refused the login: <git's own words>`.
5. Any other failure of the try is the function's failure, in git's
   own words.

EVERY OTHER FUNCTION THAT REACHES THE REPOSITORY ASKS NOBODY. It asks
the provider what git is handed, and where the repository then asks
for a login or refuses it the function fails with exactly `<host>
refused the login: <git's own words>; a new login: cernanto git
remote login`, the command ended as a command in a sentence is. Such
a function takes `held`, true when its caller holds the connection's
record: it is said to the provider with the ask, and a provider that
answers that the login ran out is asked once more only then.

A LOGIN THAT RAN OUT IS NEVER TRIED AS NO LOGIN. Where the provider
answers that the login ran out and `held` is not true, the repository
is not tried, and the function fails with exactly `the login at
<host> ran out, and is renewed under the hold of the record; to renew
it: cernanto git fetch`, the command ended as a command in a sentence
is, so that in the namespace `staging` the failure ends `cernanto git
fetch -n staging`. Where it still answers so after it was asked once
more under the hold, the function fails with exactly `<host> refused
the login: it ran out and was not renewed; a new login: cernanto git
remote login`, the command ended the same way. A caller tells the
first of the two by its words, so the contract of every function that
takes `held` says that failure in them.

## The clone

THE CLONE of a connection is a repository with no checked-out files,
the folder `clones/<namespace>-<connection>.git` in the data folder,
made by `git clone --quiet --mirror <address> <folder>` where it is
missing, under a name made for the one use and renamed onto its place
when the command ended well. It is brought up to the repository by
`git -C <folder> fetch --quiet --prune origin`. A function that reads
the clone and finds none makes it first. THE CLONE IS MADE UNDER THE
HOLD OF THE FUNCTION THAT MAKES IT: a function that takes `held`
reaches the repository for the clone with the `held` it was handed,
as it reaches it for anything else, so a login that ran out is
renewed by a fetch on a machine that has no clone yet as on one that
has; a function that takes none makes the clone as one that holds
nothing.

A COMMIT'S FOLDER holds the files of one commit and is made for one
use, under `work/` in the data folder, by `git clone --quiet --shared
--no-checkout <the clone> <folder>` and `git -C <folder> checkout
--quiet --detach <commit>`. Whoever asked for it says when its use
has ended. ITS FILES ARE THE COMMIT'S OWN BYTES, WHATEVER THE
REPOSITORY'S ATTRIBUTES SAY. Before anything is checked out, the
folder's own attributes file, `.git/info/attributes`, is written as
the one line `* -text -eol -filter -ident -working-tree-encoding`,
its folder made where it is missing: git reads that file before every
`.gitattributes` of the repository, so no line ending is changed, no
`$Id$` is filled in and no encoding is turned, at the checkout as at a
commit that is made in the folder. A repository that marks its
sources `text eol=crlf` is read as the bytes it holds all the same.

## The functions

Every function takes its parameters in the order its sentence names
them, and answers one record with the members named, a member that
has nothing to say left out. A list is always answered, empty where
it holds nothing. A function that is said to answer nothing answers
an empty record.

`readAddress` reads an address. It takes `address` and an optional
`provider`, the word that was said. It answers `kind`, `https`, `ssh`
or `path`; `host`, for the first two; `place`; and `provider`, the
way of its login.

`signIn` makes the login round for a namespace at an address. It takes
`namespace`; `address`; `provider`; `commits`, true when the namespace
commits to the repository; `attended`, true when a person is there to
answer; and `renew`, true when a login is asked for anew. With
`renew`, where the login that stands was taken, as the provider
describes it, the provider is first asked for a login with a new one
asked for, and a provider that then answers that none is given ends
the function with its words as its failure; the round follows, so a
login that was never taken is tried as it stands. It answers `host`,
and `place`.

`forgetLogin` has the provider forget the login of a namespace at an
address. It takes `namespace`, `address` and `provider`, and answers
`forgotten`.

`loginOf` answers the login of a namespace at an address as a person
reads it, with no secret in it: what the provider describes. It takes
`namespace`, `address` and `provider`, and answers `way`; `line`;
`taken`; and, for a key, `publicKey` and `hostKey`. An address whose
way is `none` answers `way` `none` alone.

`clone` makes the clone of a connection where it is missing. It takes
the connection, and answers `branch`, the branch that the repository
says is its own, which `git -C <the clone> symbolic-ref --short HEAD`
prints, absent where it prints none; and `commits`, whether `git -C
<the clone> for-each-ref --count=1 --format=%(refname) refs/heads`
prints a line.

`fetch` brings the clone up to the repository. It takes the connection
and `held`, and answers nothing.

`newest` answers the newest commit of a branch as the clone holds it:
what `git -C <the clone> rev-parse --verify --quiet
refs/heads/<branch>^{commit}` prints, as `commit`, absent where it
prints nothing. It takes the connection and `branch`.

`look` asks the repository itself, with no fetch, for the commit of
one branch: `git ls-remote <address> refs/heads/<branch>` prints one
line where the repository holds the branch, and the commit is that
line's first word. It reaches the repository as every such function
does. It takes the connection, `branch` and `held`, and answers
`commit`, absent where the repository holds no such branch.

`lsRemote` asks the repository at an address, with no clone and for
a namespace that has no connection yet, for its branches and for the
one that it says is its own. It takes `namespace`, `address` and
`provider`, the word that was said. It asks nobody: the provider is
asked what git is handed for the namespace there, and the command is
`git ls-remote --symref <address> HEAD refs/heads/*`. THAT THE
REPOSITORY ASKS FOR A LOGIN IS ITS ANSWER, AND NEVER ITS FAILURE:
where the repository asks for a login or refuses the one handed,
where the provider answers that the login ran out, and at an address
of the ssh kind with nothing handed, which is not tried, it answers
`asks` true and no branch. Any other failure of the command is the
function's, in git's own words. Of what the command prints, a line
that begins `ref: refs/heads/` and ends with a tab and `HEAD` names
the repository's own branch, the text between the two; and every
other line whose second word begins `refs/heads/` is a branch, its
name the rest of that word and its commit the line's first word. It
answers `asks`; `branches`, each `name` and `commit`, sorted by name;
and `branch`, the repository's own, absent where no line names it. A
repository with no commit answers no branch.

`resolve` reads a name that a person said, in the clone, as the first
of these that holds: a branch, `refs/heads/<name>`; a tag,
`refs/tags/<name>`; a commit by its id, whole or shortened. `git -C
<the clone> rev-parse --verify --quiet <one of the three>^{commit}`
answers the commit of each, and nothing where the clone holds none.
It takes the connection and `name`, and answers `found`; and, where
one holds, `kind`, which is `branch`, `tag` or `commit`, and
`commit`.

`describe` answers a commit as a person reads it: `commit`, `subject`,
`author` and `date`, which `git -C <the clone> log -1
--format=%H%x1f%s%x1f%an%x1f%aI <commit>` prints, its fields parted by
the byte 31. It takes the connection and `commit`.

`reaches` says whether a branch holds a commit, as `holds`: `git -C
<the clone> merge-base --is-ancestor <commit> refs/heads/<branch>`
says so by ending well. A branch or a commit that the clone does not
hold answers false. It takes the connection, `commit` and `branch`.

`refs` answers the repository's branches and tags as the clone holds
them: `branches`, each `name`, `commit`, and the `subject` and the
`date` of that commit; and `tags`, each `name` and `commit`. They are
what `git -C <the clone> for-each-ref
--format=%(refname)%1f%(objectname)%1f%(*objectname)%1f%(subject)%1f%(creatordate:iso-strict)
refs/heads refs/tags` prints, its fields parted by the byte 31. A
tag's commit is the third field where it is not empty, the commit
that a tag with a message of its own points at, and else the second.
Each list is sorted by name. It takes the connection.

`history` answers a page of the history as the clone holds it, fifty
commits, newest first and a commit before the commits it was made on.
It takes the connection; `from`, the ids of the commits it starts at;
`all`, true to start at the commit of every branch and tag where
`from` is absent; `skip`, how many commits the pages before this one
held; `paths`, to keep only the commits that changed one of them; and
`graph`, true for git's own drawing beside the list. The command is
`git -C <the clone> log --date-order --skip=<skip> --max-count=50
--format=%H%x1f%P%x1f%s%x1f%an%x1f%aI%x1f%D <the ids>`, ended with
`--` and the paths where there are any. A `from` that names a commit
the clone does not hold is refused with exactly `the history moved:
read it again from its first page`. Each commit is answered as
`commit`; `parents`; `subject`; `author`; `date`; and `branches` and
`tags`, the names that the last field says point at it, where `HEAD`
is no name, `HEAD -> <name>` is the branch `<name>` and `tag: <name>`
is a tag. It answers `commits`; `from`, the ids it started at; and
`next`, the `skip` of the page after this one, absent where this page
holds fewer than fifty. With `graph` it answers `drawing` too: the
lines that the same command prints with `--graph` and the format
`%H`, each as `text`, the line with the id taken out of it and
nothing after its last sign, and `commit`, the id on a line that
carries one.

`textAt` answers a file as a commit holds it, as `text`: what `git -C
<the clone> show <commit>:<path>` prints, absent where the commit
holds no such file. It takes the connection, `commit` and `path`.

`diff` answers the difference between two texts of one file, as git
prints a diff. It takes `path`, and `before` and `after`, each a text
or absent. It lays `a/<path>` with the first and `b/<path>` with the
second in a folder made for the one use, and answers as `diff` what
`git diff --no-index --no-color --no-prefix a/<path> b/<path>` prints
from inside that folder, a command that ends with 1 where the two
differ, which is no failure. A side that is absent is `/dev/null`.

`merge` merges three texts of one file. It takes `here`, `base` and
`repository`, each a text or absent, an absent one being an empty
file. `git merge-file -p -L here -L base -L repository <here> <base>
<repository>`, the three as files in a folder made for the one use,
prints the merged text; it ends with the count of the places it could
not merge, which is no failure, and with 255 for a file that is no
text. It answers `text` and `conflicts`, or `binary` true with no
text.

`folderOf` makes a commit's folder and answers it as `folder`. It
takes the connection and `commit`. With no `commit` it answers an
empty folder, made by `git init --quiet <folder>`, with the same
attributes file.

`mergeOf` makes the folder of git's own merge of two commits, and
commits nothing. It takes the connection; `ours`, the commit that is
merged into; `theirs`, the commit that is taken; and `name` and
`email`, since git asks who merges before it merges. It answers
`base`, the commit that the two share, which `git -C <the clone>
merge-base <ours> <theirs>` prints, absent where it prints none; and
`holds`, true with nothing more where `ours` holds `theirs` already,
which `git -C <the clone> merge-base --is-ancestor <theirs> <ours>`
says by ending well. Else it makes a commit's folder of `ours` and
runs `git -C <folder> -c user.name=<name> -c user.email=<email> merge
--no-ff --no-commit --quiet <theirs>` there. That command ends with 1
where it left paths in conflict, which is no failure; any other
failure is the function's, in git's own words, with the folder
removed. It answers `folder`, and `conflicts`, the paths that git
could not merge, sorted: what `git -C <folder> diff --name-only -z
--diff-filter=U` prints, parted at the byte 0 and never by lines. A
PATH THAT GIT PRINTS IS READ IN THAT FORM: by lines git writes a name
that holds a quote sign, a backslash or a control sign in quotes of
its own, which is no path of the commit. THE FOLDER IS A MERGE'S
while git holds the
merge in it, the file `.git/MERGE_HEAD` there: a commit that is made
in it has the two commits as its parents.

`scratch` makes an empty folder for one use under `work/` and answers
it as `folder`. `drop` removes a folder that `folderOf`, `mergeOf`,
`readBack` or `scratch` made, with all that it holds; it takes `folder`, and
refuses any other with exactly `<folder> is no folder that this
module made`.

`commit` makes a commit of all that a folder holds. It takes `folder`,
which `folderOf` or `mergeOf` made; `name` and `email`, what the
commit carries; and `message`. `git -C <folder> add -A` first. Where
`git -C <folder> status --porcelain` then prints nothing, in a folder
that is no merge's, it answers no `commit`. Else
`git -C <folder> -c user.name=<name> -c user.email=<email> commit
--quiet -m <message>`, and it answers as `commit` what `git -C
<folder> rev-parse HEAD` prints.

`readBack` reads a commit back out of the folder it was made in, into
a second folder, made from the first as a commit's folder is made
from the clone. It takes `folder` and `commit`, and answers the
second as `folder`.

`lacks` says which files a tree does not hold. It takes `made`, the
folder a commit was made in; `tree`, the folder it was read back
into; and `paths`. It answers `missing`, each of the paths that is no
file of `tree`, as `path` and `rule`, what `git -C <made> check-ignore
-v <path>` prints before its tab, absent where it prints nothing.

`push` pushes a commit that was made in a folder, and names the commit
that it expects the branch at: `expected`, the commit that its caller
found the branch at when the commit was made, absent where the
repository held no branch of that name. THE CLONE IS NOT READ FOR IT.
A clone that was made anew since holds the branch where it is by now,
and a push that named that commit would write over what a teammate
pushed in between. So a push that finds the branch elsewhere than its
caller found it is refused, whatever the clone holds. It takes the
connection; `folder`; `commit`; `branch`; `expected`; and `held`. The
command is `git -C <folder> push --porcelain <address>
<commit>:refs/heads/<branch>
--force-with-lease=refs/heads/<branch>:<expected>`, with nothing after
that last colon where `expected` is absent. It is handed the login as
every command that reaches the repository is. GIT'S OWN ANSWER
DECIDES. The command ended well: it answers `outcome` `landed`. What
it printed holds `[rejected]` or `[remote rejected]`: the push was
refused, and the function fails with exactly `the repository moved
while the commit was made: cernanto git pull`, the command ended as a
command in a sentence is, where what it printed holds `stale info`,
and else with git's own words. The command was ended for its time: it
answers `outcome` `undecided`. A PUSH IS NEVER MADE AGAIN. With
`landed` it answers `address` too, the first address in what git
printed on its error stream, a text from `http://` or `https://` to
the next blank, where there is one.

`branchName` says whether git takes a name for a branch, as `valid`:
`git check-ref-format --branch <name>` says so by ending well. It
takes `name`.

`factsPath` answers where the facts of a commit are kept, as `path`:
the file `facts/<connection>/<commit>.json` in the data folder. It
takes the connection and `commit`, and reads nothing.

`discard` removes what is kept of a connection: its clone, and the
folder `facts/<connection>` in the data folder. It takes the
connection.

## Tests

Uses: npm:fs-extra, npm:simple-git

The tests make their repositories themselves. Each is a bare
repository in a folder that the tests make with the granted file
package, under a name of their own that the path module resolves to a
whole path, removed when the tests end, and named by that path as its
address. They commit to it from a scratch clone beside it with the
granted git package, which runs the machine's `git`, under a name and
an email of their own and with `commit.gpgsign` false, and push to
its branch `main`. Every connection has a namespace's name and an id
of the tests' own making and the provider `none`, and is discarded
when its test ends. They prove:

- `readAddress` answers `path`, the path as its `place` and the
  provider `none` for a whole path; `https`, the host `github.com` and
  the place `github.com/acme/desk` for
  `https://github.com/acme/desk.git`, with the provider `token`; and
  `ssh` with the provider `ssh` for `git@github.com:acme/desk.git`.
  It refuses, each in its exact words: `desk.git`;
  `https://dana:secret@example.com/desk.git`; the word `nothing`; the
  word `token` at an ssh address; the word `ssh` at an https address;
  a word at a path; and `gitlab` at `github.com`. `loginOf` of a whole
  path, handed no provider, answers the way `none` alone.
- Of a repository with one commit on `main`, which holds the one file
  `notes/hello.md`: `clone` answers `main` and `commits` true;
  `newest` answers that commit; `resolve` answers it for `main` as a
  branch, for its own id as a commit, and `found` false for `nowhere`;
  `describe` answers its subject and its author; `refs` answers one
  branch and no tag; `history` from that commit answers one commit
  with no parents, the branch `main`, and no `next`, and with `graph`
  a `drawing` of one line; `textAt` answers the file's text, and no
  text for a path the commit lacks; and `look` answers that commit
  for `main`, and none for `nowhere`.
- `lsRemote` of the address of a repository whose `main` and `next`
  each hold a commit, handed a namespace's name of the tests' own
  making and no provider, answers `asks` false, the two branches in
  that order, each with its commit, and `main` as `branch`; of a
  repository with no commit it answers `asks` false and no branch;
  and of `git@example.invalid:acme/desk.git` it answers `asks` true
  and no branch.
- `diff` of two texts begins `diff --git a/notes/hello.md
  b/notes/hello.md`; of the same text twice it is empty; and with no
  `before` it holds the line `--- /dev/null`.
- `merge` of a text changed in two different lines answers both
  changes and `conflicts` 0; of two changes of one line it answers
  `conflicts` 1 and a text that holds `<<<<<<< here`.
- `folderOf` answers a folder that holds the commit's file. A file
  written into it and committed with `commit` answers a new commit; a
  second `commit` with nothing changed answers none. `readBack`
  answers a folder that holds both files, and `lacks` answers no
  missing path for them. `push` of it to `main`, with the commit
  before as `expected`, answers `landed`, and `newest` after a
  `fetch` answers the new commit; `reaches` then answers true for it
  on `main`.
- After another commit reached the repository's `main` from the
  scratch clone, a `push` to `main` of a commit made here on the
  commit before, with that commit as `expected`, fails with exactly
  `the repository moved while the commit was made: cernanto git pull
  -n <the namespace>`. And it fails so again after `discard` and a
  `fetch` that made the clone anew, which holds the other commit by
  then: the repository's `main` is still at the other commit.
- A commit pushed to a branch that the repository does not hold, with
  no `expected`, answers `landed`, and the repository then holds that
  branch at it.
- Of a repository whose `.gitattributes` holds the line `* text
  eol=crlf`, committed beside a file `notes/two.md` of two lines that
  each end in a line feed alone: `folderOf` of that commit answers a
  folder whose `notes/two.md` holds no carriage return.
- In a repository whose `.gitignore` holds the line `secret.txt`, a
  file `secret.txt` written into a commit's folder beside another
  file and committed is answered by `lacks` as missing, with a `rule`
  that begins `.gitignore:1:`.
- Of a repository whose branches `main` and `next` each changed the
  file `notes/hello.md` otherwise since the commit they share, `next`
  alone adding `notes/more.md`: `mergeOf` of `main`'s commit and
  `next`'s answers that shared commit as `base`, `notes/hello.md` as
  the one path among `conflicts`, and a folder that holds
  `notes/more.md`. After `notes/hello.md` was written over there, a
  `commit` in that folder answers a commit whose `history` answers
  both commits as its `parents`. And `mergeOf` of `main`'s commit and
  the shared one answers `holds` true and no folder.
- Of a repository whose branches `main` and `next` each changed the
  file `notes/a"b.md`, whose name holds a quote sign, otherwise since
  the commit they share: `mergeOf` of `main`'s commit and `next`'s
  answers that path among `conflicts` exactly as it is named, with no
  quote sign around it and no backslash in it.
- `branchName` answers false for `a..b` and true for `dana/wait-10`.
- `drop` of a folder of the tests' own making is refused in its exact
  words; and after `discard` the clone's folder is there no more.

## License

Copyright: 2026 Cernanto. All rights reserved.

License: BUSL-1.1
