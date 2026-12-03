# Release preparation for npm workspaces

Two new reusable workflows:

1. reusable_release-prepare-pr.yml selects publishable npm workspaces, bumps versions, updates internal dependency ranges and the lockfile, and creates a reviewed release PR. The proposed manifest is uploaded as an Actions artifact, not committed.
2. reusable_release-verify-preparation.yml derives the final approved package versions from the merged changes to publishable workspace package.json files. Manual changes made to the PR are therefore respected.

## Caller example: Console

Create a manual prepare-release.yml workflow in the calling repository:

```yaml
name: Prepare Release
on:
  workflow_dispatch:
    inputs:
      package:
        type: string
        default: all
      version-bump:
        type: choice
        options: [patch, minor, major]
        default: patch
      dry-run:
        type: boolean
        default: true
permissions: {}
jobs:
  prepare:
    permissions:
      contents: write
      pull-requests: write
    uses: moyarich/reusable-workflows/.github/workflows/reusable_release-prepare-pr.yml@main
    with:
      package: ${{ inputs.package }}
      version-bump: ${{ inputs.version-bump }}
      dry-run: ${{ inputs.dry-run }}
    secrets:
      workflow-token: ${{ secrets._WORKFLOW_TOKEN }}
```

Use a GitHub App installation token or PAT with contents/pull-request write permissions. A PR pushed using only the default GITHUB_TOKEN does not trigger ordinary PR CI; a dedicated workflow-token enables CI. No token is required in dry-run.

Create a merge trigger in the calling repository:

```yaml
name: Validate Merged Release
on:
  pull_request:
    types: [closed]
    branches: [main]
permissions: {}
jobs:
  validate:
    if: ${{ github.event.pull_request.merged && startsWith(github.event.pull_request.head.ref, 'release/prepare-') }}
    permissions:
      contents: read
    uses: moyarich/reusable-workflows/.github/workflows/reusable_release-verify-preparation.yml@main
```

## Select the release preparation engine

The reusable workflow accepts an optional `release-engine` input. The default `native` retains existing behavior. Use `changesets` to delegate stable release planning and dependency propagation to the internal Changesets engine in Workspace Tools, without installing the Changesets CLI or creating a .changeset directory in the caller repository.

```yaml
jobs:
  prepare:
    permissions:
      contents: write
      pull-requests: write
    uses: moyarich/reusable-workflows/.github/workflows/reusable_release-prepare-pr.yml@main
    with:
      package: all
      release-engine: changesets
      version-mode: auto
      dry-run: true
```

| New input        | Type   | Default | Purpose                                                                   |
| ---------------- | ------ | ------- | ------------------------------------------------------------------------- |
| release-engine   | string | native  | Select native or changesets                                               |
| changesets-state | string | empty   | Optional JSON publication state and approved targets; requires changesets |

Stable auto/bump modes use Changesets. Exact, package-json and prerelease modes retain the native resolver; state JSON is rejected in native-only modes. The workflow checks out Workspace Tools from main and builds the CLI. The dependency [Workspace Tools PR #158](https://github.com/moyarich/workspace-tools/pull/158) must land before using the new engine.

By default the engine queries configured npm registries for stable published versions. Registry failures do not imply first publication. Supply verified state explicitly when needed:

```yaml
with:
  package: "@example/core"
  release-engine: changesets
  version-mode: bump
  version-bump: minor
  changesets-state: |
    {
      "publishedVersions": {
        "@example/core": "1.2.0"
      },
      "approvedTargets": {
        "@example/core": "1.3.0"
      }
    }
  dry-run: true
```

Replace the illustrative package and versions with actual verified values; publishedVersions, when supplied, must include all eligible publishable packages. Null denotes confirmed unpublished. The state may also include excludedPending for reviewed unrelated pending packages and changelogs for reviewed notes. Do not embed registry credentials in state JSON.

### Changelog support and current boundaries

The state JSON is forwarded to Workspace Tools unchanged via a temporary file. For example, a changelogs entry can supply reviewed notes:

```yaml
with:
  package: "@example/core"
  release-engine: changesets
  changesets-state: |
    {
      "changelogs": {
        "@example/core": {
          "notes": "### Added\n\n- Add public API."
        }
      }
    }
  dry-run: true
```

This uses the CLI's default file output; it may create or update a changelog in the runner checkout. Dry-run here means no branch or PR is created; the workflow still applies the plan locally and uploads its manifest artifact.

Workspace Tools also implements --changelog, --changelog-from-git, and --changelog-output (file, stdout, json). **Those flags are not exposed by this reusable workflow yet.** Fileless Markdown/JSON output and automatic Git-derived notes are available through direct CLI usage, not through the current workflow input interface. The manual release-create-pr.yml caller also has not yet exposed the two new reusable inputs. Consumers can opt in by calling the reusable workflow directly.

See [Workspace Tools PR #158](https://github.com/moyarich/workspace-tools/pull/158) for CLI usage and supported changelog formats. The existing release manifest schema and merged-PR verification remain unchanged.

## Publication boundary

These two workflows prepare and verify; they intentionally do NOT automatically release or publish yet. The follow-up orchestration must gate publication on the validated merge SHA and exact approved package set, then reuse the existing workspace release and staged npm publish jobs. Never publish all workspace packages for a PR that approved only a subset. Keep manual Release and Publish workflows as recovery options.

Preparation is reviewable and uses a fresh branch per run; it never force-pushes a reviewed branch. Dry-run is the default.

## Review a release without changing versions

Set `version-mode: package-json`, `create-pr-without-version-changes: true`, and `dry-run: false` in the Release: Create Pull Request workflow to open an editable release PR from the target branch even when every selected version already matches. Edit README files, changelogs, code, or tests on that branch before merging. The default `create-pr-without-version-changes: false` still skips PR creation when there are no changes; dry runs never create a branch or PR.

For a no-change preparation, the workflow commits or updates `.github/release-review.md` with the preparation run, attempt, and UTC timestamp. This supplies a real file difference for GitHub. Once other changes exist, you may remove the marker (or restore its base version) before merging. If retained, it remains a small informational file; it does not select packages or control publication. The PR description still holds the package selection, and the merge verifier reads final package versions from the merged tree.

## Updating an existing release PR

The proposed manifest artifact is informational and may become stale after manually editing the PR. Never publish directly from that artifact. The merge verifier derives approved package versions from the **final merged package.json changes** so manual amendments take precedence. Release branches may be updated from main; changes must pass CI again. The verifier compares the final merged tree directly against the PR base SHA reported by GitHub, excluding unrelated main-branch changes. End-to-end validation is still required for squash, merge-commit, and rebase strategies before production activation.
