# Changelog

User-facing changes to the reusable workflows and standalone GitHub Actions published by this repository are documented here.

## Unreleased

## [0.2.3]

Changes since the repository release [v0.2.2](https://github.com/moyarich/reusable-workflows/releases/tag/v0.2.2), published October 13, 2026. Workspace Tools npm package changes are tracked separately in [its changelog](packages/workspace-tools/CHANGELOG.md).

### Upgrade notes

- **Reusable workflow filenames** — Update callers to the current `reusable_*` workflow names and synchronize caller templates from [reusable-workflows-callers](https://github.com/moyarich/reusable-workflows-callers). Release preparation, selection, recovery, publishing and CI now use consistently named reusable entry points; review existing pinned references before upgrading.
- **Workspace Tools distribution** — The repository now contains the independently versioned `@moyarich/workspace-tools` npm workspace. Workflows can resolve tools from a registry, the current checkout or a version-matched upstream checkout. Standalone Actions use bundled runtime entry points rather than requiring the npm executable at runtime.
- **Registry configuration** — Shared package, VS Code and browser registry defaults live under `.github/reusable-configurations/`. Use the appropriate caller configuration and map registry credentials through the supported workflow secrets rather than assuming one registry or token fits every destination.

### Release preparation and review

- **First-class repository release targets** — Version the private root manifest and root lockfile independently of workspace packages. Repository scope produces a GitHub Release and conventional source tag without publishing an npm package; target scope, artifact type and publication destination remain distinct.
- **Unified preparation workflow** — Use `Release / Prepare PR` (`rw_release-prepare-pr.yml` locally, `release-prepare-pr.yml` in distributed callers) for package and repository targets. Select stable automatic, bump, manifest or exact version modes for repository releases. The redundant repository-only and files-preparation dispatch workflows have been retired.
- **Repository review without a version bump** — Open an editable review PR even when the root version is unchanged using `create-pr-without-version-changes`. The distributed caller defaults this option to true. Review-only repository PRs contain an informational `.github/release-review.md` marker; preparation never publishes a release.
- **Approved repository publication** — Reconcile the repository draft after merging a recognized repository preparation PR. Publish separately through `Release / Repository`, with exact main revision verification, reviewed root changelog, release environment approval, generated Actions checks and immutable tag protection.

- **Editable release preparation PRs** — Preview package versions, internal dependency updates and release manifests before publication. Open reviewable PRs, including explicit review-only requests when the prepared version is already in the manifest. The preparation workflow never publishes packages.
- **Shared release planning** — Stable automatic and bump modes use the internal Changesets planner; exact, package-json and prerelease requests use the native resolver. Supply verified publication state and approved targets where needed.
- **Optional changelog generation** — Prepare notes from reviewed entries, existing drafts, package-scoped history and dependency changes. Choose file, Markdown or JSON output; preview generated notes without editing changelog files.
- **Approved release routing** — Recognize merged release preparation PRs on the target branch or explicitly replay a merged PR by number. Verify the approved package selection and merge revision before drafting from the reviewed versioned changelog.

### Release drafts and lifecycle

- **Persistent draft reconciliation** — Use Release Drafter v7.11.0 with exact canonical identity checks. Preserve curated draft notes, reconcile newly eligible PRs, recognize versioned and Unreleased changelog sections, and avoid drafting unchanged or test-only packages.
- **Canonical GitHub Release identity** — Reuse existing releases by canonical tag and release ID even when GitHub exposes an opaque draft identifier. Prefer published releases, reject ambiguous matches, and preserve existing release notes and assets during reconciliation.
- **Separate packaging, publication and finalization** — Prepare canonical release assets from the selected version, publish to configured registries, and finalize the staged GitHub Release only when the required publication checks succeed. Keep draft releases from advancing major compatibility tags.
- **Release verification and visibility** — Report release identity, selected packages, registry verification progress, required versus optional destinations, and skipped or blocked outcomes in workflow summaries. Preserve a staged draft while required publication remains pending.
- **Concurrent drafting safeguards** — Skip superseded automatic draft writes when the target branch advances; approved and explicit requests continue to fail on revision mismatch. Report expected and actual revisions and reject unexpected changes to existing release identity or curated notes.
- **Post-repair draft refresh** — After an automated distribution repair changes `main`, explicitly dispatch repository and workspace draft refreshes with writes enabled and verify the dispatched run IDs and repaired commit. Unchanged distributions do not trigger refreshes.

### Publishing and registries

- **Unified npm publishing** — Use the registry matrix as the single publishing path, with dry-run identity validation, dependency-ordered workspace publication, isolated per-package archives and registry-specific results.
- **Config-driven registry credentials** — Resolve npm and VS Code registry authentication through configured `token-source` values, including GitHub-provided tokens and caller secrets. Keep publication registry routing separate from dependency installation defaults.
- **Registry-aware npm publication** — Support npm staging, recognize already published versions without attempting duplicate publication, and verify archive identity before reporting success. Build workspace dependencies before canonical packaging.
- **VS Code extensions** — Consolidate Marketplace and Open VSX publishing through configured registry destinations and attach verified VSIX artifacts to canonical release drafts.
- **Browser extensions** — Configure Chrome Web Store and Firefox Add-ons destinations with enabled and required policies, validate extension identity, and use an approval environment for non-preview store submissions.

### Release recovery

- **Published asset backfill** — Recover original npm, VS Code or browser archives from supported retained artifacts or registries using the exact release tag and independently recorded SHA-256 digest. Require approval for actual attachment and preserve existing matching assets.
- **Safer reset and restore** — Support explicit legacy tags and canonical package-name tags, isolate registry probes, and report artifact equivalence diagnostics. Historical recovery can use current verification tooling while checking the original tagged package content.
- **Publication protections** — Preserve finalized or immutable releases and reject mismatched canonical archives instead of silently replacing published content.

### Workflow synchronization and caller integration

- **Discoverable release and publish choices** — Synchronize publishable workspace package options in manual release, draft and publish workflows. Retain `all`, remove obsolete choices and leave unchanged selectors untouched.
- **Authorized workflow updates** — Support caller-mapped `workflow-token` secrets when updating workflow files, independently of the caller's secret naming convention.
- **Safe workflow file synchronization** — Refresh existing synchronization PRs, preserve intentional base-branch deletions, handle workflow filename migrations and safe removals, and avoid oversized diff buffers. Retire `release-create-pr.yml`, `release-prepare-files-pr.yml` and `release-prepare-repository-pr.yml` only when their unified replacement is selected for synchronization.
- **Synchronization visibility** — Report discovered packages, targeted workflows, destination status and resulting commits in Actions summaries. Support manual and repository-triggered synchronization.
- **Caller parity** — Keep local repository workflow entry points aligned with distributed caller templates, including opt-in cross-platform npm validation.

### CI and package quality

- **Cross-platform npm validation** — Opt in to `reusable_ci_npm-cross-platform.yml` to validate package tarballs on configurable runner and Node.js matrices. Defaults cover Linux x64 and ARM, Windows, and macOS ARM and Intel with Node.js 24.
- **Installable package checks** — Validate isolated tarball installation, executable syntax, modern Node.js exports including subpath and wildcard exports, CLI-only packages and browser-only packages. Support standalone projects without workspace scripts.
- **Browser and documentation checks** — Discover Playwright configurations, run optional playground navigation tests, and provide reusable Storybook validation.
- **Reliable CI repairs** — Retry lockfile and Prettier updates after concurrent pushes, avoid dirty checkout failures, and support guarded atomic security-only dependency repairs.
- **Current GitHub Actions tooling** — Update official Actions and Node.js compatibility, validate workflows with Actionlint, and fall back to a Go build if the pinned Actionlint download encounters a server error.

### Standalone Actions and distribution

- **Independent distribution builds** — Build Workspace Tools separately from the private Actions consumer; generate standalone action entry points and release helpers from shared implementation modules without duplicating release management logic.
- **Version-matched runtime resolution** — Resolve bundled action code and shared schemas from the reusable workflow revision, keeping consumer checkout and runtime source separate.
- **Verified workflow dispatch** — Dispatch required workflows with explicit inputs and verify the returned run ID, branch, commit and successful conclusion rather than inferring which run belongs to a request.
- **Distribution self-healing** — Rebuild generated Actions output from an empty distribution directory, verify entry points, and repair changed output separately from authored source.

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
