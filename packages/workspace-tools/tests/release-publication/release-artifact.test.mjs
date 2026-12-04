import { test, expect } from "vitest";
import {
  artifactName,
  verifyArtifact,
} from "../../src/release-publication/release-artifact.ts";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

test("canonical names distinguish artifact formats and browser variants", () => {
  expect(
    artifactName({ type: "npm", name: "@moya/pkg", version: "1.2.3" }),
  ).toBe("moya-pkg-1.2.3.tgz");
  expect(
    artifactName({ type: "vscode", name: "moya.extension", version: "1.2.3" }),
  ).toBe("moya.extension-1.2.3.vsix");
  expect(
    artifactName({
      type: "browser",
      name: "extension",
      version: "1.2.3",
      variant: "firefox",
    }),
  ).toBe("extension-1.2.3-firefox.zip");
  expect(() =>
    artifactName({ type: "unknown", name: "extension", version: "1.2.3" }),
  ).toThrow();
});
test("VSIX validation checks publisher, name, version and digest", () => {
  const dir = mkdtempSync(join(tmpdir(), "artifact-"));
  try {
    mkdirSync(join(dir, "extension"));
    writeFileSync(
      join(dir, "extension/package.json"),
      JSON.stringify({
        publisher: "moya",
        name: "extension",
        version: "1.2.3",
      }),
    );
    const file = join(dir, "test.vsix");
    execFileSync("zip", ["-q", file, "extension/package.json"], { cwd: dir });
    const identity = {
      type: "vscode",
      name: "moya.extension",
      version: "1.2.3",
    };
    const digest = verifyArtifact(file, identity);
    expect(verifyArtifact(file, identity, digest)).toBe(digest);
    expect(() =>
      verifyArtifact(file, { ...identity, name: "other.extension" }),
    ).toThrow();
    expect(() => verifyArtifact(file, identity, "sha256:bad")).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
