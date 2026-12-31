# Run staging beside production with namespaces

[Documentation](README.md) · [Project README](../README.md)

Give staging and production separate namespaces on the same plane. You can also give each engineer or team a namespace of their own. The same agent IDs work in every copy. Since the source names agents by ID without specifying a namespace, you can deploy the same workspace unchanged.

**Choose a separate plane if you need separate operator permissions.** An operator token works across all namespaces on a plane. A namespace also shares the host's network and resources. See [Limits of a namespace](#limits-of-a-namespace).

Every plane has two permanent namespaces, `default` and `cernanto`. Commands use `default` unless you choose another namespace for a command or in your context. You can deploy and call your first agent without choosing a namespace.

## Deploy a copy into staging

Suppose your `payments/` agents run in `default` for production. The agent `payments/reconcile` calls `payments/ledger`, and you want to test new matching rules in `payments/reconcile`. Run `cernanto namespace` to see which namespaces exist and how many agents each contains. Create the staging namespace before you deploy into it.

```sh
cernanto namespace
cernanto namespace create staging
cernanto deploy -n staging payments/
cernanto call -n staging payments/reconcile run
cernanto ls -A
```

You don't need to put `staging` in your source. When `payments/reconcile` calls `payments/ledger` by ID, the runtime finds the copy of `payments/ledger` in `staging`. When the change is ready for production, run `cernanto deploy -n default payments/`. Naming `default` sends the deploy there even if your context is set to `staging`.

If you keep your agents in Git, you can automate that last step. Connect each namespace to the repository, commit the version running in staging and have production follow a branch. Production deploys each commit on that branch in full without recompiling. See [Deploy a namespace from Git](run/GIT.md).

<a id="where-an-agent-id-leads"></a>

## How the runtime resolves an agent ID

`cernanto` holds the platform's agents. Every namespace shares them under `cernanto/`, and `cernanto ls -n cernanto` lists them. A `Uses:` line or a call can reach only agents in the same namespace or those shared agents. An interface's implementor comes from the same two places.

## What each copy keeps

- Each copy has its own **settings and logins**. Staging can use a provider's test account while production uses its live account.
- Each copy keeps its own **memory and journals**.
- A call made in staging shows in staging's **traces**.
- Each copy's **webhook address** ends with its namespace and agent id, as in `.../default--examples--basics--hook` for `examples/basics/hook` in `default`.

## Choose a namespace in the CLI

Put `-n <namespace>` after the verb to choose where a command acts. The folder argument in `cernanto deploy -n staging payments/` deploys every agent under `payments/`. To deploy one agent by id, run `cernanto deploy -n staging payments/reconcile`.

`cernanto ls -n staging` lists staging's agents. `cernanto ls -A` lists the agents in every namespace at once. You can't combine `-A` with a specific agent.

To keep working in staging, run `cernanto context -n staging`. A bare `cernanto ls` now lists staging's agents. Use `cernanto context -n default` to switch back. When the CLI prints a command for you to paste, it includes `-n` whenever a bare command would act elsewhere.

## Namespace names and deletion

A namespace name is one segment of at most 63 characters. Use lowercase letters and digits, with single hyphens allowed between them, as in `team-risk`. If you mistype the namespace after `-n`, agent and login commands report an unknown namespace. Check the spelling before you use the suggested command. For example, if you type `cernanto ls -n stagin` and meant `staging`, the suggestion would create `stagin`.

```text
no namespace "stagin" on this plane: cernanto namespace create stagin
```

When you finish testing, disconnect any linked Git repository first with `cernanto git remote remove -n staging`. Then run `cernanto namespace delete staging` to remove everything in the namespace. The CLI lists the agents, settings, logins and notebooks as it removes them. It removes the namespace name last.

## Namespaces in the web UI

The web UI shows one namespace at a time, named in the top bar beside the plane. The namespace is part of the page's address, so a link opens the same place for a colleague. The selection applies to the whole page.

- The agent list and the Overview show the selected namespace.
- When you open an agent, its settings and logins belong to that copy.
- A draft belongs to the selected namespace and deploys into it.
- The coding assistant's conversation stays in that namespace.

Open the menu in the top bar to see the namespaces with their agent counts, including the platform's `cernanto`. Choose **All namespaces** to list the whole plane, grouped by namespace.

![The namespace menu open in the top bar, on the namespace staging](pictures/cernanto-ui-namespace-menu-light.webp)

Choose **+ New namespace** at the bottom of the menu to create one. If you're viewing a namespace someone created, the option just above it lets you delete that namespace. For example, **Delete staging** asks you to confirm once and shows how many agents will be removed.

See the [web UI guide](UI.md#namespaces) for the view across all namespaces, what happens when a link names a missing namespace and how the browser remembers each namespace's screen.

## Namespaces in the plane's API

Every operation in the plane's OpenAPI document that names an agent accepts `namespace`. If you omit it, the operation uses `default`. To list results across all namespaces, pass `allNamespaces` to operations such as `ls`, `calls` and `configList`. You can't combine it with a named agent. Responses include each agent's namespace alongside its ID.

## Limits of a namespace

An agent ID in staging resolves within staging, which helps prevent accidental calls to production. Namespaces have no separate quotas, network rules or access permissions. An operator's token works in every namespace on the plane. [Running a plane](RUNNING-A-PLANE.md#namespaces) explains what happens to settings when the namespace doesn't exist.

---

Copyright (c) 2026 Cernanto. This document is licensed under the Apache License, Version 2.0.
