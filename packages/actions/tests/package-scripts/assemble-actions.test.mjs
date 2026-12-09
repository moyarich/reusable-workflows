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
    write("packages/runtime/dist/actions/example/run.sh");
    for (const name of [
      "check-dist-config.schema.json",
      "copy-config.schema.json",
    ])
      write("packages/workspace-tools/dist/schemas/" + name);
    for (const name of ["release", "check-dist", "resolve-workspaces"])
      write(
        "packages/metadata/dist/actions/" + name + "/action.yml",
        "runs:\n  using: composite\n  steps: []\n",
      );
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
    expect(readFileSync(join(root, "actions/example/run.sh"), "utf8")).toBe(
      "generated",
    );
  });
});

test("assembly rejects collisions without replacing existing output", () => {
  fixture((root, write) => {
    write("packages/metadata/dist/actions/example/run.sh");
    expect(() => assembleActions(root)).toThrow("duplicate action artifact");
    expect(readFileSync(join(root, "actions/stale.txt"), "utf8")).toBe(
      "previous",
    );
  });
});

test("assembly rejects missing artifacts without replacing existing output", () => {
  fixture((root) => {
    rmSync(join(root, "packages/metadata/dist/actions/release/action.yml"));
    expect(() => assembleActions(root)).toThrow("Missing action artifact");
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(true);
  });
});

test("assembly rejects missing manifest entrypoints", () => {
  fixture((root, write) => {
    write(
      "packages/metadata/dist/actions/example/action.yml",
      "runs:\n  using: node24\n  main: missing.mjs\n",
    );
    expect(() => assembleActions(root)).toThrow(
      "Missing or unsafe action runtime",
    );
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(true);
  });
});

test("assembly rejects missing composite shell runtimes", () => {
  fixture((root, write) => {
    write(
      "packages/metadata/dist/actions/example/action.yml",
      'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: bash "$GITHUB_ACTION_PATH/missing.sh"\n',
    );
    expect(() => assembleActions(root)).toThrow(
      "Missing or unsafe action runtime",
    );
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(true);
  });
});

test("assembly accepts composite shell runtimes from package contributors", () => {
  fixture((root, write) => {
    write(
      "packages/metadata/dist/actions/example/action.yml",
      'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: bash "$GITHUB_ACTION_PATH/run.sh"\n',
    );
    assembleActions(root);
    expect(existsSync(join(root, "actions/example/run.sh"))).toBe(true);
  });
});

test("assembly rejects missing shell runtimes referenced through action environment", () => {
  fixture((root, write) => {
    write(
      "packages/metadata/dist/actions/example/action.yml",
      'runs:\n  using: composite\n  steps:\n    - shell: bash\n      env:\n        SCRIPT: ${{ github.action_path }}/missing.sh\n      run: bash "$SCRIPT"\n',
    );
    expect(() => assembleActions(root)).toThrow(
      "Missing or unsafe action runtime",
    );
    expect(existsSync(join(root, "actions/stale.txt"))).toBe(true);
  });
});
