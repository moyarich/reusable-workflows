import { test, expect } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { assembleActions } from "../../../../scripts/assemble-actions.mjs";

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "assemble-actions-"));
  function write(path, content = "generated") {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  try {
    for (const name of ["runtime", "metadata"]) {
      write(
        "packages/" + name + "/package.json",
        JSON.stringify({ scripts: { "build:actions": "build" } }),
      );
    }
    for (const file of [
      "cli/index.mjs",
      "cli/copy-files-config.schema.json",
      "release-runtime/find-canonical-release.mjs",
      "release-runtime/finalize-staged-releases.mjs",
      "check-dist/index.mjs",
      "resolve-workspaces/index.mjs",
      "schemas/check-dist-config.schema.json",
      "schemas/copy-config.schema.json",
    ])
      write("packages/runtime/dist/actions/" + file);
    for (const name of ["release-runtime", "check-dist", "resolve-workspaces"])
      write("packages/metadata/dist/actions/" + name + "/action.yml");
    write("actions/stale.txt", "previous");
    run(root, write);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("assembly discovers contributors and removes stale output", () => {
  fixture((root) => {
    assembleActions(root);
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(false);
    expect(readFileSync(join(root, "actions/cli/index.mjs"), "utf8")).toBe(
      "generated",
    );
  });
});

test("assembly rejects collisions without replacing existing output", () => {
  fixture((root, write) => {
    write("packages/metadata/dist/actions/cli/index.mjs");
    expect(() => assembleActions(root)).toThrow("duplicate action artifact");
    expect(readFileSync(join(root, "actions/stale.txt"), "utf8")).toBe(
      "previous",
    );
  });
});

test("assembly rejects missing artifacts without replacing existing output", () => {
  fixture((root) => {
    rmSync(join(root, "packages/runtime/dist/actions/cli/index.mjs"));
    expect(() => assembleActions(root)).toThrow("Missing action artifact");
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(true);
  });
});
