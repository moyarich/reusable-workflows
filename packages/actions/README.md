# GitHub Actions distribution

This package owns the action manifests, entry points, Vite configuration, and distribution. It consumes the compiled public exports of `@moyarich/workspace-tools` through a normal package dependency. It must not import sibling source files.

From the repository root:

```sh
npm run build:actions
npm run check:actions
```

The root build compiles Workspace Tools first, then builds this package's `dist/actions/` and assembles root `actions/`. Never edit generated root artifacts as authoritative sources.

The single Vite configuration builds action adapters and release entries in native Vite environments, and uses `packageBin()` for the manifest-declared combined workflow CLI. `vite-plugin-static-copy` copies package-owned manifests and runtime schemas into the shared distribution.
