import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  cpSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-drafter.yml",
    import.meta.url,
  ),
  "utf8",
);
const script = workflow
  .split("      - name: Check release eligibility and prepare native write")[1]
  ?.split("export RELEASES_FILE")[1]
  ?.match(/node --input-type=module <<'NODE'\n([\s\S]*?)\n\s*NODE/)?.[1];

const tag = "@example/mdx@0.1.1";
const body = "# Fixed\n\nPreserve `$CHANGES` and `$HOME` in examples.\n";
const draft = (id, tagName, notes = body) => ({
  id,
  tag_name: tagName,
  draft: true,
  prerelease: false,
  body: notes,
});

function prepare(releases, existingId = "", notes = body) {
  const root = mkdtempSync(join(tmpdir(), "native-release-write-"));
  try {
    execFileSync("git", ["init"], { cwd: root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=CI",
        "-c",
        "user.email=ci@example.com",
        "commit",
        "--allow-empty",
        "-m",
        "initial",
      ],
      { cwd: root },
    );
    const runtime = join(
      root,
      ".github/reusable-workflows-runtime/actions/release-runtime",
    );
    mkdirSync(runtime, { recursive: true });
    cpSync(
      new URL("../../../../actions/release-runtime/", import.meta.url),
      runtime,
      { recursive: true },
    );
    writeFileSync(join(root, "releases.json"), JSON.stringify([releases]));
    writeFileSync(join(root, "existing.md"), body);
    writeFileSync(join(root, "body.md"), notes);
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          RELEASES_FILE: join(root, "releases.json"),
          RELEASE_TAG: tag,
          RELEASE_VERSION: "0.1.1",
          RELEASE_NAME: "MDX v0.1.1",
          EXISTING_ID: existingId,
          EXISTING_BODY_FILE: join(root, "existing.md"),
          BODY_FILE: join(root, "body.md"),
          GITHUB_OUTPUT: join(root, "output"),
        },
      },
    );
    return {
      result,
      config:
        result.status === 0
          ? JSON.parse(
              readFileSync(
                join(root, ".github/release-drafter-write.json"),
                "utf8",
              ),
            )
          : undefined,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("native exact-tag draft writes", () => {
  it("delegates mutations to the native action and respects caller dry-run", () => {
    expect(script).toBeTruthy();
    const write = workflow
      .split("id: write-native")[1]
      ?.split("- name: Verify native result")[0];
    expect(write).toContain("release-drafter/release-drafter@v7.11.0");
    expect(write).toContain("publish: false");
    expect(write).toContain("dry-run: ${{ inputs.dry-run }}");
    expect(workflow).not.toMatch(/gh api\s+--method\s+(POST|PATCH)/);
  });

  it("allows an exact draft alongside unrelated versions", () => {
    const { result, config } = prepare(
      [draft(1, tag), draft(2, "@example/mdx@0.2.0")],
      "1",
    );
    expect(result.status, result.stderr).toBe(0);
    expect(config["tag-prefix"]).toBe(tag);
    expect(config["tag-template"]).toBe(tag);
    const restored = config.template.replaceAll(
      config.replacers[0].search,
      "$",
    );
    expect(restored).toBe(body.trimEnd());
  });

  it("refuses published tags, duplicates and ambiguous prefix candidates", () => {
    for (const releases of [
      [{ ...draft(1, tag), draft: false }],
      [draft(1, tag), draft(2, tag)],
      [draft(1, tag + "0")],
    ]) {
      expect(prepare(releases).result.status).not.toBe(0);
    }
  });

  it("refuses changed draft identities, edited notes and literal version tokens", () => {
    expect(prepare([draft(1, tag)], "2").result.status).not.toBe(0);
    expect(prepare([draft(1, tag, "edited")], "1").result.status).not.toBe(0);
    expect(prepare([], "", "$RESOLVED_VERSION").result.status).not.toBe(0);
  });
});
