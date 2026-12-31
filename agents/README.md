# Cernanto agents

Run `cernanto ui` and choose **default → Notebooks → Welcome**. Read a short program in English, inspect its TypeScript and find out which ticket comes out of the machine after a crash.

| I want to…                      | Start here                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Learn the language              | [Welcome and the installed workshops](notebooks/README.md)                                                              |
| Solve a specific problem        | [Examples](examples/notebooks/index.md) · Try [Support follow-up](examples/notebooks/support-follow-up.md)              |
| Run a complete business process | [Solutions](solutions/notebooks/index.md) · Start with [a supplier’s invoice](solutions/notebooks/supplier-invoices.md) |

[Lesson 7](notebooks/menu.md) opens either optional collection from Git in a separate namespace.

## From a terminal

In this checkout, run commands from `agents/`, the folder containing this file and `cernanto.json`. Each notebook is Markdown. When you copy a command, leave out the `$` prompt. If a call ends in `&`, you can also run it in a second terminal without the `&`.

The Examples and Solutions branches both use `notebooks/data/` for their inputs. If you run those commands from `agents/` in this checkout, use `examples/notebooks/data/` for Examples and `solutions/notebooks/data/` for Solutions. For the installed lessons, keep `notebooks/data/`.

The filename without `.cern.md` is the agent ID. Browse the [basics](examples/basics/README.md), [sandbox](examples/sandbox/README.md), [workflows](examples/workflows/README.md), [connections](examples/connections/README.md) and [interfaces](interfaces/README.md). Use simulated accounts for practice.

## The two interfaces

[Mail and chat](interfaces/README.md) let the same workflow use a simulated or connected provider. [Provider settings](examples/workflows/PROVIDERS.md) explain the scope of a change.

## The same agents from the registry

To try a published example, run `cernanto deploy examples/basics/counter`. For an editable copy, run `cernanto registry get examples/basics/counter` in a separate workspace and use a fresh namespace. [Registry guide](../docs/write/SEARCH-AND-REGISTRY.md) · [Write an agent](../docs/WRITING-AGENTS.md)
