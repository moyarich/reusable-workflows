import { test, expect } from "vitest";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  cpSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const workflow = readFileSync(
  new URL(
    "../../../../.github/workflows/reusable_release-drafter.yml",
    import.meta.url,
  ),
  "utf8",
);
const script = workflow
  .split("      - name: Preserve existing automatic draft identity")[1]
  .split("node --input-type=module <<'NODE'")[1]
  .split("\n          NODE")[0];
const release = (version, draft = true, target = "main") => ({
  tag_name: "@example/pkg@" + version,
  draft,
  target_commitish: target,
});
function select(version, releases) {
  const root = mkdtempSync(join(tmpdir(), "persistent-draft-"));
  try {
    const runtime = join(
      root,
      ".github/reusable-workflows-runtime/actions/release",
    );
    mkdirSync(runtime, { recursive: true });
    cpSync(new URL("../../../../actions/release/", import.meta.url), runtime, {
      recursive: true,
    });
    const markerDirectory = join(
      root,
      ".github/reusable-workflows-runtime/packages/workspace-tools/src/release-identity",
    );
    mkdirSync(markerDirectory, { recursive: true });
    cpSync(
      new URL(
        "../../../workspace-tools/src/release-identity/release-marker.ts",
        import.meta.url,
      ),
      join(markerDirectory, "release-marker.ts"),
    );
    const git = (...args) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    git("init");
    git(
      "-c",
      "user.name=CI",
      "-c",
      "user.email=ci@example.com",
      "commit",
      "--allow-empty",
      "-m",
      "release",
    );
    const commit = git("rev-parse", "HEAD");
    releases = releases.map((r) => {
      if (!r.staged) return r;
      const tag = r.canonicalTag ?? r.tag_name;
      git("tag", tag);
      const info = {
        schemaVersion: 1,
        tag,
        version: tag.split("@").at(-1),
        commit,
      };
      return {
        ...r,
        body: `<!-- release-publication:v1 ${Buffer.from(JSON.stringify(info)).toString("base64")} -->`,
      };
    });
    writeFileSync(join(root, "package.json"), JSON.stringify({ version }));
    writeFileSync(join(root, "releases.json"), JSON.stringify([releases]));
    writeFileSync(join(root, "output"), "");
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          TAG_PREFIX: "@example/pkg@",
          TARGET_PATH: ".",
          TARGET_BRANCH: "main",
          BUMP: "patch",
          RELEASES_FILE: join(root, "releases.json"),
          GITHUB_OUTPUT: join(root, "output"),
        },
      },
    );
    return {
      status: result.status,
      output: readFileSync(join(root, "output"), "utf8").trim(),
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("prepared unpublished draft wins over an extra next-version candidate", () => {
  expect(
    select("0.2.0", [
      release("0.1.0", false),
      release("0.2.0"),
      release("0.2.1"),
    ]),
  ).toEqual({ status: 0, output: "version=0.2.0" });
});
test("a single unpublished candidate stays editable until published", () => {
  expect(select("0.1.0", [release("0.1.0", false), release("0.1.1")])).toEqual({
    status: 0,
    output: "version=0.1.1",
  });
  expect(select("0.1.1", [release("0.1.1", false)])).toEqual({
    status: 0,
    output: "",
  });
});
test("ambiguous candidates and other target branches fail closed", () => {
  expect(select("0.1.0", [release("0.1.1"), release("0.2.0")]).status).not.toBe(
    0,
  );
  expect(select("0.1.1", [release("0.1.1", true, "other")]).status).not.toBe(0);
});

test("staged release is the baseline and the next ordinary draft stays editable", () => {
  const staged = { ...release("0.2.0"), staged: true };
  const fresh = select("0.2.0", [release("0.1.0", false), staged]);
  expect(fresh.status).toBe(0);
  expect(fresh.output).toMatch(/baseline-tag=@example\/pkg@0\.2\.0/);
  expect(fresh.output).toMatch(/baseline-sha=[a-f0-9]{40}/);
  expect(fresh.output).toMatch(/version=0\.2\.1$/);
  const existing = select("0.2.0", [staged, release("0.3.0")]);
  expect(existing.status).toBe(0);
  expect(existing.output).toMatch(/version=0\.3\.0$/);
});
test("a newer published version supersedes an older staged release", () => {
  const result = select("0.3.0", [
    { ...release("0.2.0"), staged: true },
    release("0.3.0", false),
    release("0.3.1"),
  ]);
  expect(result).toEqual({ status: 0, output: "version=0.3.1" });
});

test("opaque staged draft identities prevent reusing an already staged version", () => {
  const staged = {
    ...release("0.2.0"),
    tag_name: "opaque-draft-id",
    canonicalTag: "@example/pkg@0.2.0",
    staged: true,
  };
  const result = select("0.2.0", [
    release("0.1.0", false),
    staged,
    release("0.2.0"),
  ]);
  expect(result.status).toBe(0);
  expect(result.output).toMatch(/baseline-tag=@example\/pkg@0\.2\.0/);
  expect(result.output).toMatch(/version=0\.2\.1$/);
});


test("an ordinary temporary draft retains its canonical version", () => {
  const draft = {
    ...release("0.1.1"),
    tag_name: "untagged-example",
    body: "<!-- release-draft-sync:v2\ntag=@example/pkg@0.1.1\n-->",
  };
  expect(select("0.1.0", [release("0.1.0", false), draft])).toEqual({
    status: 0,
    output: "version=0.1.1",
  });
});
