import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";
import { listGitHubReleases } from "../release-finalize/github-releases.js";
import { Command } from "commander";
import { execFileSync } from "node:child_process";
import { readFileSync, appendFileSync } from "node:fs";
import {
  ensureReleaseRecord,
  type ReleaseRecordApi,
} from "./release-record.ts";

/** Create the release-record CLI command. */
export function createReleaseRecordCommand(): Command {
  return new Command("release-record").action(() => {
    const env = process.env;
    const repo = env.GITHUB_REPOSITORY || "";
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !env.GITHUB_OUTPUT)
      throw Error("Invalid workflow environment");
    const root = githubRepositoryPath(repo);
    const path = root + "/releases";
    const gh = (args: string[], fields?: Record<string, string | boolean>) =>
      JSON.parse(
        executeGitHubApi(
          ["api", ...args, ...(fields ? ["--input", "-"] : [])],
          fields ? { input: JSON.stringify(fields) } : {},
        ),
      );
    const api: ReleaseRecordApi = {
      list: () =>
        listGitHubReleases(repo) as ReturnType<ReleaseRecordApi["list"]>,
      get: (id) => gh([path + "/" + id]),
      create: (fields) => gh(["--method", "POST", path], fields),
      update: (id, fields) =>
        gh(["--method", "PATCH", path + "/" + id], fields),
      branchCommit: (branch) =>
        gh([root + "/git/ref/heads/" + encodeURIComponent(branch)]).object.sha,
    };
    const result = ensureReleaseRecord(api, {
      tag: env.RELEASE_TAG || "",
      name: env.RELEASE_NAME || "",
      notes: readFileSync(env.NOTES_FILE || "", "utf8").replace(/\n+$/, ""),
      targetRef: env.TARGET_REF || "",
      targetCommit: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      draft: env.DRAFT === "true",
      expectedBranch: env.EXPECTED_BRANCH || "",
      expectedDraftId: env.EXISTING_DRAFT_ID || "",
      expectedDraftBody: env.EXPECTED_DRAFT_BODY || "",
    });
    appendFileSync(
      env.GITHUB_OUTPUT,
      Object.entries(result)
        .map(([k, v]) => k + "=" + v)
        .join("\n") + "\n",
    );
    console.log(JSON.stringify(result));
  });
}
