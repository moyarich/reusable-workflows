import { describe, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-workspace-package.yml",
    import.meta.url,
  ),
  "utf8",
);
const script = workflow
  .split("id: drafts")[1]
  ?.match(/node --input-type=module <<'NODE'\n([\s\S]*?)\n\s*NODE/)?.[1];
const packages = [
  { name: "@example/ui", directory: "packages/ui", version: "0.2.0" },
  { name: "@example/core", directory: "packages/core", version: "0.1.0" },
];
const draft = {
  id: 42,
  tag_name: "@example/ui@0.2.0",
  draft: true,
  target_commitish: "main",
};
function select(releases, selector = "all") {
  const cwd = mkdtempSync(join(tmpdir(), "draft-release-selection-"));
  try {
    const runtime = join(
      cwd,
      ".github/reusable-workflows-runtime/actions/release",
    );
    mkdirSync(runtime, { recursive: true });
    cpSync(new URL("../../../../actions/release/", import.meta.url), runtime, {
      recursive: true,
    });
    const identityRuntime = join(
      cwd,
      ".github/reusable-workflows-runtime/packages/workspace-tools/src/release-identity",
    );
    mkdirSync(identityRuntime, { recursive: true });
    cpSync(
      new URL(
        "../../../workspace-tools/src/release-identity/release-identity.ts",
        import.meta.url,
      ),
      join(identityRuntime, "release-identity.ts"),
    );
    execFileSync("git", ["init", "-q"], { cwd });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=CI",
        "-c",
        "user.email=ci@example.com",
        "commit",
        "--allow-empty",
        "-qm",
        "initial",
      ],
      { cwd },
    );
    const sha = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd,
      encoding: "utf8",
    }).trim();
    for (const p of packages) {
      mkdirSync(join(cwd, p.directory), { recursive: true });
      writeFileSync(
        join(cwd, p.directory, "package.json"),
        JSON.stringify({ name: p.name, version: p.version }),
      );
    }
    writeFileSync(
      join(cwd, "package-releases.json"),
      JSON.stringify([releases]),
    );
    const output = join(cwd, "output");
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          DISCOVERED: JSON.stringify({ included: packages }),
          SELECTOR: selector,
          RUNNER_TEMP: cwd,
          GITHUB_OUTPUT: output,
          GITHUB_REF_NAME: "main",
          GITHUB_SHA: sha,
        },
      },
    );
    const matrix =
      result.status === 0
        ? JSON.parse(readFileSync(output, "utf8").split("\n")[0].slice(7))
        : undefined;
    return { result, matrix };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
describe("existing package draft selection", () => {
  it("selects only the matching unpublished draft, not published or unrelated packages", () => {
    const actual = select([
      draft,
      {
        id: 43,
        tag_name: "@example/core@0.1.0",
        draft: false,
        target_commitish: "main",
      },
      {
        id: 44,
        tag_name: "unrelated@1.0.0",
        draft: true,
        target_commitish: "main",
      },
    ]);
    expect(actual.result.status, actual.result.stderr).toBe(0);
    expect(actual.matrix.include).toEqual([
      {
        name: "@example/ui",
        directory: "packages/ui",
        version: "0.2.0",
        major: 0,
        releaseId: "42",
        releaseTag: "@example/ui@0.2.0",
        releaseName: "@example/ui v0.2.0",
        targetSha: expect.stringMatching(/^[a-f0-9]{40}$/),
      },
    ]);
  });
  it("selects a draft by canonical identity metadata instead of its temporary tag", () => {
    const actual = select([
      {
        ...draft,
        tag_name: "opaque-draft-identity",
        body: "<!-- release-draft-sync:v2\ntag=@example/ui@0.2.0\n-->",
      },
    ]);
    expect(actual.result.status, actual.result.stderr).toBe(0);
    expect(actual.matrix.include).toHaveLength(1);
    expect(actual.matrix.include[0].releaseId).toBe("42");
  });
  it("does not invent releases when there are no matching drafts", () => {
    for (const actual of [select([]), select([draft], "packages/core")]) {
      expect(actual.result.status, actual.result.stderr).toBe(0);
      expect(actual.matrix.include).toEqual([]);
    }
  });
  it("ignores future drafts until their manifest version is prepared", () => {
    expect(
      select([{ ...draft, tag_name: "@example/ui@0.3.0" }]).matrix.include,
    ).toEqual([]);
    expect(
      select([draft, { ...draft, id: 43, tag_name: "@example/ui@0.3.0" }])
        .matrix.include,
    ).toHaveLength(1);
  });
  it("skips staged drafts even when the manifest still matches", () => {
    expect(
      select([
        {
          ...draft,
          body: `<!-- release-publication:v1 ${Buffer.from(JSON.stringify({ schemaVersion: 1, tag: draft.tag_name, package: "@example/ui", version: "0.2.0" })).toString("base64")} -->`,
        },
      ]).matrix.include,
    ).toEqual([]);
  });
  it("rejects duplicate or different-branch drafts", () => {
    for (const releases of [
      [draft, { ...draft, id: 43 }],
      [{ ...draft, target_commitish: "other" }],
    ]) {
      expect(select(releases).result.status).not.toBe(0);
    }
  });
});
