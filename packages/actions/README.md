# GitHub Actions distribution

This package owns the action manifests, entry points, Vite configuration, and distribution. It consumes the compiled public exports of `@moyarich/workspace-tools` through a normal package dependency. It must not import sibling source files.

From the repository root:

```sh
npm run build:actions
npm run check:actions
```

The root build compiles Workspace Tools first, then builds this package's `dist/actions/` and assembles root `actions/`. Never edit generated root artifacts as authoritative sources.

The single Vite configuration builds the action adapters, release entries, and combined workflow CLI in separate native environments. `vite-plugin-static-copy` copies package-owned manifests and runtime schemas into the shared distribution.
