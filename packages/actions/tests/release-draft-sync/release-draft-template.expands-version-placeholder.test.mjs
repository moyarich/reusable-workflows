import { finalizeChangelog } from "../../../workspace-tools/src/prepare-release/keep-a-changelog.ts";
import { draftNotes } from "../../../workspace-tools/src/prepare-release/github-release-notes.ts";
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const runtime = fileURLToPath(
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      "console.log(import.meta.resolve(process.argv[1]))",
      "@moyarich/workspace-tools/release/release-drafter-config",
    ],
    { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" },
  ).trim(),
);
const template = readFileSync(
  new URL("../../../../.github/release-drafter-template.yml", import.meta.url),
  "utf8",
);

function generate(name, source = template, version = "0.2.1") {
  const dir = mkdtempSync(join(tmpdir(), "release-drafter-config-"));
  try {
    const sourceFile = join(dir, "template.yml");
    const configFile = join(dir, "generated.yml");
    writeFileSync(sourceFile, source);
    execFileSync(process.execPath, [runtime, sourceFile, configFile], {
      env: {
        RELEASE_NAME_INPUT: name,
        TAG_PREFIX: "@example/pkg@",
        PACKAGE_NAME: "@example/pkg",
        TARGET_PATH: "packages/pkg",
        INPUT_VERSION: version,
      },
    });
    return parse(readFileSync(configFile, "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("shared Release Drafter rendering", () => {
  it("supports canonical and legacy release-name version placeholders", () => {
    for (const placeholder of ["{{VERSION}}", "$RESOLVED_VERSION"]) {
      const result = generate("Package v" + placeholder);
      expect(result["name-template"]).toBe("Package v0.2.1");
      expect(result["tag-template"]).toBe("@example/pkg@0.2.1");
    }
    expect(generate("Package v{{VERSION}}", template, "")["tag-template"]).toBe(
      "@example/pkg@$RESOLVED_VERSION",
    );
  });

  it("renders changelog categories that Workspace Tools can import and finalize", () => {
    const config = generate("Package v{{VERSION}}");
    const categories = config.categories.filter(({ title }) => title);
    expect(categories.map(({ title }) => title).sort()).toEqual([
      "Added",
      "Changed",
      "Deprecated",
      "Fixed",
      "Removed",
      "Security",
    ]);
    expect(
      categories.find(({ title }) => title === "Changed").when,
    ).toBeUndefined();
    expect(
      categories.find(({ title }) => title === "Added")["semver-increment"],
    ).toBe("minor");
    expect(config.categories).toContainEqual({
      type: "version-resolver",
      "semver-increment": "major",
      when: { label: "breaking" },
    });
    const changes = categories
      .map(
        ({ title }) =>
          config["category-template"].replace("$TITLE", title) +
          "\n\n- " +
          title +
          " entry",
      )
      .join("\n\n");
    const body = config.template.replace("$CHANGES", changes);
    const final = finalizeChangelog(
      "# Changelog\n\n## [Unreleased]\n",
      "0.2.1",
      draftNotes(body),
      undefined,
      "2026-12-04",
    );
    for (const { title } of categories)
      expect(final).toContain("### " + title + "\n\n- " + title + " entry");
    expect(final).toContain("## [0.2.1] - 2026-12-04");
  });

  it("omits generated install instructions", () => {
    const result = generate("Package v{{VERSION}}");
    expect(result.template).toContain("## Release notes");
    expect(result.template).not.toMatch(
      /INSTALL_SECTION|## Install|npm install/,
    );
  });
});
