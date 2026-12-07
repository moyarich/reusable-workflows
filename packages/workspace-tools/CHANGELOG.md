# Changelog

All notable user-facing changes to the installable `@moyarich/workspace-tools` package are documented in this file.

Reusable GitHub workflows and standalone actions are released separately from `moyarich/reusable-workflows`.

## [Unreleased]

### Changed

- Share workspace declaration normalization and matching across tracked and working-tree discovery without changing their selection boundaries.
- Share persistent draft selection, staged baseline resolution, recovery identity and explicit directory/name tag scope policies.
- Provide registry result aggregation with exact destination coverage and separate existing-version checksum evidence.

### Fixed

- Reject malformed, duplicate or unsupported publication markers and require at least one mandatory registry in staged publication metadata.
- Require matching npm archive checksum evidence before release finalization; registry availability alone is insufficient.

## [0.3.0] - 2026-12-06

### Upgrade notes

- **Workflow compatibility:** Moving shared implementation into Workspace Tools does not by itself require changes to reusable workflow callers. Direct CLI consumers must review the following changes; workflow interface changes are tracked in the repository changelog.

- **Breaking — discovery JSON contract:** `discover-packages --json` and `--pretty-json` return an object containing `included`, `filtered` and `total`, rather than a bare package array. Update scripts to read `.included`; excluded packages include filter reasons and scoped-package access guidance.
- **New programmatic imports:** Use compiled feature paths such as `@moyarich/workspace-tools/workspace/workspace`, `@moyarich/workspace-tools/release-identity/release-marker`, and `@moyarich/workspace-tools/prepare-release/changesets-engine`. Unlike 0.2.1, which shipped executables without a public export map, the package now exposes compiled feature modules. Import the copy configuration schema from `@moyarich/workspace-tools/schemas/copy-config.schema.json`. Existing npm executable names remain available.
- **Runtime requirements:** The package declares Node.js >=24.11.0 and npm 11 as its package manager. The JSDoc checker now requires an Oxc native binding for the host platform, installed through npm's optional dependencies.

### Added

#### Package discovery and release approval

- **npm eligibility reporting:** Discover public candidates without requiring `publishConfig`; exclude `private: true` by default and distinguish scoped access guidance from actual registry permissions. Use `--require-publish-config` for explicit filtering.
- **Approved release planning:** Run `workspace-approved-release --root . --manifest release-manifest.json --expected-sha <commit>` to validate package names, versions, paths and the exact checked-out commit, then emit dependency-ordered publication stages as JSON. The command does not publish or mutate files.

#### Release preparation

- **Automatic stable release planning:** `workspace-prepare-release --package all` selects changed publishable packages and uses the internal Changesets planner for stable auto/bump requests. No consumer Changesets configuration or separate Changesets CLI installation is required. Exact, package-json and prerelease requests continue to use the native version resolver.
- **Internal dependency propagation:** Plan dependent package releases and update affected internal dependency ranges alongside selected package versions. Preserve private package protections and distinguish selected releases, approved targets and dependency-driven releases.
- **Verified release state:** Supply `--changesets-state <path>` with published versions, approved targets, explicitly excluded pending packages and reviewed changelog notes. A null published version denotes a verified first publication, not a failed registry query.
- **Preparation diagnostics:** Use `--manifest <path>` to export the release plan and `--report <path>` to inspect stable planning diagnostics, including published versions, selection reasons and unresolved pending releases. Without `--write`, preparation previews changes without updating manifests or the lockfile.

- **Release target discovery:** Resolve repository and package release scopes separately from artifact types, including explicitly configured VS Code and browser extension targets. Repository releases do not imply npm publication.
- **Release review operations:** Reuse preparation branch creation, review PR generation and approval selection across repository and package scopes. Report published, current and prepared versions, including pending declared versions that need review without another bump.

#### Release notes

- **Changelog preparation:** Use `--changelog` to finalize Keep a Changelog entries from existing Unreleased notes, reviewed state, GitHub draft notes and dependency changes. New entries use the UTC preparation date; existing versioned entries and historical sections are preserved.
- **Git-derived notes:** Use `--changelog-from-git` to include package-scoped commit subjects since the verified published version tag. Routine maintenance-only commits are excluded unless marked breaking. Review generated notes before publication.
- **Fileless release notes:** Use `--changelog-output stdout` for Markdown or `--changelog-output json` for a release plan with structured changelog entries (name, version, date, Markdown and categorized notes). Neither mode writes physical changelogs, even with `--write`; version and dependency updates can still be applied. These options support stable auto/bump planning.

#### CLI and programmatic APIs

- **JSDoc coverage:** Run `npm exec -- workspace-check-jsdoc src` to identify undocumented TypeScript functions, methods, callbacks and signatures, with file, line and column diagnostics. Use `--json --no-assert` for machine-readable, report-only results. Coverage measures comment presence, not documentation quality.
- **New combined automation CLI:** Run `npm exec -- workspace-tools --help` to discover commands. Access schema validation, Workspace Tools setup and source selection, release validation, browser extension publishing, workflow copying and workflow/release choice or summary synchronization through `workspace-tools`.
- **Typed feature APIs:** Publish compiled JavaScript modules, TypeScript declarations and JSON schemas. Reuse workspace discovery, dependency planning, release identity, canonical release lookup, registry verification, release preparation and schema validation directly from the npm package.
- **Release verification APIs:** Share canonical archive identity, registry publication checks, required/optional registry policy and release finalization logic across consumers. Support metadata-only recovery using verified publication information without treating recovery as a new publication.

### Changed

- **Shared release and registry APIs:** Centralize exact release content resolution, canonical GitHub Release reconciliation, publication guards and registry selection for npm and extension artifacts in Workspace Tools. Resolve registry configuration and validate endpoints consistently across artifact types.
- **Verified workflow reference pinning:** Resolve caller references against the selected repository release and verify referenced workflow files exist, preserving the bootstrap workflow during synchronization.
- **Package distribution:** The npm package retains its name and existing eight executable commands, and adds four executable entry points for approved release planning, release preparation, JSDoc checks and combined automation after moving from the original repository to `packages/workspace-tools` in reusable-workflows. The release archive now includes compiled library modules, declarations, README and changelog in addition to CLI binaries.
- **Safer stable version planning:** Reconcile registry-published versions and approved targets before preparing manifests. Refuse ambiguous registry state, and require explicit review of unresolved pending releases before writing changes.
- **JSDoc parser:** Use Oxc to parse TypeScript and TSX, report parse failures and calculate diagnostic positions from source offsets. Native parser bindings are runtime dependencies of the compiled CLI rather than embedded in executable bundles.
- **TypeScript API consistency:** Convert release preparation, publication-state and changelog modules to strict TypeScript; expose typed planning results, Git baselines, changelog links and registry state. Improve JSDoc for public declarations and configuration properties so editor hover and parameter hints are more informative.
- **Archive portability:** Use JavaScript ZIP and tar libraries for artifact validation and browser extension packaging rather than invoking external ZIP, unzip, tar or Python commands. This reduces operating-system toolchain requirements for npm consumers.

### Fixed

- **Native TypeScript compatibility:** Use explicit source extensions in workspace discovery and typed preparation reporting so release planning and review helpers can run directly from the checked-out TypeScript source.
- **Release reconciliation safeguards:** Reject unexpected changes to release record identity and reviewed publication state rather than overwriting a conflicting release.
- **Automatic version rollback:** Recognize both directory-scoped and package-name-scoped historical tags and avoid resolving an automatic version below the manifest's existing version.
- **Explicit release selection:** `workspace-prepare-release --package all --version-mode package-json` or `exact` includes all publishable packages, even when unchanged since their last tags. Automatic and bump planning retain change-based selection.
- **Unchanged packages and private roots:** Avoid unnecessary version and lockfile churn, preserve compatible internal ranges, and skip private workspace manifests, including private roots without versions.
- **Historical artifact recovery:** When script-free package equivalence fails for a historical package with packaging lifecycle scripts, rebuild using its locked dependencies in the detached historical worktree and compare the resulting files again without bypassing equivalence checks.
- **GitHub draft identity:** Recognize canonical release metadata even when GitHub returns an opaque `untagged-*` draft identifier. Reuse the matching draft by release ID; prefer an already published canonical release and reject competing ambiguous legacy drafts instead of creating duplicates.
- **Registry verification:** Accept supported npm registry response shapes, verify canonical tag and archive identity, and compare npm archive checksums before finalizing a staged release. Preserve notes and assets while required publication checks remain pending.
- **Advanced internal dependency ranges:** Preserve dependency graph edges when an ahead-of-published manifest range excludes the planning baseline; use the synthetic baseline only for planning, not as a replacement for the original manifest range.
- **Preparation rollback:** Restore original manifests, changelogs and lockfile if applying the stable release plan fails during lockfile regeneration.
- **Archive verification:** Compare npm companion ZIP entries and file bytes in-process, rejecting unexpected or duplicate entries.
- **Windows compatibility:** Standalone installation, build, unit tests and installed JSDoc API/CLI smoke tests have passed on Linux, Windows and macOS.

## [0.2.1] - 2026-10-13

### Release version resolution

- **Automatic package-scoped versions** — Use `workspace-release-identity resolve-versions --mode auto` to derive the next patch version from each package's latest stable Git tag. When no stable tag exists, use the configurable initial version (default `0.1.0`).
- **Shared version modes** — Resolve `auto`, `bump`, `package-json`, and `exact` consistently for one or more selected workspaces, with JSON output for CI and reusable workflows.
- **SemVer safeguards** — Validate current and resolved versions, detect invalid selections, and support stable and prerelease increments.

### Publishing

- **Custom HTTPS registries** — Publish to a custom registry with `workspace-publish --registry custom --registry-url <https-url>`, using `_CUSTOM_REGISTRY_TOKEN` for authenticated publication. Existing npm and GitHub Packages destinations remain available.

## [0.2.0]

### Breaking changes

- **Named package and directory selectors** — Use `--package <name-or-directory>` with `workspace-release`, `workspace-publish`, `workspace-dependency-check`, and `workspace-release-identity`, and `--directory <path>` with `discover-packages`. Positional package and directory selectors are no longer supported.
- **Explicit release version options** — Select versions with `workspace-release --mode bump --version minor`, `--mode exact --version 0.2.0`, or `--mode package-json`. The previous positional version syntax is no longer supported.

### Interactive commands

- **Guided package selection** — Release, publish, and dependency-check commands can prompt for missing choices when run in an interactive terminal. Larger package lists support searchable selection with `fzf`.
- **Predictable automation** — Commands do not prompt in CI, non-interactive terminals, or JSON mode. Use named options to make scripted invocations unambiguous.

### Publishing

- **Public npm as the default registry** — `workspace-publish` publishes to npm by default. Continue to select GitHub Packages or both registries explicitly with `--registry`.

### Semantic versioning

- **`sim-version-resolver`** — Resolve the next semantic version without changing files or publishing a package. Choose a `bump`, `package-json`, or `exact` version mode, with support for major, minor, patch, and prerelease increments.
- **Machine-readable version results** — Use `sim-version-resolver --json` to retrieve the current and resolved versions for scripts and other tooling. Resolve from an explicit version or a selected package manifest.
- **Preview release versions independently** — Use `workspace-release --resolve-only` to see the selected package version without running release checks or making changes. Supports JSON output.
- **Support initial-development versions** — Minor increments preserve major version zero, so packages can progress from `0.1.0` to `0.2.0` and `0.3.0` before their first stable major release.
- **Correct version bumps with build metadata** — Resolve SemVer increments correctly when the current version includes build metadata.

### Release recovery

- **Resolve historical release sources** — `workspace-release-identity restore-source` resolves a commit, Git tag, GitHub Actions run, workflow artifact, or supported GitHub URL to the commit used for a release recovery. Use `--repository <owner/name>` to identify the repository and `--json` or `--pretty-json` for machine-readable results.
- **Verify published artifact equivalence** — `workspace-release-identity restore-equivalence` compares a package built from a selected historical commit with published package contents from one or more registries. Results identify matching registries and report file-level differences when packages do not match, with text or JSON output.

## [0.1.1]

### Publishing

- **Reuse canonical package artifacts** — `workspace-publish --artifact-file <file>` can publish an existing npm package tarball instead of rebuilding the package from the current checkout.
- **Validate reused artifacts before publishing** — Existing tarballs must contain a readable `package/package.json` whose package name and version match the selected workspace package.
- **Preserve identical package bytes across registries** — A previously created canonical tarball can be reused for later registry publication, allowing GitHub Packages and npm to receive the same package artifact even when they are published at different times.

### Fixed

- **Root package version bumps** — `workspace-release` now bumps the repository root package without incorrectly passing it to npm as a workspace member.

## [0.1.0] - Initial Release

### Workspace discovery and dependency tooling

- **`discover-packages`** — Discover root, workspace, or direct-child packages with filtering and JSON output.
- **`workspace-dependency-check`** — Check external dependencies for outdated versions and detect internal workspace version mismatches.
- **`workspace-package-lock`** — Review or recreate the root npm lockfile, with dry-run and commit modes.

### Releases and publishing

- **`workspace-release-identity`** — Resolve canonical package versions, Git tags, and GitHub Release names.
- **`workspace-release`** — Preview or prepare package releases using semantic bumps, exact versions, or the version already present in `package.json`.
- **`workspace-publish`** — Validate and publish workspace packages with registry, distribution-tag, access, dependency, artifact, dry-run, and Git tag verification controls.

### Issue dependencies

- **`issue-dependency-tree`** — Inspect native GitHub issue dependencies from the terminal, select roots explicitly or interactively with optional `fzf` multi-select, and emit Markdown or JSON output.
