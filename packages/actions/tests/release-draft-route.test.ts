import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const workflow = parse(
  readFileSync(
    new URL(
      "../../../.github/workflows/rw_release-package-draft-auto.yml",
      import.meta.url,
    ),
    "utf8",
  ),
);
const script: string = workflow.jobs.route.steps.find(
  (step: { id?: string }) => step.id === "route",
).run;
const sha = "a".repeat(40);
const repo = "example/repo";
const approved = {
  number: 42,
  state: "closed",
  merged_at: "2026-01-01T00:00:00Z",
  merge_commit_sha: sha,
  base: { ref: "main" },
  head: { repo: { full_name: repo }, ref: "release/prepare-42" },
};
type Response = { stdout: string; status?: number };
const response = (...pages: unknown[][]): Response => ({
  stdout: JSON.stringify(pages),
});
const empty = response([]);
const failed = { stdout: "", status: 1 };
const repeat = (value: Response) => Array.from({ length: 4 }, () => value);

function run(responses: Response[], requested?: string) {
  const dir = mkdtempSync(join(tmpdir(), "release-route-"));
  try {
    const bin = join(dir, "bin");
    const calls = join(dir, "calls");
    const output = join(dir, "output");
    const summary = join(dir, "summary");
    mkdirSync(bin);
    responses.forEach(({ stdout, status = 0 }, i) => {
      writeFileSync(join(dir, `${i + 1}.stdout`), stdout);
      writeFileSync(join(dir, `${i + 1}.status`), String(status));
    });
    writeFileSync(
      join(bin, "gh"),
      `#!/usr/bin/env bash
set -euo pipefail
n=0
if [[ -f "$CALLS" ]]; then n="$(cat "$CALLS")"; fi
n=$((n+1))
printf '%s' "$n" > "$CALLS"
cat "$RESPONSES/$n.stdout"
exit "$(cat "$RESPONSES/$n.status")"
`,
      { mode: 0o755 },
    );
    writeFileSync(join(bin, "sleep"), "#!/usr/bin/env bash\nexit 0\n", {
      mode: 0o755,
    });
    const result = spawnSync("bash", ["-c", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: bin + ":" + process.env.PATH,
        CALLS: calls,
        RESPONSES: dir,
        GITHUB_EVENT_NAME:
          requested === undefined ? "push" : "workflow_dispatch",
        GITHUB_REPOSITORY: repo,
        GITHUB_REF_NAME: "main",
        GITHUB_SHA: sha,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        REQUESTED_PR: requested ?? "",
      },
    });
    if (result.error) throw result.error;
    const read = (path: string) =>
      existsSync(path) ? readFileSync(path, "utf8") : "";
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      calls: Number(read(calls)),
      output: read(output),
      summary: read(summary),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("automatic release draft routing", () => {
  it("recovers from CLI, empty and truncated JSON failures", () => {
    const result = run([
      failed,
      { stdout: "" },
      { stdout: "[[" },
      response([], [approved]),
    ]);
    expect(result.status).toBe(0);
    expect(result.calls).toBe(4);
    expect(result.output).toBe("pr-number=42\n");
    expect(result.summary).toContain("Approved release preparation: #42");
  });

  it("does not trust valid-looking output from a failed CLI", () => {
    const result = run([
      { ...response([approved]), status: 1 },
      ...repeat(empty).slice(0, 3),
    ]);
    expect(result.status).toBe(0);
    expect(result.calls).toBe(4);
    expect(result.output).toBe("pr-number=\n");
  });

  it("retries valid empty associations before finding a merge", () => {
    const result = run([empty, response([approved])]);
    expect(result.status).toBe(0);
    expect(result.calls).toBe(2);
    expect(result.output).toBe("pr-number=42\n");
  });

  it("routes genuine empty responses to ordinary drafting", () => {
    const result = run([failed, empty, empty, empty]);
    expect(result.status).toBe(0);
    expect(result.calls).toBe(4);
    expect(result.output).toBe("pr-number=\n");
    expect(result.summary).toContain("Ordinary release drafting");
  });

  it.each([
    failed,
    { stdout: "" },
    { stdout: "[[" },
    { stdout: "[]" },
    { stdout: "{}" },
    { stdout: "[{}]" },
    { stdout: "[[]]\n[[]]" },
    response([{ ...approved, number: null }]),
    response([{ ...approved, merged_at: undefined }]),
    response([{ ...approved, head: { ref: approved.head.ref } }]),
  ])("fails closed after unreadable responses: %j", (invalid) => {
    const result = run([empty, invalid, invalid, invalid]);
    expect(result.calls).toBe(4);
    expect(result.status).not.toBe(0);
    expect(result.output).toBe("");
    expect(result.stdout).toContain(
      "Unable to determine commit pull request association",
    );
  });

  it("ignores unrelated PRs, including PRs from deleted forks", () => {
    const unrelated = response([
      { ...approved, merge_commit_sha: "b".repeat(40) },
      { ...approved, state: "open", merged_at: null },
      { ...approved, base: { ref: "develop" } },
      {
        ...approved,
        head: { ...approved.head, repo: { full_name: "fork/repo" } },
      },
      { ...approved, head: { ...approved.head, repo: null } },
      { ...approved, head: { ...approved.head, ref: "feature/release" } },
    ]);
    const result = run(repeat(unrelated));
    expect(result.status).toBe(0);
    expect(result.output).toBe("pr-number=\n");
  });

  it("rejects ambiguous approved merges without routing", () => {
    const result = run([response([approved], [{ ...approved, number: 43 }])]);
    expect(result.status).not.toBe(0);
    expect(result.output).toBe("");
    expect(result.stdout).toContain("Ambiguous release preparation merge");
  });

  it.each(["", "42"])("preserves manual dispatch (%j)", (requested) => {
    const result = run([], requested);
    expect(result.status).toBe(0);
    expect(result.calls).toBe(0);
    expect(result.output).toBe(`pr-number=${requested}\n`);
  });

  it("rejects invalid manual PR numbers without calling GitHub", () => {
    const result = run([], "42x");
    expect(result.status).not.toBe(0);
    expect(result.calls).toBe(0);
    expect(result.output).toBe("");
  });
});
