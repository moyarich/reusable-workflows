import { test, expect } from "vitest";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const cli = fileURLToPath(
  new URL(
    "../../../workspace-tools/dist/bin/workspace-tools.mjs",
    import.meta.url,
  ),
);
const release = (version, draft = true, target = "main") => ({
  tag_name: "@example/pkg@" + version,
  draft,
  target_commitish: target,
});
function select(version, releases) {
  const root = mkdtempSync(join(tmpdir(), "persistent-draft-"));
  try {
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
    releases = releases.map((record, index) => {
      const r = { id: index + 1, ...record };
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
    const result = spawnSync(process.execPath, [cli, "persistent-draft"], {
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
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      const expected =
        /Multiple unpublished drafts|Existing draft targets another branch/;
      if (!expected.test(result.stderr))
        throw new Error("Persistent draft CLI failed: " + result.stderr);
    }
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
