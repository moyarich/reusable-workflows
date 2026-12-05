# GitHub Actions distribution

Root `actions/` is generated and committed for GitHub Actions consumers. Author manifests in `packages/actions/actions/` and runtime implementations in `packages/workspace-tools/src/`.

Each package builds its own `dist/actions/` artifacts. The root assembly script merges them, rejects collisions and replaces the generated distribution.

```sh
npm run build:actions
npm run check:actions
```

To verify recovery in a disposable checkout, delete root `actions/` before building. Never edit generated files as authoritative sources.
