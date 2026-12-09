# Setup Workspace Tools

Install the `@moyarich/workspace-tools` package for GitHub Actions. Reusable workflows initialize the package once per job, then invoke package-owned actions instead of executing distribution files directly.

## Source selection

An empty input or `auto` selects the revision of reusable-workflows containing this action. Remote actions resolve their action ref; local actions resolve the checkout commit. Explicit sources are never silently replaced.

| Source                              | Behavior                                                  |
| ----------------------------------- | --------------------------------------------------------- |
| `auto`                              | Resolve the action revision (default behavior).           |
| `checkout:current`                  | Build the Workspace Tools package in the caller checkout. |
| `checkout:upstream;branch:<branch>` | Fetch and build an upstream branch.                       |
| `checkout:upstream;tag:<tag>`       | Fetch and build an upstream tag.                          |
| `checkout:upstream;sha:<sha>`       | Fetch and build an exact upstream commit.                 |
| `registry:npm:latest`               | Install the npm latest dist-tag.                          |
| `registry:npm:<version>`            | Install an explicit npm version.                          |

Checkout sources are built, packed and installed into an isolated consumer prefix. Registry sources are installed into the same prefix. Both expose the installed package's npm executables on PATH.

## Usage

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: moyarich/reusable-workflows/actions/setup-workspace-tools@main
  - uses: moyarich/reusable-workflows/actions/discover-packages@main
    with:
      use-workspaces: "true"
```

Use the same revision for both actions. For reproducible builds, pin the actions to an exact commit.

## Inputs

| Input                    | Default                                               | Description                              |
| ------------------------ | ----------------------------------------------------- | ---------------------------------------- |
| `workspace-tools-source` | Empty (automatic)                                     | Package installation source.             |
| `build-command`          | `npm run build --workspace @moyarich/workspace-tools` | Build command for checkout sources only. |

## Outputs

| Output        | Description                               |
| ------------- | ----------------------------------------- |
| `bin-dir`     | Installed package's CLI bundle directory. |
| `package-dir` | Installed package directory.              |
| `source`      | Resolved installation source.             |

## Requirements

- Checkout-based installation requires the Workspace Tools package at `packages/workspace-tools` in the selected repository.
- Nested workflows forward explicit source overrides unchanged.
- Publishing credentials, permissions and job orchestration remain the responsibilities of the calling workflow.
