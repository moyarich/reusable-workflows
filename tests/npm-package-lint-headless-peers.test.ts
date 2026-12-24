import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const workflow = readFileSync(
  new URL(
    "../.github/workflows/reusable_ci_npm-package-lint.yml",
    import.meta.url,
  ),
  "utf8",
);

function inlineScript(pattern: RegExp): string {
  const match = workflow.match(pattern);
  if (!match) throw Error("npm smoke-test script missing");
  return match[1]
    .split("\n")
    .map((line) => line.replace(/^ {10}/, ""))
    .join("\n");
}

const headless = inlineScript(
  /node --input-type=module - "\$package" <<'NODE' \|\| exit 1\n([\s\S]*?)\n {10}NODE/,
);
const peers = inlineScript(
  /node --input-type=module - "\$package" <<'NODE' > presentation-peers\.txt \|\| exit 1\n([\s\S]*?)\n {10}NODE/,
);

function withConsumer(run: (cwd: string) => void): void {
  const cwd = mkdtempSync(join(tmpdir(), "npm-headless-"));
  try {
    const dir = join(cwd, "node_modules", "@example", "widget");
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(
      join(cwd, "package.json"),
      '{"private":true,"type":"module"}',
    );
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({
        name: "@example/widget",
        type: "module",
        exports: {
          "./headless": {
            import: "./dist/headless.js",
            require: "./dist/headless.cjs",
          },
        },
        peerDependencies: {
          react: ">=18",
          motion: "^12.0.0",
          "@moyarich/console-core": "^0.3.0",
        },
        peerDependenciesMeta: {
          react: { optional: true },
          motion: { optional: true },
          "@moyarich/console-core": { optional: true },
        },
      }),
    );
    writeFileSync(
      join(dir, "dist", "headless.js"),
      "export const ok = true;\n",
    );
    writeFileSync(join(dir, "dist", "headless.cjs"), "exports.ok = true;\n");
    run(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function execute(script: string, cwd: string) {
  return spawnSync(
    process.execPath,
    ["--input-type=module", "-", "@example/widget"],
    {
      cwd,
      input: script,
      encoding: "utf8",
    },
  );
}

test("headless smoke imports both module formats without optional presentation peers", () => {
  withConsumer((cwd) => {
    const result = execute(headless, cwd);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("headless ESM and CommonJS imports passed");
  });
});

test("headless smoke detects unwanted transitive presentation peer installation", () => {
  withConsumer((cwd) => {
    const dir = join(cwd, "node_modules", "react");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "package.json"),
      '{"type":"module","exports":"./index.js"}',
    );
    writeFileSync(join(dir, "index.js"), "export default {};\n");
    const result = execute(headless, cwd);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(
      "Optional presentation peer unexpectedly installed: react",
    );
  });
});

test("smoke consumer installs all declared external optional peers, including motion", () => {
  withConsumer((cwd) => {
    const result = execute(peers, cwd);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim().split("\n").sort()).toEqual([
      "motion@^12.0.0",
      "react@>=18",
    ]);
  });
  expect(workflow).toContain("install_args+=(--omit=peer)");
  expect(workflow).toContain('m.exports?.["./headless"]&&optional?0:1');
});

const omissionGate = workflow.match(
  /if node -e '([^']+)' "\$package"; then\n\s+install_args\+=\(--omit=peer\)/,
)?.[1];

function shouldOmitPeers(manifest: Record<string, unknown>): boolean {
  if (!omissionGate) throw new Error("Headless peer omission gate missing.");
  const cwd = mkdtempSync(join(tmpdir(), "npm-peer-gate-"));
  try {
    writeFileSync(
      join(cwd, "workspace-packs.json"),
      JSON.stringify([{ name: "@example/widget", manifest }]),
    );
    const result = spawnSync(
      process.execPath,
      ["-e", omissionGate, "@example/widget"],
      { env: { ...process.env, RUNNER_TEMP: cwd }, encoding: "utf8" },
    );
    if (result.status === null) throw new Error(result.stderr);
    return result.status === 0;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("headless entry with mandatory React peer keeps normal peer installation", () => {
  expect(
    shouldOmitPeers({
      exports: { "./headless": "./dist/headless.js" },
      peerDependencies: { react: ">=18" },
    }),
  ).toBe(false);
});

test("headless entry with optional presentation peer isolates that peer", () => {
  expect(
    shouldOmitPeers({
      exports: { "./headless": "./dist/headless.js" },
      peerDependencies: { react: ">=18" },
      peerDependenciesMeta: { react: { optional: true } },
    }),
  ).toBe(true);
});

test("headless peer isolation excludes internal-only optional peers", () => {
  expect(
    shouldOmitPeers({
      exports: { "./headless": "./dist/headless.js" },
      peerDependencies: { "@moyarich/console-core": "^0.4.0" },
      peerDependenciesMeta: { "@moyarich/console-core": { optional: true } },
    }),
  ).toBe(false);
});

test("packages without a headless entry keep normal peer installation", () => {
  expect(
    shouldOmitPeers({
      exports: { ".": "./dist/index.js" },
      peerDependencies: { react: ">=18" },
      peerDependenciesMeta: { react: { optional: true } },
    }),
  ).toBe(false);
});
