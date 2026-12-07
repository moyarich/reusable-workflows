# Changelog

User-facing changes to the reusable workflows and standalone GitHub Actions published by this repository are documented here.

## Unreleased

### Upgrading your workflows

- **Update distributed callers.** Synchronize the latest [caller templates](https://github.com/moyarich/reusable-workflows-callers). Replace the old release preparation callers with `release-prepare-pr.yml` and update references to the renamed automatic repository and package draft workflows.
- **Keep workflow and package versions separate.** Reference reusable workflows with repository release tags (for example, `@v0`), not Workspace Tools npm versions. Normal callers do not need to install Workspace Tools separately.
- **Check discovery output consumers.** The `packages` output of `reusable_discover-packages.yml` is now a structured report. Read `included` for matching packages and `filtered` for exclusions; use the existing `matrix` output directly for matrix jobs.

### Prepare and review releases

- **Choose what to release.** Run the distributed `release-prepare-pr.yml` caller and select repository or package scope. Repository releases create a source tag and GitHub Release without npm publication; package releases can target npm or extension artifacts.
- **Preview before opening a PR.** Keep `dry-run: true` to inspect proposed versions and dependency updates. Set it to `false` to open a review PR. Preparation itself does not publish packages.
- **Choose how versions are resolved.** Use `version-mode: auto`, `bump`, `package-json`, or `exact`. Set `version-bump` for increments. For direct calls, use `reusable_release-prepare-pr.yml` for packages or `reusable_release-prepare-repository-pr.yml` for repository releases.
- **Review releases without another version bump.** Set `create-pr-without-version-changes: true` to open a review PR even when versions are unchanged. The distributed caller enables this by default.
- **Prepare package release notes.** Enable `changelog` or `changelog-from-git` for stable automatic or bump releases. Select `changelog-output: file` to prepare changelog updates, `stdout` for Markdown artifacts, or `json` for JSON and Markdown artifacts without editing changelog files.
- **Release reviewed changes.** Merge the preparation PR before drafting or publishing the approved selection. Release workflows verify the approved packages and merge revision.

See the [release preparation guide](docs/release-preparation.md) for setup and examples.

### Draft releases and prepare assets

- **Find the right automatic draft workflow.** Use **Release / Repository Draft Auto** for repository releases and **Release / Package Draft Auto** for package releases. Update any scripts or dispatch references to the renamed files.
- **Package an existing draft.** Run **Release / Package Assets** with `selection-source: drafts` (the default) and select a package or `all`. Use `selection-source: manual` when explicitly resolving versions instead. Keep `dry-run: true` to validate packaging without creating tags or uploading assets.
- **Resume interrupted asset preparation.** Rerun package asset preparation against the same release selection. If a tag exists, its source is verified and reused rather than packaging unrelated changes from the latest branch.
- **Keep curated release notes.** Automatic drafting preserves reviewed notes and existing assets, skips superseded writes and refreshes drafts after distribution repairs.
- **Finalize after publication.** Required registry destinations must pass verification before a staged release is finalized. Optional destinations are reported separately.

### Publish packages and extensions

- **Publish one npm package or a workspace.** Call `reusable_npm-publish.yml` with `package-directory` for a single package, or use `reusable_bulk-npm-publish.yml` for dependency-ordered workspace publishing. Preview with `dry-run: true` before publishing. Existing published versions are checked rather than blindly republished.
- **Configure publication destinations.** Select `registry: npm`, `github`, or `all` for npm publishing. Use `registries-file` to supply caller-specific registry configuration and configure `token-source` to select supported credentials. Dependency installation registry settings remain separate.
- **Publish extensions.** Use `reusable_vscode-publish.yml` for Marketplace and Open VSX, or `reusable_browser-extension-publish.yml` for Chrome Web Store and Firefox Add-ons. Configure destinations and required credentials; actual browser store submissions use an approval environment.
- **Use verified release artifacts.** Workspace dependencies are built before packaging; release workflows verify archive identity and attach verified extension assets to drafts.

### Discover packages and synchronize callers

- **Choose discovery filters explicitly.** Call `reusable_discover-packages.yml` with `use-workspaces: true` to discover npm workspaces. Use `include-private`, `require-publish-config`, `require-test-script` and `require-build-script` when needed. A package no longer needs an explicit publish configuration to be considered by default.
- **Build downstream matrix jobs.** Use discovery's `matrix`, `count` and `has-packages` outputs. Set `write-summary: false` when the parent workflow already provides a consolidated summary.
- **Keep manual choices synchronized.** Use `reusable_release-sync-package-choices.yml` to update package selectors in release and publish callers, preserving `all` and removing obsolete entries.
- **Distribute workflow updates safely.** Use `reusable_copy-files-to-another-repository.yml` with reviewed synchronization configuration. Map the supported `workflow-token` secret where authorized workflow updates are needed. Legacy preparation files are removed only when their replacement is selected.

### Validate packages in CI

- **Opt into cross-platform validation.** Call `reusable_ci_npm-cross-platform.yml` to validate installable npm tarballs on Linux, Windows and macOS. Customize `runners-json` and `node-versions-json`, select a specific `package-name`, or leave it empty for all publishable packages. Declare browser-only packages through `browser-only-packages`.

  Example job (use a published repository ref or a test commit containing the workflow):

  ```yaml
  npm-cross-platform:
    uses: moyarich/reusable-workflows/.github/workflows/reusable_ci_npm-cross-platform.yml@v0
    with:
      runners-json: '["ubuntu-latest","windows-latest","macos-latest"]'
      node-versions-json: '["24"]'
  ```

- **Validate standalone projects.** Package lint and browser checks support standalone packages without workspace-specific scripts. Use `reusable_ci_npm-package-lint.yml` for package checks and `reusable_ci_playwright.yml` or `reusable_ci_storybook.yml` for UI checks.
- **Reduce unnecessary CI reruns.** Superseded PR validation is canceled, independent CI operations are isolated, and supported formatting and lockfile repairs retry after concurrent branch updates.

### Recover releases and troubleshoot runs

- **Restore missing published assets.** Call `reusable_release-backfill-assets.yml` with the exact `release-tag`, `artifact-type`, `recovery-source` and independently recorded `expected-sha256`. Preview with `dry-run: true`; actual attachment requires approval.
- **Preview reset or restore before applying changes.** Use the release recovery workflows to inspect canonical or legacy tags. Published and immutable release protections remain in place.
- **Read summaries and annotations.** Package discovery, asset preparation and reset summaries now avoid duplicated information. Missing changelog data and other actionable failures are highlighted through annotations.
- **Resolve tooling from the workflow revision.** Leave `workspace-tools-source` at its default where supported to use version-matched tooling. Use an explicit registry or checkout override only when testing a different source.

See the [workflow reference](docs/03-reference/01-workflows/page.mdx) for supported inputs, outputs, secrets and permissions. Direct CLI changes are documented separately in the [Workspace Tools changelog](packages/workspace-tools/CHANGELOG.md).

## [0.2.2] - 2026-10-13

### Multi-package publishing

- **Dependency-driven publishing** — Discover publishable workspaces and publish them in dependency order, running independent packages concurrently. Remove the assumption that repositories use a fixed core, application, and addon hierarchy.
- **Configurable registries** — Define destinations in the shared `config/registries.yml` template and override them through a caller's `.github/registries.yml`. Support custom HTTPS registry URLs with explicitly passed authentication secrets.
- **Publish safeguards** — Validate package selection and dependency cycles, preserve canonical release and Git tag checks, and report publishing-stage coverage. Publishing to `all` continues to target npm and GitHub Packages.

### Release recovery

- **Shared bulk Reset and Restore** — Reuse package discovery, selection, and matrix orchestration for multi-package recovery without duplicating repository-specific workflow code.
- **Auditable recovery** — Record release states before and after recovery attempts, use GitHub API-backed preflight checks, and preserve protection for finalized or immutable releases.
- **Safer Restore previews** — Permit dry-run audits of finalized releases, with an explicit option to skip finalized releases during bulk recovery.
- **Reliable release creation** — Use GitHub's create response when resolving a newly created release to avoid eventual-consistency races.

## [0.2.1] - 2026-10-12

### Repository workflows

- Separate repository GitHub Releases from consumer npm publishing; this private repository does not publish an npm package.
- Authenticate GitHub Packages dependency installs in the reusable Pages workflow.
- Let reusable Node CI check out a supplied candidate ref for recovery verification.
- Add event-driven, guarded CI recovery: inspect trusted failed default-branch runs, propose supported dependency repairs, validate candidates using reusable Node CI, and open reviewable pull requests only after validation. No automatic merge.

## [0.2.0] - 2026-10-09

### Breaking changes

- **Typed Workspace Tools source selection** — Use a single `workspace-tools-source` input such as `registry:npm:0.2.0`, `checkout:current`, or `checkout:upstream;branch:main`. Previous separate source/ref inputs and legacy aliases are no longer supported.
- **Named CLI selectors** — Callers using Workspace Tools commands must use the new named package and directory options available in `@moyarich/workspace-tools@0.2.0`.

### Release and publishing

- **Choose release versions** — Draft and release packages with patch, minor, major, prerelease, exact, or package-manifest version selection.
- **Publish to npm or GitHub Packages** — Select `npm`, `github`, or `all` and optionally override the suggested npm distribution tag. Publishing verifies the canonical release identity and uses the tagged package source.
- **Reuse existing release drafts** — Finalize an existing exact-tag draft or create a missing one, including when publishing and releasing are separate operations.
- **Review publish and release previews** — Dry-run summaries show selected parameters, release identity, package version, distribution tag, and readiness without publishing.

### Workflows and actions

- **Preview protected resets** — Published versions produce an informative blocked Reset dry-run instead of a failed preview; real resets remain prohibited.
- **Restore tagged releases** — Preview recovery from a historical commit, tag, workflow run, artifact, or supported GitHub URL using Workspace Tools 0.2.0.
- **Avoid duplicate parameter summaries** — Reusable npm release and publish callers can opt into additional parameter summaries instead of receiving duplicates by default.

- **Test workflows directly** — Manually dispatch reusable release, publish, draft, and input-summary workflows to preview their behavior.
- **Run configurable browser tests** — Enable browser-based checks through reusable Node.js CI inputs.
- **Use current or upstream Workspace Tools source** — Test unreleased workspace tooling against a checked-out repository while keeping consumer source isolated.

## [0.1.0] - 2026-10-06

### CI and package quality

- Run reusable Node.js CI with configurable Node versions, install commands, build commands, test commands, and working directories.
- Discover repository packages and run package-scoped CI across generated package matrices.
- Rebuild committed distribution output, fail when generated files drift, and preserve rebuilt output for inspection when validation fails.
- Check Prettier formatting and optionally repair formatting through self-healing workflow runs.
- Validate root `package-lock.json` state and optionally repair lockfile drift through self-healing workflow runs.

### Package discovery and Workspace Tools

- Discover root packages, npm workspaces, and direct-child packages with filters for private packages, publish configuration, test scripts, and build scripts.
- Expose normalized package lists and GitHub Actions matrix outputs for downstream jobs.
- Resolve `@moyarich/workspace-tools` from the published GitHub Packages package for normal consumers.
- Support a caller-source mode for the `workspace-tools` repository so unreleased CLI changes can be exercised from the current checkout.

### Releases and release drafts

- Preview package releases without changing files, commits, tags, packages, or GitHub Releases.
- Resolve bump, exact-version, and existing-`package.json` release modes and expose the resolved package, version, canonical tag, release name, and readiness state.
- Verify candidate package versions against the package's configured registry, including GitHub Packages, before release.
- Prepare package versions and release state separately from publishing when callers need staged release workflows.
- Create release commits and canonical package tags while protecting existing tags from being moved.
- Create and update GitHub Release drafts while preserving maintainer-authored draft text and appending newly discovered release entries.
- Seed an initial release draft from changelog content when no prior release exists.
- Surface release-draft content, changelog sections, release identity, release state, and dry-run results in GitHub Actions summaries.
- Create or promote matching GitHub Releases from prepared release information.
- Promote published stable release tags to moving major compatibility aliases such as `v1.2.3` → `v1` through a reusable workflow.
- Delete release tags and matching GitHub Releases through reusable release cleanup automation.

### Package publishing

- Publish npm packages from prepared release state with dry-run support and release-readiness checks.
- Publish packages to their configured npm registry, including GitHub Packages.
- Publish Codemod Registry packages through a dedicated reusable workflow.
- Validate, package, and publish VS Code extensions to the VS Code Marketplace, then promote the matching GitHub draft release.

### GitHub Pages and documentation automation

- Build and deploy static sites to GitHub Pages with repository-relative base-path support.
- Generate and update README screenshots through reusable browser-based repository automation.
- Use repository-hosted examples and documentation as source content for playground and documentation sites.

### Issue dependencies

- Add and remove native GitHub issue dependency relationships through a reusable workflow.
- Render issue dependency trees as Markdown for workflow summaries and other GitHub surfaces.
- Expose normalized dependency graph data for callers that need to consume the dependency structure programmatically.

### Standalone actions

- `discover-packages` — discover repository packages directly inside an existing job and expose normalized package and matrix outputs.
- `setup-workspace-tools` — install a published Workspace Tools version or resolve the current caller checkout and expose its CLI directory.
- `release-draft-sync` — reconcile persistent GitHub Release draft content without overwriting maintainer-authored text.
- `issue-dependency-tree` — render native GitHub issue dependency trees as Markdown and normalized graph data.
