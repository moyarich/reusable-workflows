# Reusable Workflows

Reusable GitHub Actions workflows for building, testing, releasing, publishing, and maintaining projects across repositories.

**Standardize your automation without duplicating configuration.** Use ready-made workflows for continuous integration, GitHub Pages deployment, release management, package publishing, and automated CI recovery.

## Features

- **Continuous integration** — Validate workflows, Node.js packages, installable tarballs, formatting, browser tests and Storybook, with optional cross-platform npm checks.
- **GitHub Pages** — Build and deploy documentation, playgrounds and static sites.
- **Release preparation** — Preview and review package or repository releases in editable pull requests before publishing.
- **Release management** — Reconcile GitHub Release drafts, preserve reviewed notes, and finalize releases after required publication checks pass.
- **Package and extension publishing** — Publish npm workspaces in dependency order, VS Code extensions to Marketplace or Open VSX, and browser extensions to configured Chrome and Firefox stores.
- **Release recovery** — Preview recovery operations and restore verified release assets without replacing published content silently.
- **CI recovery** — Propose guarded repairs for supported workflow failures.
- **Workflow caller synchronization** — Distribute reviewed caller workflows to configured repositories through pull requests.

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

- `@v0` — Follow the moving v0 release alias. Review the changelog before adopting updates, since pre-1.0 releases may change interfaces.
- `@v0.2.2` — Pin to a specific published repository release.
- `@<commit-sha>` — Pin to an immutable commit for maximum reproducibility.

Only `reusable_*` workflow files are supported cross-repository workflow entry points. The caller supplies required inputs, secrets and permissions. Use `@main` only to test unreleased changes.

For additional configuration, permissions, and workflow inputs, see the [Getting Started guide](docs/01-getting-started/page.mdx).

## Prepare and publish releases

Use the distributed `release-prepare-pr.yml` caller from [reusable-workflows-callers](https://github.com/moyarich/reusable-workflows-callers) in your repository.

1. Select a **repository** or **package** release target. Repository releases create a source tag and GitHub Release without publishing an npm package. Package releases select an artifact type and publication destinations separately.
2. Preview the release with dry-run enabled. Review the proposed versions, dependency updates and release notes.
3. Disable dry-run to open a preparation PR. Distributed callers enable `create-pr-without-version-changes` by default, so you can also review documentation or changelog changes without bumping versions.
4. Review and merge the preparation PR. Release preparation itself does not publish anything; use the appropriate release workflow and verified merge revision to draft or publish the approved selection.
5. For package releases, required registry checks must succeed before finalizing the GitHub Release. Optional destinations are reported separately.

Configure publication destinations and credentials using the supported caller inputs and secrets. Dependency installation settings are separate from publication registry settings. See the [release preparation guide](docs/release-preparation.md) and [workflow reference](docs/03-reference/01-workflows/page.mdx).

## Choose a workflow

Use the distributed caller templates for ready-to-run workflows, or call a reusable workflow directly from your own jobs.

| Goal                                      | Reusable workflow                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Validate GitHub Actions                   | [Actionlint](.github/workflows/reusable_actionlint.yml)                                                                                   |
| Check npm package contents                | [npm package lint](.github/workflows/reusable_ci_npm-package-lint.yml)                                                                    |
| Test packages on Linux, Windows and macOS | [Cross-platform npm CI](.github/workflows/reusable_ci_npm-cross-platform.yml)                                                             |
| Run browser or component checks           | [Playwright](.github/workflows/reusable_ci_playwright.yml) / [Storybook](.github/workflows/reusable_ci_storybook.yml)                     |
| Deploy a static site                      | [GitHub Pages](.github/workflows/reusable_github-pages.yml)                                                                               |
| Discover workspace packages               | [Package discovery](.github/workflows/reusable_discover-packages.yml)                                                                     |
| Publish npm packages                      | [Single package](.github/workflows/reusable_npm-publish.yml) / [Workspace publishing](.github/workflows/reusable_bulk-npm-publish.yml)    |
| Publish extensions                        | [VS Code](.github/workflows/reusable_vscode-publish.yml) / [Browser extensions](.github/workflows/reusable_browser-extension-publish.yml) |
| Recover original release assets           | [Asset backfill](.github/workflows/reusable_release-backfill-assets.yml)                                                                  |

For package discovery, use the `matrix` output for downstream matrix jobs. The `packages` output is a structured report containing `included`, `filtered` and `total`.

## Documentation

**[Explore the documentation](https://moyarich.github.io/reusable-workflows/)**

| Resource                                                      | Description                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| [Getting Started](docs/01-getting-started/page.mdx)           | Set up your first reusable workflow.                         |
| [Available Workflows](docs/02-workflows/page.mdx)             | Discover workflows by purpose and capability.                |
| [Workflow Reference](docs/03-reference/01-workflows/page.mdx) | Explore supported inputs, secrets, permissions, and outputs. |
| [Examples](examples/)                                         | Browse practical, copyable workflow configurations.          |
| [Release Preparation](docs/release-preparation.md)            | Prepare repository and package release review PRs.           |
| [Release Drafter](docs/release-drafter-dispatch/page.mdx)     | Configure release drafting and synchronization.              |
| [CI Self-Healing](examples/ci-self-heal/page.mdx)             | Explore automated CI recovery and safeguards.                |

## Copy workflow callers

Browse the [caller templates](https://github.com/moyarich/reusable-workflows-callers) to add ready-to-use CI, release and publishing workflows to your own repository. The caller repository also provides configuration-driven synchronization to allowlisted destinations through reviewable pull requests.

When upgrading from older releases, synchronize the current caller templates and migrate legacy release preparation workflows to `release-prepare-pr.yml`. Review the updated inputs, secrets and workflow references before merging. See the [copy files guide](docs/02-guides/copy-files-to-another-repository.md).

## Releases

See the [Changelog](CHANGELOG.md) for changes between versions or browse [GitHub Releases](https://github.com/moyarich/reusable-workflows/releases) for published releases.

The repository release version (`v0.x.y`) controls reusable workflow references and is independent of the npm version of `@moyarich/workspace-tools`. Do not use npm package tags to reference reusable workflows.

## Workspace Tools

The independently versioned [`@moyarich/workspace-tools`](packages/workspace-tools/) CLI provides workspace discovery, package validation and release tooling. See its [changelog](packages/workspace-tools/CHANGELOG.md) for package-specific changes. Reusable workflows install version-matched Workspace Tools automatically. When composing standalone package-dependent actions directly, invoke `actions/setup-workspace-tools` first using the same action revision. See the [actions documentation](packages/actions/README.md) for an example. The actions distribution no longer includes a duplicate Workspace Tools CLI.

For contributor guidance, local builds and advanced repository configuration, see the [Maintainer Documentation](docs/04-development/04-maintainer-and-advanced-workflows/page.mdx).
