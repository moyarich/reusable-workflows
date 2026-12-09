import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = readFileSync(
  new URL(
    "../../actions/release-drafter-check-release-eligibility-and-prepare-native-write/run.sh",
    import.meta.url,
  ),
  "utf8",
);
const script = workflow.match(
  /HAS_PACKAGE_CHANGES="\$\(node --input-type=module <<'NODE'\n([\s\S]*?)\n\s*NODE/,
)?.[1];

describe("automatic package draft eligibility", () => {
  it("ignores test and version-only changes but detects consumer-facing changes since the published tag", () => {
    expect(script).toBeTruthy();
    const root = mkdtempSync(join(tmpdir(), "package-draft-eligibility-"));
    const git = (...args) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" });
    const dir = "packages/mdx";
    const write = (file, content) =>
      writeFileSync(join(root, dir, file), content);
    const commit = () => {
      git("add", ".");
      git("commit", "-m", "change");
    };
    const check = () => {
      const result = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", script],
        {
          cwd: root,
          encoding: "utf8",
          env: { ...process.env, TARGET_PATH: dir, PREVIOUS_TAG: "mdx@0.1.0" },
        },
      );
      expect(result.status, result.stderr).toBe(0);
      return result.stdout;
    };
    try {
      mkdirSync(join(root, dir, "tests"), { recursive: true });
      git("init");
      git("config", "user.email", "ci@example.com");
      git("config", "user.name", "CI");
      const manifest = {
        name: "mdx",
        version: "0.1.0",
        dependencies: { yaml: "^2.0.0" },
      };
      write("package.json", JSON.stringify(manifest));
      write("index.ts", "export const value = 1;");
      write("tests/content.test.js", "// test");
      commit();
      git("tag", "mdx@0.1.0");
      write("tests/content.test.js", "// updated test");
      write("index.spec.ts", "// colocated test");
      write("CHANGELOG.md", "# Changelog");
      write(
        "package.json",
        JSON.stringify({
          ...manifest,
          version: "0.1.1",
          devDependencies: { vitest: "^5.0.0" },
        }),
      );
      commit();
      expect(check()).toBe("false");
      write("package.json", JSON.stringify({ ...manifest, private: false }));
      commit();
      expect(check()).toBe("false");
      write("package.json", JSON.stringify({ ...manifest, private: true }));
      commit();
      expect(check()).toBe("true");
      write(
        "package.json",
        JSON.stringify({ ...manifest, dependencies: { yaml: "^2.1.0" } }),
      );
      commit();
      expect(check()).toBe("true");
      write("package.json", JSON.stringify(manifest));
      write("index.ts", "export const value = 2;");
      commit();
      expect(check()).toBe("true");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
