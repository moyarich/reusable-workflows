# Changelog

User-facing changes to the reusable workflows and standalone GitHub Actions published by this repository are documented here.

## Unreleased

## [0.2.3]

This release makes reusable workflows easier to adopt and operate across repositories, with independent repository releases, reviewable package releases, safer publishing and clearer CI results.

### Upgrade notes

- **Update renamed workflow references.** Repository and package automatic draft workflows now have distinct names. Refresh distributed callers and update any manual dispatch or workflow filename references. The unified `release-prepare-pr.yml` caller replaces the separate release preparation callers.
- **Review registry configuration.** Use the shared defaults under `.github/reusable-configurations/` and map registry credentials through the supported workflow secrets.
- **No separate CLI installation for normal workflow callers.** Workspace Tools is independently versioned and resolved by the workflows. Direct CLI users should consult the [Workspace Tools changelog](packages/workspace-tools/CHANGELOG.md) for compatibility changes.

### Release preparation and review

- **Release the repository independently of its packages.** Prepare a source tag and GitHub Release without publishing an npm package. Package releases independently select the artifact type and publication destinations. ([#415](https://github.com/moyarich/reusable-workflows/pull/415))
- **One release preparation workflow.** Select repository or package releases, preview versions and dependency updates, and review the proposed changes in a pull request before publication. Review PRs can also be created without a version bump; distributed callers enable this by default. ([#418](https://github.com/moyarich/reusable-workflows/pull/418), [#419](https://github.com/moyarich/reusable-workflows/pull/419))
- **Flexible version and changelog preparation.** Select automatic, bump, manifest or exact versions; preview release notes as Markdown or JSON, or write reviewed notes to changelog files. Approved releases verify the reviewed merge revision and package selection.

### Release drafts and assets

- **Separate repository and package draft workflows.** Find the appropriate automatic draft workflow more easily and keep distributed callers synchronized. ([#422](https://github.com/moyarich/reusable-workflows/pull/422))
- **Reliable draft updates.** Preserve curated notes and existing assets, reuse matching drafts, and avoid duplicate releases or stale updates when branches advance. Refresh drafts after automated distribution repairs. ([#412](https://github.com/moyarich/reusable-workflows/pull/412), [#413](https://github.com/moyarich/reusable-workflows/pull/413), [#430](https://github.com/moyarich/reusable-workflows/pull/430))
- **Prepare assets after draft selection.** Resume asset preparation from the verified tagged source when a tag already exists, rather than rebuilding from an unrelated revision. ([#423](https://github.com/moyarich/reusable-workflows/pull/423), [#427](https://github.com/moyarich/reusable-workflows/pull/427))
- **Safer release finalization.** Keep drafts staged until required registry publication checks pass. Preserve existing assets and notes, and advance major compatibility tags only after publication.

### Publishing and registries

- **Unified npm publishing.** Publish packages in dependency order to configured registries, with dry-run validation, isolated archives and accurate reporting for already published versions.
- **Configurable credentials and destinations.** Map registry authentication through `token-source` values, including GitHub tokens and caller secrets. Distinguish required and optional destinations.
- **VS Code and browser extension publishing.** Configure Marketplace, Open VSX, Chrome Web Store and Firefox Add-ons destinations. Attach verified extension artifacts to release drafts and require approval for actual browser store submissions.
- **Reliable packaging.** Build workspace dependencies before packaging, verify canonical archive identity and avoid duplicate publication.

### Release recovery

- **Recover missing release assets.** Backfill original npm or extension archives from supported retained artifacts or registries using the exact release tag and independently recorded checksum.
- **Safer reset and restore.** Preview recovery, support canonical and legacy tags, and protect finalized or immutable releases from unintended modification.

### Workflow synchronization and caller integration

- **Keep manual package choices current.** Discover eligible packages, preserve the `all` choice and remove obsolete options without rewriting unchanged selectors.
- **Safer caller updates.** Support caller-mapped workflow authorization tokens, refresh synchronization PRs and migrate retired workflow filenames only when their replacement is selected. ([#401](https://github.com/moyarich/reusable-workflows/pull/401), [#402](https://github.com/moyarich/reusable-workflows/pull/402))

### CI and quality checks

- **Optional cross-platform npm package validation.** Test installable tarballs on configurable Linux, Windows and macOS runners and Node.js versions. ([#408](https://github.com/moyarich/reusable-workflows/pull/408))
- **Support standalone projects.** Validate modern package exports, CLI and browser packages, and standalone browser test scripts without requiring workspace-specific scripts. ([#416](https://github.com/moyarich/reusable-workflows/pull/416))
- **More reliable CI repairs and validation.** Retry lockfile and formatting repairs after concurrent pushes, isolate CI concurrency and cancel superseded PR validation. ([#429](https://github.com/moyarich/reusable-workflows/pull/429))
- **Current GitHub Actions support.** Update official Actions and Node.js compatibility, validate workflow definitions with Actionlint, and support configurable Playwright and Storybook checks.

### Workflow summaries and diagnostics

- **Clearer package discovery and asset summaries.** Show relevant package and publication information without redundant columns or repeated output. ([#424](https://github.com/moyarich/reusable-workflows/pull/424), [#425](https://github.com/moyarich/reusable-workflows/pull/425))
- **Actionable annotations.** Highlight missing release changelog data and remove duplicate reset summaries. ([#426](https://github.com/moyarich/reusable-workflows/pull/426), [#428](https://github.com/moyarich/reusable-workflows/pull/428))

### Runtime compatibility

- **Version-matched tooling.** Reusable workflows resolve shared tooling from the selected workflow revision; standalone Actions use bundled entry points. Internal builds use the local Workspace Tools package without requiring an unpublished registry version. ([#431](https://github.com/moyarich/reusable-workflows/pull/431))
- **Verified workflow dispatch.** Verify the resulting workflow run, branch, commit and conclusion when coordinating automated operations.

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
