# Reusable Workflows playground

Private React/Vite application that renders documentation and workflow examples on GitHub Pages.

## Content sources

The Moyaforge MDX registry in `registry.config.ts` reads four authoritative content collections:

| Collection               | Source                               |
| ------------------------ | ------------------------------------ |
| Documentation            | `docs/`                              |
| Workflow Examples        | `examples/`                          |
| Workspace Tools          | `packages/workspace-tools/docs/`     |
| Workspace Tools Examples | `packages/workspace-tools/examples/` |

Paths are relative to the repository root. Edit the original Markdown or MDX files; do not duplicate documentation inside the app. Navigation and search are derived from registry metadata.

## Development

From the repository root, using Node.js 24 or later:

```sh
npm install
npm run dev
```

Build the Pages site with:

```sh
npm run build:playground
```

The playground is a documentation renderer, not an execution environment for GitHub Actions or the Node.js Workspace Tools APIs. Code examples are displayed for copying and running in a suitable local or CI environment.
