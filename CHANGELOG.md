# Changelog

## Unreleased

### Fixed

- Preserve required React and other peer dependencies when npm package lint smoke-tests a `./headless` export. Isolate optional presentation peers only for packages that explicitly declare them optional.

- Retry transient GitHub API failures during automatic release drafting without treating unreadable pull request associations as ordinary pushes.

- Reuse installed Workspace Tools across release and publishing jobs, including scheduled staged-release finalization, on trusted default-branch runs, avoiding repeated source builds while preserving exact version matching and normal installation on cache misses.

- Automatic approved release drafting resumes unfinished packages instead of repeating already prepared drafts for the same reviewed commit. Manual replays still refresh the selected drafts.

- Pin approved release drafts to the reviewed merge commit even when the target branch advances; reject rewritten history and retain the existing draft identity and note checks.

### Changed — upgrade notes

- **Standalone action setup** — When composing package-dependent actions directly, run `setup-workspace-tools` first at the same revision. Reusable workflow callers continue to receive automatic tooling setup.
- **Smaller action distribution** — Workspace Tools is installed as a normal package instead of being duplicated in the actions distribution. Scripts that invoked `actions/cli/index.mjs` must use the installed `workspace-tools` executable.
- **Publication workflows** — Reuse version-matched action and registry configuration checkouts, and share canonical artifact validation across publication destinations.

- **Unified release preparation** — Replace the separate release preparation callers with `release-prepare-pr.yml`, which supports both repository and package releases.
- **Renamed automatic draft workflows** — Update caller and dispatch references to the separate **Release / Repository Draft Auto** and **Release / Package Draft Auto** workflows.
- **Package discovery output** — The `packages` output now includes matching packages under `included` and exclusions under `filtered`. The separate `matrix` output remains available for matrix jobs.
- **Version-matched tooling** — Workflows resolve Workspace Tools from the selected workflow revision by default, without a separate CLI installation. Explicit `workspace-tools-source` overrides remain supported.

### Added — release management

- **Independent repository releases** — Prepare, draft and release a repository version without publishing its npm packages.
- **Release review without version changes** — Enable `create-pr-without-version-changes` to review release notes or other changes without another version bump; distributed preparation callers enable this by default.
- **Configurable release notes** — Package preparation supports `changelog`, `changelog-from-git` and `changelog-output` for reviewed notes, Git-derived notes and fileless Markdown or JSON artifacts.
- **Draft-based package assets** — **Release / Package Assets** can select existing drafts through `selection-source: drafts` (default), or resolve versions manually. Dry runs validate packaging without creating tags or uploading assets.
- **Published asset recovery** — `reusable_release-backfill-assets.yml` can recover original npm and extension artifacts using an exact release tag and independently recorded SHA-256 checksum.

### Added — publishing and CI

- **Registry-based publishing** — Configure npm, VS Code Marketplace, Open VSX, Chrome Web Store and Firefox Add-ons destinations, including required and optional registries and supported `token-source` credentials.
- **Cross-platform package validation** — Opt into `reusable_ci_npm-cross-platform.yml` with configurable `runners-json` and `node-versions-json` to test installable npm tarballs across Linux, Windows and macOS.
- **Standalone project support** — Package and browser validation supports projects without workspace-specific scripts.
- **Flexible package discovery** — Public package candidates no longer require explicit `publishConfig` by default; use `require-publish-config: true` to retain that filter.
- **Caller synchronization** — Manual release and publish selectors stay synchronized with eligible packages. Caller-mapped `workflow-token` secrets support authorized workflow updates.

### Fixed

- **Release drafts** — Preserve curated notes and existing assets, skip superseded automatic draft updates and refresh drafts after distribution repairs.
- **Automatic draft selection** — Prefer published releases over staged duplicates and reject conflicting release identities or ambiguous staged baselines before preparing another release.
- **Reliable release validation** — Retry temporary GitHub API read failures during draft previews, revalidation and release updates, without retrying writes. Report GitHub CLI and Node.js release lookup failures separately, and block release changes when the release identity cannot be verified.
- **Package asset preparation** — Prepare assets after draft selection and verify existing tagged source when resuming interrupted releases.
- **Publication checks** — Build workspace dependencies before packaging, recognize already published versions and keep staged releases pending until required registry checks succeed.
- **Release recovery** — Share Reset and Restore before/after audits, reject ambiguous release records and validate tag references before reporting state; preserve immutable and finalized releases.
- **Publication verification** — Require matching npm archive checksums and at least one required registry before finalizing staged releases. Reject malformed or duplicate publication markers and invalid registry result records.
- **Release identity** — Share tag and release-name construction across drafting, recovery, publishing and package asset preparation while retaining existing tag scope conventions.
- **Workflow summaries** — Remove redundant discovery columns and duplicate asset and reset reporting; annotate missing changelog data.
- **CI concurrency** — Cancel superseded PR validation, isolate independent CI operations and retry supported formatting and lockfile repairs after concurrent updates.
- **Workflow runtime** — Avoid failures caused by unpublished internal tooling versions.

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
