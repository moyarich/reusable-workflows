# Reusable Workflows

Reusable GitHub Actions workflows for building, testing, releasing, publishing, and maintaining projects across repositories.

**Standardize your automation without duplicating configuration.** Use ready-made workflows for continuous integration, GitHub Pages deployment, release management, package publishing, and automated CI recovery.

## Features

- **Continuous Integration** — Run focused, independent CI checks using repository-specific `ci_*` workflows.
- **GitHub Pages** — Build and deploy documentation, playgrounds, and static sites.
- **Release Management** — Prepare release drafts, manage versioned releases, and coordinate release workflows.
- **Package Publishing** — Publish packages to supported npm registries, including multi-package workspaces.
- **CI Recovery** — Detect eligible workflow failures and support guarded, automated remediation.
- **Repository Automation** — Reuse common maintenance and development workflows across projects.
- **Workflow Caller Synchronization** — Distribute reviewed caller YAML from a source repository to allowlisted destinations using per-repository configuration and destination pull requests.

## Quick Start

Add a workflow to your repository's `.github/workflows/` directory:

```yaml
name: CI

on:
  push:
  pull_request:

jobs:
  ci:
    uses: moyarich/reusable-workflows/.github/workflows/reusable_actionlint.yml@v0
```

This example calls the reusable Actionlint workflow on pushes and pull requests.

### Versioning

Choose how your repository receives workflow updates:

- `@v0` — Follow compatible updates within the v0 release series.
- `@v0.2.2` — Pin to a specific published release.
- `@<commit-sha>` — Pin to an immutable commit for maximum reproducibility.

For additional configuration, permissions, and workflow inputs, see the [Getting Started guide](docs/01-getting-started/page.mdx).

## Documentation

**[Explore the documentation](https://moyarich.github.io/reusable-workflows/)**

| Resource                                                      | Description                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Getting Started](docs/01-getting-started/page.mdx)           | Set up your first reusable workflow.                                      |
| [Available Workflows](docs/02-workflows/page.mdx)             | Discover workflows by purpose and capability.                             |
| [Workflow Reference](docs/03-reference/01-workflows/page.mdx) | Explore supported inputs, secrets, permissions, and outputs.              |
| [Examples](examples/)                                         | Browse practical, copyable workflow configurations.                       |
| [Release Preparation](docs/release-preparation.md)            | Prepare workspace release PRs using native or opt-in Changesets planning. |
| [Release Drafter](docs/release-drafter-dispatch/page.mdx)     | Configure release drafting and synchronization.                           |
| [CI Self-Healing](examples/ci-self-heal/page.mdx)             | Explore automated CI recovery and safeguards.                             |

## Copy workflow callers

The copier implementation and reusable workflow live here; the **authoritative** [copier configuration](https://github.com/moyarich/reusable-workflows-callers/blob/main/.github/copy-files-config.yml), [dispatch workflow](https://github.com/moyarich/reusable-workflows-callers/blob/main/.github/workflows/copy-files-to-another-repository.yml), and [choice synchronization](https://github.com/moyarich/reusable-workflows-callers/blob/main/.github/workflows/sync_copy-destination-choices.yml) live in `reusable-workflows-callers`. The local `.github/copy-files-config.yml` is an intentionally empty compatibility shell, not an inventory. The reusable copier checks out the caller-owned configuration for planning and generating workflow copies. Destination repositories receive neither the copier dispatcher nor its sync workflow. See the [copy files guide](docs/02-guides/copy-files-to-another-repository.md).

## Releases

See the [Changelog](CHANGELOG.md) for changes between versions or browse [GitHub Releases](https://github.com/moyarich/reusable-workflows/releases) for published releases.

For contributor guidance and advanced repository configuration, see the [Maintainer Documentation](docs/04-development/04-maintainer-and-advanced-workflows/page.mdx).

## TypeScript workspaces and CLI

The npm workspace includes `packages/workspace-tools` for `@moyarich/workspace-tools` and `apps/playground`. Action manifests live in `packages/actions/actions/`; root `actions/` is generated. The CLI bundles the Commander-based browser extension publisher into a standalone npm executable.

```bash
npm run build:cli
npm run build:package
node packages/workspace-tools/dist/bin/reusable-workflows-cli.mjs --help
```

GitHub Action bundles are generated by the `@moyarich/vite-github-actions` plugin, maintained in [vite-github-actions](https://github.com/moyarich/vite-github-actions), and output to the existing `actions/dist/*.mjs` paths.

> The Git-sourced Vite plugin is used until its npm registry release is available. Publishing the CLI to npm is a separate release action.
