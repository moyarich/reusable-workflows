# GitHub Actions distribution

This package owns the action manifests, entry points, bundle configurations, and distribution. It consumes the compiled public exports of `@moyarich/workspace-tools` through a normal package dependency. It must not import sibling source files.

From the repository root:

```sh
npm run build:actions
npm run check:actions
```

The root build compiles Workspace Tools first, then builds this package's `dist/actions/` and assembles root `actions/`. Never edit generated root artifacts as authoritative sources.
