# GitHub Actions distribution

This package owns the GitHub Actions integration: composite action manifests, action-specific shell scripts, and their static distribution. Workspace Tools owns the business logic, public package exports, executables, and schemas. Actions consume the installed package rather than importing sibling source files or bundling its implementation.

## Using actions

Reusable workflows initialize Workspace Tools for each job that requires it. Direct action consumers must initialize it before invoking package-dependent actions. Pin both actions to the same revision:

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: moyarich/reusable-workflows/actions/setup-workspace-tools@v0
  - uses: moyarich/reusable-workflows/actions/issue-dependency-tree@v0
```

Use a specific release or commit SHA instead of the moving `v0` alias for reproducible builds. The setup action installs the package corresponding to the selected action revision by default. Set `workspace-tools-source` to an explicit registry version or supported checkout source to override it.

## Building the distribution

From the repository root:

```sh
npm run build:actions
npm run check:actions
```

The root build compiles Workspace Tools for its schemas, copies the authored action files into `packages/actions/dist/actions/`, and assembles root `actions/`. The actions build uses native Node.js file copying, not a JavaScript bundler.

Edit `packages/actions/actions/` as the authoritative source. Root `actions/` is generated. It contains action integration files and shared schemas, not a duplicate Workspace Tools CLI or release implementation.

## Architecture

- Workflows orchestrate jobs, permissions, inputs, outputs, and actions.
- Actions adapt GitHub Actions inputs and outputs to installed package commands and public exports.
- Workspace Tools implements reusable logic independently of GitHub Actions.
