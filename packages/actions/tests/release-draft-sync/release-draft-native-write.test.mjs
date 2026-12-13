import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-drafter.yml",
    import.meta.url,
  ),
  "utf8",
);
const runtime = fileURLToPath(
  new URL(
    "../../../workspace-tools/dist/bin/workspace-tools.mjs",
    import.meta.url,
  ),
);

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
    mkdirSync(join(root, ".github"), { recursive: true });
    writeFileSync(join(root, "releases.json"), JSON.stringify([releases]));
    writeFileSync(join(root, "existing.md"), body);
    writeFileSync(join(root, "body.md"), notes);
    writeFileSync(join(root, "output"), "");
    const result = spawnSync(
      process.execPath,
      [runtime, "prepare-native-draft-write", join(root, "releases.json")],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          RELEASE_TAG: tag,
          RELEASE_VERSION: "0.1.1",
          RELEASE_NAME: "MDX v0.1.1",
          PACKAGE_NAME: "@example/mdx",
          TARGET_KEY: "packages/mdx",
          SEED_SHA: "abc123",
          EXISTING_ID: existingId,
          EXISTING_BODY_FILE: join(root, "existing.md"),
          BODY_FILE: join(root, "body.md"),
          GITHUB_OUTPUT: join(root, "output"),
        },
      },
    );
    return {
      result,
      outputs: readFileSync(join(root, "output"), "utf8"),
      config:
        result.status === 0 &&
        existsSync(join(root, ".github/release-drafter-write.json"))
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
  it("keeps native rendering in preview and writes by the selected draft ID", () => {
    const write = workflow
      .split("id: write-native")[1]
      ?.split("- name: Verify release result")[0];
    expect(write).toContain("!inputs.dry-run");
    expect(write).toContain('gh api --method PATCH "$endpoint/$EXISTING_ID"');
    expect(write).toContain('gh api --method POST "$endpoint"');
    expect(write.indexOf('[[ -z "$canonical" ]]')).toBeLessThan(
      write.indexOf("--method POST"),
    );
  });

  it("pins approved drafts to the reviewed commit even after the branch advances", () => {
    expect(workflow).toContain(
      "ref: ${{ inputs.approved-sha || inputs.target-branch }}",
    );
    expect(workflow).toContain(
      'test "$(git rev-parse HEAD)" = "$APPROVED_SHA"',
    );
    expect(
      workflow.match(/Approved commit is no longer an ancestor/g),
    ).toHaveLength(3);
    expect(workflow).toContain(
      'TARGET_COMMITISH="${APPROVED_SHA:-$TARGET_BRANCH}"',
    );
    expect(workflow).toContain('--arg branch "$TARGET_COMMITISH"');
    expect(workflow).toContain("target_commitish:$approved");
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
    expect(restored).toContain("<!-- release-draft-sync:v2\n");
    expect(restored).toContain("tag=" + tag + "\n");
    expect(restored.endsWith(body.trimEnd())).toBe(true);
  });

  it("skips published versions even when several draft records claim the same tag", () => {
    const { result, outputs, config } = prepare([
      { ...draft(1, tag), draft: false },
      draft(2, tag),
      draft(3, tag),
    ]);
    expect(result.status, result.stderr).toBe(0);
    expect(outputs).toContain("reason=already published");
    expect(config).toBeUndefined();
  });

  it("refuses duplicate canonical drafts but ignores unrelated tag prefixes", () => {
    expect(prepare([draft(1, tag), draft(2, tag)]).result.status).not.toBe(0);
    const unrelated = prepare([draft(1, tag + "0")]);
    expect(unrelated.result.status, unrelated.result.stderr).toBe(0);
  });

  it("refuses changed draft identities, edited notes and literal version tokens", () => {
    expect(prepare([draft(1, tag)], "2").result.status).not.toBe(0);
    expect(prepare([draft(1, tag, "edited")], "1").result.status).not.toBe(0);
    expect(prepare([], "", "$RESOLVED_VERSION").result.status).not.toBe(0);
  });
});
