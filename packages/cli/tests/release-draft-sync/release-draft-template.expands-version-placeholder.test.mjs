import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const runtime = fileURLToPath(
  new URL(
    "../../../../actions/release-runtime/release-drafter-config.mjs",
    import.meta.url,
  ),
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

  it("omits generated install instructions, including the legacy placeholder", () => {
    for (const source of [template, template + "\n{{INSTALL_SECTION}}\n"]) {
      const result = generate("Package v{{VERSION}}", source);
      expect(result.template).toContain("## Release notes");
      expect(result.template).not.toMatch(
        /INSTALL_SECTION|## Install|npm install/,
      );
    }
  });
});
