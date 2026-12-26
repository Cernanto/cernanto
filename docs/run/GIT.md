# A namespace kept in git: a push lands in production by itself, with nothing compiled

[Documentation](../README.md) · [Project README](../../README.md)

Say you look after the agents at the front desk of a city's permit office. One gives each visitor a queue number. Another greets them by name and tells them that number. Both are flows in an automation tool. There's one copy for testing and one for the office, and a change reaches the office by an export and an import, or by a pull someone remembers to click. On Monday the desk greets people in words nobody can find in your repository, because someone fixed a line in the office's copy on Friday, by hand. In that office, production is a place you copy into, and the only way to learn what runs there is to ask around.

I'd rather read which commit production runs than ask who touched it last. We recorded the same desk on our development plane. The counter and the usher from the basics examples ran in a namespace that stood in for the office and followed a branch by itself. That namespace was level with a developer's commit 17 seconds after the push. The usher, one of the agents that commit added, then answered there with `{"greeting":"Good day, Ada. You are number 1."}`. A later commit retired the usher, and production was first seen without it 51 seconds after that push. No webhook was set, so both syncs came at a look of the namespace's one-minute timer ([the recording](#recorded-production-followed-devs-branch)).

Cernanto is a new programming language with sources in plain English. You write an agent as `<id>.cern.md`, and a compile writes its TypeScript and its tests into one file beside it, the package. From the language's first day, sources and packages have lived in git like any code: in a folder on a laptop, with git outside the plane that runs the agents. Now the plane has git of its own.

A namespace is one copy of a project on a plane. It connects to a repository and a branch with one command and deploys what the branch holds with nothing compiled, because a commit holds each agent whole: its source, the files the source names and its package. A commit takes the agents as they run and pushes them. A namespace can also follow a branch by itself, which is GitOps. It keeps itself a mirror of the branch and takes a commit only when every agent in it is fit to land, while the old versions of its tasks and jobs finish the calls they hold. Production can be that namespace, on one plane beside dev and test, or beside a namespace for each developer on a branch of their own. When two people changed the same agent, a pull names it and leaves it running until a person says which version stands.

People who write agents in the web UI get a Git screen laid out like an editor's source control. A login can be a token, a key the plane makes, or a sign-in through the browser at GitHub, GitLab or Bitbucket. The plane's git is itself an agent [compiled from English](../inside/PLATFORM-IN-ITS-OWN-LANGUAGE.md), and its [source](../../cernanto/git.cern.md) says: "What runs in the namespace is the one truth: nothing of the agents is kept here between two acts."

## What a commit holds

A commit holds each agent whole. Zapier and Make have no git to hold a flow. A Zapier user who asked to keep Zaps in GitHub was answered "Short answer: No" ([Zapier Community](https://community.zapier.com/how-do-i-3/how-can-i-create-update-zaps-outside-of-zapier-ui-53098)). Make's help offers a file instead: "You can export a blueprint of the scenario as a `.json` file" ([Make](https://help.make.com/blueprints)). An export does real work, and a JSON file in a repository can be reviewed like any other. In Cernanto the file in git is the agent itself, and git keeps its whole history.

Take the usher, the agent that production took in the recording. Its [source](../../agents/examples/basics/usher.cern.md) says what it does:

```md
Greet the visitor formally and tell them their queue number:
"Good day, Ada. You are number 7." Each visitor gets the next number.
```

The code the compile wrote for it is `code/index.ts` in its [package](../../agents/examples/basics/.cern/usher.cern). From the root of a clone of the Cernanto repository, `cernanto compiled agents/examples/basics/.cern/usher.cern` prints the whole file. The code asks the formal greeting and the counter at once and joins their answers. These are its two working lines, with one logging line between them cut:

```ts
const [formal, number] = await Promise.all([greetFormally(who), next()]);
return { greeting: `${formal.greeting} You are number ${number}.` };
```

The coding assistant's model chose those calls, and what each one is given, once, at the compile. No model is asked when the usher runs. A second session wrote the tests from the source and the contract without seeing the code, and the tester on the plane ran them live. When a test fails, a triage sends the failure back to the side at fault before the round runs again ([Inside a compile](../inside/INSIDE-A-COMPILE.md)). The package keeps the code, its tests and the verified stamp of the round that passed. A pull or a sync lands those bytes with no model and no compile, so production runs exactly the bytes dev tested ([The package](../inside/THE-PACKAGE.md#the-same-bytes-from-the-laptop-to-the-servers)). Some agents' code does ask a model a typed question at run time. That answer is still a model's and can be wrong, and a wrong answer can only do what the code lets it do ([Judgments](../write/JUDGMENTS.md)).

For each agent of a commit, the plane checks whether it's fit to land ([`changes.cern.md`](../../cernanto/git/changes.cern.md)). An agent with its source in the commit is fit when all of these hold:

- Its source has a package beside it, and the package reads and carries the agent's id.
- The source, and every file the source names, are the exact bytes the package was compiled from.
- The package carries the proof that its tests passed, unless the agent is a worker or an interface.
- Every agent it uses is in the commit or is one of the platform's. For each one whose package the commit holds, that package's contract is the one this package was compiled against, or that package lists it as compatible.

A package the commit holds from the registry, with no source beside it, is fit when it reads, verifies and names itself. A commit whose agents are all fit is whole. So a source edited on Friday beside Thursday's package makes its agent unfit. No pull or sync lands it until a compile has written a package for the new source.

## Connect a namespace to a repository

Give each copy of a project its own namespace, and clone into it. One plane holds as many namespaces as you make, under the same agent ids ([Run staging beside production with namespaces](../NAMESPACES.md)). Each namespace can connect to one repository, on whichever branch you choose. n8n's source control (Classic), its default today, works the other way: "The instance pushes to and pulls from one branch" ([n8n docs](https://docs.n8n.io/administer/environments/upgrade-from-environments-classic/)).

```sh
cernanto namespace create dana
cernanto git ls-remote https://github.com/acme/desk.git -n dana
cernanto git clone https://github.com/acme/desk.git --branch release -n dana
cernanto git remote set --name "Dana" --email dana@acme.com -n dana
cernanto git status -n dana
```

- **`ls-remote`** connects nothing. It lists the repository's branches and marks the repository's own branch.
- **The clone** goes onto the branch you name. With no `--branch`, it takes the repository's own branch, or `main` if the repository names none. It deploys each agent of that branch that the namespace doesn't run yet, with nothing compiled.
- **An empty repository** connects the same way. Every agent the namespace already runs then shows as not committed, ready for the first commit.
- **`remote set`** sets the name and email that the namespace's commits carry. The plane refuses a commit until both are set.

Git runs on the plane's machine, so the machine you type on needs only the cli. You don't need a checkout of the repository.

An address never carries a login, and the plane refuses one that does. The plane asks for the login at the first command that reaches the repository, `ls-remote` included. It keeps the login sealed as the namespace's own for that server, so the clone that follows finds it. What it asks for depends on the address:

- **`https://`** takes a token, "the way every git server takes" ([`token.cern.md`](../../cernanto/git/provider/token.cern.md)): a user name with a token or a password. The steps name the page where you make one and what it must be allowed to do.
- **`git@…` or `ssh://`** takes a key that the plane makes. The first command is refused, and its message carries the key's public half. Add that key at the server as the steps say, then run the command again. The private half never leaves the plane.
- **A folder on the plane's own machine**, given by its full path, needs no login.
- **`--provider github`, `gitlab` or `bitbucket`** on an https address signs in through the browser: "a person approves in their browser, and nobody ever sees the token" ([`github.cern.md`](../../cernanto/git/provider/github.cern.md)).

A browser sign-in needs an OAuth app of your own at that server, asked for once for the plane. GitLab calls it an application, and Bitbucket calls it an OAuth consumer in a workspace. The prompt opens: "Signing in through the browser takes an OAuth app of your own at GitHub, once for this plane." Its steps show the plane's own sign-in address, which you register as the app's callback, and then ask for the app's client id and secret. Every namespace that signs in at that server uses the same app, each with its own login. GitHub's sign-in asks for the scope `repo`, and works for `github.com` and for a company's own GitHub server:

```sh
cernanto git clone https://github.com/acme/desk.git --provider github -n dana
```

With nobody at the terminal, `--from <file>` supplies a token's fields from a JSON file, and `--from -` reads them from standard input. `cernanto git remote login -n dana` forgets the namespace's login and asks for a new one. Add `--provider github` and it signs in through the browser instead.

The web UI connects a namespace the same way. Open **Git** on the rail; the button shows how many agents are not committed.

1. Type the repository's address and press **Continue**.
2. If the repository asks for a login, choose a sign-in through the browser or a token, or for an ssh address, the plane's own key.
3. Choose the **Branch** from the repository's own.
4. Tick **Keep in sync** for a namespace that follows. Leave it clear for one you write in.
5. Press **Clone**. If you ticked Keep in sync, confirm with **Turn on**.

For a connected namespace, **Settings** has a **Repository** part with **Log in again**, how the namespace is kept in sync, and **Disconnect** ([The web UI](../UI.md#git)).

## Send a reviewer the case that led to a change

A reviewer looking at a new invoice rule needs the two documents it treats differently. Save the calls in [a notebook](../write/NOTEBOOKS.md#in-a-repository). On the Git screen, select the Markdown and both sample PDFs as well as the changed agent. The reviewer gets the files and can run the calls in a fresh simulation. The results you saw stay in your browser.

## The daily loop

Work on an agent the way you do now: deploy it from a folder with `cernanto deploy`, or from the web UI's editor. Call it and read its trace until it does what you want. Then commit what runs:

```sh
cernanto git status -n dana
cernanto git diff -n dana
cernanto git commit -m "greet visitors by their first name" -n dana
```

The commit takes every agent that's not committed, or only the agents you name after the message, and the same command pushes it. Its answer reports two things separately. First, the commit and its push (`committed 1efe9e9, pushed to main` in the recording below). Second, whether its tree is whole, with a line for each agent that isn't fit to land.

The plane won't commit an agent that wouldn't be fit to land in that commit. So an agent deployed with `--no-verify`, whose package carries no proof of its tests, can't be committed until a deploy has verified it. If a teammate pushed first, the plane refuses the commit and tells you what to run: `cernanto git pull -n dana`.

To see what a pull would bring before you run it, fetch first. Both diffs below read what the plane last fetched, so they don't contact the repository. A file that an agent's source names counts as part of that agent, so a commit that changed only that file still shows the agent. In the third command, use a commit from your own `cernanto git log -n dana`:

```sh
cernanto git fetch -n dana
cernanto git diff --to-pull -n dana
cernanto git diff --commit 1efe9e9 -n dana
cernanto git pull -n dana
```

The pull lands the commit's packages in one landing. Any packages it brings from the registry land first, in a landing of their own. If the plane refuses the landing, a namespace you write in lands the packages one at a time. Each agent the plane refuses keeps running as it was, and the plane gives its reason.

An agent that left the repository keeps running unless you add `--prune`. In that case the command ends with exit code 3, meaning it left something for a person to decide. `--dry-run` works on a pull, a sync, a switch and a merge: it prints the plan and does none of it. Even a dry run first finishes any earlier command that was cut off before it ended.

In the web UI, the Git screen is a panel and a main area, laid out like an editor's source control:

- The panel's **Changes** tab has the same four groups the cli prints: **Not committed**, **To pull**, **In both** and **Not fit to land**. The main area shows every change at once as a diff.
- At the foot of the panel are the branch, a button that reads **Fetch** and becomes **Pull** once the branch has moved on, and the commit message with **Commit**, which takes the ticked agents and pushes them.
- **History** draws the commits with their branches and names the namespaces that are level with each one.
- The top bar shows the branch under the namespace's name, with the number of agents waiting to be pulled.

## Production that follows a branch

In n8n, work moves between environments through git, and one team on its forum writes "we only deliver through Git" ([n8n Community](https://community.n8n.io/t/329692)). To pull into production on each merge, n8n's docs suggest "a GitHub Action or GitLab CI/CD" ([n8n docs](https://docs.n8n.io/administer/use-source-control-and-environments/move-work-between-environments/)). Power Automate's guidance is "Use Git integration with developer environments, not in your test or production environments" ([Microsoft Learn](https://learn.microsoft.com/en-us/power-platform/alm/git-integration/overview)), and it recommends Power Platform's deployment pipelines for test and production. In Cernanto, production itself follows its branch and syncs by itself, with no script.

```sh
cernanto namespace create production
cernanto git clone https://github.com/acme/desk.git --branch release --follow -n production
cernanto git pull --prune -n production
cernanto git remote set --sync-policy automated -n production
cernanto git remote -n production
```

`--follow` makes a namespace that follows. It never writes to the repository, and it takes a commit whole or not at all. Without auto-sync, you move it yourself with `cernanto git pull --prune -n production`. The `--prune` matters: if a commit removed an agent, the namespace can't take that commit whole without the removal.

`--sync-policy automated` turns on auto-sync, and passing it to the clone implies `--follow`. The plane then keeps the namespace a mirror of its branch:

- What changed in the repository lands.
- What left the repository is removed, along with what it remembers. You don't need `--prune` for this.
- If someone changed or removed one of the repository's agents there by hand, it comes back at the next sync.
- An agent deployed there that was never in the repository keeps running.

`cernanto git remote` prints the webhook address to register at the repository's server.

A sync happens in this order:

1. A look comes due. The timer brings one every three minutes unless `--sync-interval` sets something else: `90s`, `10m`, `1h`, at least one minute, or `0` for no timer. Once you register the webhook address at the repository's server for pushes, each push brings a look right away, and the timer keeps running behind the webhook.
2. The look asks the repository which commit the branch is at. If that's the commit the namespace is already level with, it stops there. It also skips a commit whose sync was refused, until the repository moves on or a person changes what the refusal depended on.
3. Otherwise it starts the sync. The sync writes itself into the namespace's record before it changes anything, so if it's cut off, the next git command on that namespace finishes it once ten minutes have passed since the sync began.
4. Every agent of the commit is judged. If one isn't fit to land, or the plan would have to leave anything else out, the whole commit is refused. Nothing lands, and the status says `OutOfSync` and why.
5. Any registry packages the commit brings land in a landing of their own. Then the commit's own packages land together, whatever left the repository is removed, and the namespace is level with the commit. `cernanto git sync -n production` runs the same sync right away.

Step 4 is one sentence of the git agent's source, "A NAMESPACE THAT FOLLOWS TAKES A COMMIT WHOLE OR NOT AT ALL". The compile wrote it into `runGoTo`, which a clone, a pull, a switch and a sync all go through. From the root of a clone of the Cernanto repository, `cernanto compiled cernanto/.cern/git.cern` prints the code. The cut lines record which commit was refused and report each agent that was left out. For a sync, they also choose the refusal's wording and save it as the last sync's result:

```ts
// an agent of the commit that is not fit counts as left, whether the plan has a line for it or none
const unfit = before.writes
  ? []
  : commitFacts.agents.filter((a) => !a.fit && !allowed.lines.some((l) => l.agentId === a.agentId && l.does === 'leave'));
const leftCount = allowed.left + unfit.length;
if (!before.writes && leftCount > 0) {
  ...
  if (opts.sync === true) {
    ...
    throw refusal(message, commit);
  }
  throw new Error(`${leftCount} left, and a namespace that follows takes a commit whole or not at all`);
}
```

Two kinds of refusal print the command that resolves them:

- **A sync that would leave production with no agent from the repository** is refused. To allow it, pass `--allow-empty` to the clone, or run `cernanto git remote set --allow-empty -n production`.
- **A commit that brings an agent under the same id as one deployed by hand**, which the repository never held, doesn't overwrite it. The sync is refused and prints `cernanto git restore <agent> --theirs -n production`. That command lands nothing. It records that the repository's version is the one to take, and the next sync takes it along with the rest of the commit. The `--theirs` holds as long as later commits hold that agent unchanged. A commit that changes it asks again.

A refused commit isn't retried at every look. It's taken up again when the repository moves on, and right away when you change a sync setting or say `--theirs`. If the plane refuses a commit's landing, that commit isn't taken either. The registry packages it brought may have landed first: they stay, and the reason names them.

Each landing is a deploy like any other. A task's or a job's new version starts beside the old one, which finishes the calls it holds. A service's or a worker's new version replaces the old one ([Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md)).

To step back while someone writes a fix, switch production to an earlier tag:

```sh
cernanto git switch v1.4 --prune -n production
```

Production then stays at that tag's commit, and auto-sync turns itself off so the next push doesn't undo the step back. Once the fix is on the branch, switch back to `release` and turn auto-sync on again. Turning it on creates a new webhook address, so if the repository's server posts to the old one, give it the new one.

## Which version runs where

```sh
cernanto git status -A
```

Every namespace with a repository gets one line: its branch or tag, the commit it's at, whether it's kept in sync, how many agents aren't committed, how many wait to be pulled, and whether what landed has started. Every read command takes `-o json` for scripts. Exit code 3 means the command left something for a person to decide: an agent changed on both sides, a removal you didn't allow, or a change the plane refused.

## Branches and pull requests

Put the namespace on a branch before you change anything. Then change the agent and commit as usual. Here, the change is an edit to the usher's source in your folder:

```sh
cernanto git branch dana/shorter-greeting -n dana
cernanto deploy -n dana examples/basics/usher
cernanto git commit -m "a shorter greeting" -n dana
cernanto git switch main --prune -n dana
cernanto git log --graph --all -n dana
```

`cernanto git branch` deploys nothing and pushes nothing. The branch reaches the repository with its first commit, and if the server answers that push with a pull request's address, the commit prints it. Review and merge the pull request on the server, as your team already does.

`cernanto git switch` makes the namespace level with a branch, a tag or a commit. It deploys what differs and leaves the agents that are the same running. In the history, each commit shows in brackets the namespaces of the plane that are level with it. `cernanto git log examples/basics/usher -n dana` shows only the commits that changed that agent's source, its package or a file its source names. So the history says who changed a rule and when: each commit has its date, the change to the source, and the name and email set for the namespace it was made in. A namespace's commits carry one name, so people who must be told apart in the history each work in a namespace of their own.

## When two people changed the same agent

n8n's documentation says of its source control (Classic) that "n8n can't detect conflicts on workflows" ([n8n docs](https://docs.n8n.io/administer/use-source-control-and-environments/push-and-pull-changes/)). In Cernanto, a package is never merged. A pull names each agent that was changed both here and in the repository and leaves it running as it is. The status lists it under in both, so neither change is lost while a person decides.

Say you and a colleague both changed the usher. After the pull that named it, merge its source into a folder:

```sh
cernanto git restore examples/basics/usher --merge --to ./merge -n dana
```

`--merge` changes nothing on the plane. It merges three versions of the source the way git merges text: the version both changes started from, the version running here, and the repository's version. It does the same for each file the source names. It writes the result into the folder, with git's own conflict markers around anything it couldn't merge.

Open the merged source and resolve what's between the markers. Only then deploy it from that folder, which compiles it, and declare that what runs here now is the version that stands:

```sh
cd merge
cernanto deploy -n dana examples/basics/usher
cernanto git restore examples/basics/usher --ours -n dana
cernanto git commit -m "both changes to the usher" -n dana
```

`--ours` keeps the version running here, and the next commit takes it. `--theirs` lands the repository's version instead, but only a version that's fit to land. If that commit holds a source with no package, the plane refuses `--theirs` and the agent stays as it was. Both options name the commit that the last pull or merge offered for that agent, and the command prints that commit before it acts. The plane refuses the choice for any other commit.

When the server can't merge a pull request, bring the other branch in with `cernanto git merge <branch> -n dana`:

- The plane refuses the merge while anything here isn't committed, or while an agent left by a pull is still unsettled.
- What only the other branch changed is deployed.
- If nothing needs settling, the merge makes its own commit in the same step, with two parents and git's merge of the files.
- An agent that both branches changed waits for `--ours` or `--theirs`, as above. Once each one is settled, your next commit is the merge commit.
- `cernanto git merge --abort -n dana` drops a pending merge and restores what it changed.
- If the plane refuses one of these steps, the merge keeps waiting until you run the command again.

One kind of merge is refused before it changes anything: both branches changed the same lines of a file, and this branch's change was committed with no package. The refusal names the paths to fix in the repository itself.

## A source with no package

A teammate may fix a sentence in the git server's own editor, or hand you a repository of sources alone. Such an agent isn't fit to land, so a pull names it and leaves it running as it was. In a namespace you write in, one command compiles it, and it's the only command of the group that compiles:

```sh
cernanto git deploy -n dana
cernanto git commit -m "compile the new greeting" -n dana
```

`cernanto git deploy` runs the plane's usual compile and deploy from the source the namespace's commit holds. It compiles the agents you name, or every agent of the commit that isn't fit, and takes minutes per agent.

- It won't compile over an agent that was changed here. Commit that change first, or discard it with `cernanto git restore <agent> --discard -n dana`.
- A namespace that follows refuses it, because what runs there is compiled elsewhere.

The commit afterwards puts the new package beside the source, and from then on every other namespace lands that agent with nothing compiled. In the web UI, this is **Deploy** under **Not fit to land**, the only button on the screen that compiles.

## Beside a folder of your own

If your team writes agents in a folder under git and deploys from it, keep doing that. You then have two working trees and two commands: `git pull` updates the files in your folder, and `cernanto git pull` updates what runs in a namespace. Use `cernanto git` for the namespaces nobody deploys into from a folder, such as production following its branch, or the namespace of a colleague who works in the web UI. An agent you deploy from a folder into a connected namespace shows there as not committed, like any other change made in it.

A package is checked against its source, and against every file the source names, by their exact bytes. Git for Windows rewrites line endings at checkout unless the repository says not to, and every agent would then read as changed in that folder. Put these two lines in the repository's `.gitattributes`:

```text
* -text
*.cern binary
```

The plane's own git reads a commit as the same bytes on every system, whatever the attributes say, so these lines are for the folders people clone.

A commit can carry the workspace's agents, notebooks and [initial interface providers](../write/INTERFACES.md#initial-providers-for-a-workspace). Git never exports the namespace’s settings, logins, traces or agent memory. A clone into an empty namespace applies the declared provider names once, preserving any choice already there. A pull, sync, switch or restore leaves settings alone. Before you delete a namespace, disconnect it with `cernanto git remote remove -n <namespace>`. Every agent keeps running after a disconnect.

## Recorded: production followed dev's branch

On 2026-12-07 we recorded this road on our development plane, the local plane `cernanto dev` runs. We used two namespaces made for the recording and deleted afterwards. The repository was a bare git repository on the plane's own machine, `desk.git`, given by its full path, so it needed no login. It held the counter from the basics examples at commit `0121aca`.

Production cloned it to follow, with a look every minute and no webhook: `cernanto git clone <path>/desk.git --branch main --follow --sync-policy automated --sync-interval 1m -n docs-git-prod`. That landed the counter. Dev cloned it to write, with its commits carrying `Docs Demo`. From the examples' folder, `cernanto deploy -n docs-git-dev examples/basics/formal examples/basics/greeting` landed the formal module and the greeting interface with nothing to compile. The usher landed with them; it implements that interface by greeting a visitor with the counter's next number. One commit took all three:

```text
$ cernanto git commit -m "add the greeters" -n docs-git-dev
namespace docs-git-dev
committed 1efe9e9, pushed to main
whole          every agent of 1efe9e9 is fit to land
level with 1efe9e9   ready
```

That ended at 12:59:23. We checked production every ten seconds. It was still at `0121aca` at 12:59:33 and at `1efe9e9` at 12:59:44, and its status put the sync 17 seconds after the push:

```text
$ cernanto git status -n docs-git-prod
desk   follows main of <path>/desk.git
at 1efe9e9   add the greeters   Docs Demo   2026-12-07 12:59:23
0 not committed   ready
sync policy   automated, a look every 1m
sync status   Synced to main (1efe9e9)   as of 12:59:40
```

With no webhook, that sync came at the timer's next look. The 17 seconds is simply where that look fell within its minute. With a webhook, a push starts the sync right away. At 13:00:06, production's usher answered a call:

```text
$ cernanto call -n docs-git-prod examples/basics/usher greet name=Ada
{"greeting":"Good day, Ada. You are number 1."}
```

Then we made a change by hand in production: `cernanto delete -n docs-git-prod examples/basics/usher`. For nearly three minutes of looks the branch didn't move, so no look started a sync. The usher stayed gone, and the status said `OutOfSync from main (1efe9e9)`. A sync we started by hand brought it back at 13:03:43:

```text
$ cernanto git sync -n docs-git-prod
namespace docs-git-prod
desk   main   1efe9e9..1efe9e9
plan      1 to land
landed examples/basics/usher
level with 1efe9e9   starting: examples/basics/usher
```

Last, dev retired the usher with `cernanto delete -n docs-git-dev examples/basics/usher` and `cernanto git commit -m "retire the usher" -n docs-git-dev`, pushed as `a3a11a3` at 13:03:56. Production was first seen at `a3a11a3` at 13:04:47, 51 seconds later and again at a look of the timer, and the usher was no longer listed. The plane adds to the history the namespaces level with each commit, and both namespaces appeared on `a3a11a3`. The status of every namespace agreed:

```text
$ cernanto git log --graph --all -n docs-git-dev
* a3a11a3  retire the usher  main [docs-git-dev, docs-git-prod]  Docs Demo  2026-12-07 13:03:55
* 1efe9e9  add the greeters                                      Docs Demo  2026-12-07 12:59:23
* 0121aca  the counter                                           Docs Demo  2026-12-07 12:58:20
$ cernanto git status -A
NAMESPACE         REPOSITORY  ON                    AT       SYNC    NOT COMMITTED  TO PULL  READY
docs-git-dev      desk        main                  a3a11a3  none    0              0        ready
docs-git-prod     desk        main                  a3a11a3  Synced  0              0        ready
```

## Where it stops

A look syncs only when the branch has moved. The source says a look makes the sync "Where the branch is at another commit than the namespace's level", and the compile wrote that as one comparison in `lookOne`:

```ts
if (seen.commit !== undefined && seen.commit !== rec.level) {
```

So a change made by hand in a namespace that follows stays until the next sync: when the branch moves, or when a person runs `cernanto git sync`. In the source's words, such a change "is no look's to take back: only the next commit does, or a sync that a person asks for". Until then the status says `OutOfSync`, as it did while the usher was gone.

The recording also used a repository on the plane's own machine. A token and the three browser sign-ins have been tested against stand-in servers. A key's full round trip hasn't reached an ssh server yet. None of them has been tested against the real GitHub, GitLab or Bitbucket.

## Try it

With a clone of the Cernanto repository and the cli, you can read the usher's package with no plane at all. From the clone's root, print its source, the code the compile wrote, and the tests a second session wrote:

```sh
cernanto source agents/examples/basics/.cern/usher.cern
cernanto compiled agents/examples/basics/.cern/usher.cern
cernanto tests agents/examples/basics/.cern/usher.cern
```

Then repeat the recording with a bare repository of your own. You need `cernanto dev` running ([Quickstart](../../README.md#quickstart)) and `git` 2.31 or later. Use a shell on macOS or Linux, and start from `agents/` in that clone:

```sh
git init --bare --initial-branch=main ~/desk.git
cernanto namespace create desk-dev
cernanto git clone ~/desk.git -n desk-dev
cernanto git remote set --name "Your Name" --email you@example.com -n desk-dev
cernanto deploy -n desk-dev examples/basics/counter
cernanto git commit -m "the counter" -n desk-dev
cernanto namespace create desk-prod
cernanto git clone ~/desk.git --branch main --follow --sync-policy automated --sync-interval 1m -n desk-prod
```

Now make a change in dev and leave production alone. Read the history until `desk-prod` appears beside the new commit, then call production's usher:

```sh
cernanto deploy -n desk-dev examples/basics/formal examples/basics/greeting
cernanto git commit -m "add the greeters" -n desk-dev
cernanto git log --graph --all -n desk-dev
cernanto call -n desk-prod examples/basics/usher greet name=Ada
```

To clean up, disconnect each namespace and delete it by name:

```sh
cernanto git remote remove -n desk-prod
cernanto namespace delete desk-prod
cernanto git remote remove -n desk-dev
cernanto namespace delete desk-dev
```

The bare repository stays in `~/desk.git` until you remove it yourself.

Then ask two questions of your own production today: which commit does it run, and does anything run there that no commit holds? Here, one line of `cernanto git status -A` names the commit, under AT, and for a namespace that follows, SYNC says whether what runs still matches it. For a namespace you write in, `cernanto git status -n <namespace>` lists what isn't committed and what is in both.

## Where to go next

- [The web UI](../UI.md#git), for each part of the Git screen.
- [Run staging beside production with namespaces](../NAMESPACES.md), for what each namespace keeps.
- [Versions side by side](../inside/VERSIONS-SIDE-BY-SIDE.md), for the calls in flight when a sync lands a new version.
- [Accounts and sign-ins](../write/ACCOUNTS-AND-SIGN-INS.md), for how the plane asks for an account and keeps it.
- [The webhook relay](../write/WEBHOOK-RELAY.md), for the address a push is posted to.
- [Running a plane on your own servers](../RUNNING-A-PLANE.md#git), for git on every server of a plane.
- [The cli's commands](CLI.md#cernanto-git), for every option of the `git` group.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
