import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { applyReleaseFileUpdates } from "../../src/prepare-release/release-file-updates.js";

test("restores existing and removes newly created files when lockfile regeneration fails", () => {
  const root = mkdtempSync(join(tmpdir(), "release-updates-"));
  try {
    const manifest = join(root, "package.json");
    const lock = join(root, "package-lock.json");
    const changelog = join(root, "CHANGELOG.md");
    writeFileSync(manifest, "original");
    writeFileSync(lock, "");
    expect(() =>
      applyReleaseFileUpdates(
        root,
        [
          { file: manifest, content: "updated" },
          { file: changelog, content: "new" },
        ],
        () => {
          writeFileSync(lock, "changed");
          throw new Error("npm failed");
        },
      ),
    ).toThrow("npm failed");
    expect(readFileSync(manifest, "utf8")).toBe("original");
    expect(readFileSync(lock, "utf8")).toBe("");
    expect(existsSync(changelog)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
