# Cernanto solutions

Open **Notebooks → Solutions** in this namespace. Start with [Mira's refund](notebooks/solutions/returns.md) or choose from [all the stories](notebooks/index.md).

[Compare 1,000 campaigns](notebooks/solutions/campaign-optimization.md) or [review a redacted export locally](notebooks/solutions/data/campaign-local.md).

Use a fresh namespace for the simulated companies. The first installation selects the providers in [cernanto.json](cernanto.json), including mail and chat. All records are synthetic.

In a freshly unpacked copy of this workspace without a Git history, run these commands here with a running plane. Pick a different name in the clone command if the namespace already exists.

```sh
git init -b main
git add cernanto.json interfaces solutions notebooks
git -c user.name="Local Demo" -c user.email=demo@example.com commit -m "Install the solution workspace"
cernanto git clone "$PWD" --branch main --follow -n solutions
```

Use a CLI and plane with workspace defaults support. A successful clone also installs the notebooks. Check the provider with `cernanto config -n solutions solutions/shared/purchase-evidence default`. In a fresh copy it should be `solutions/shared/purchasing`.

Keep pilots in a separate namespace. Replaying a notebook or updating the workspace preserves your provider choices. See `agents/solutions/connections/BINDINGS.md` in the full checkout for the corresponding company providers and their verification status.
