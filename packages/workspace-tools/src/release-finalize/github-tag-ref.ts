import { execFileSync } from "node:child_process";

export type GitHubTagRef =
  | { state: "present"; sha: string }
  | { state: "absent" }
  | { state: "unknown"; reason: string };

export type GitHubTagRefRequest = (path: string) => string;

/** Query an exact Git tag, preserving unknown state on API or decoding failure. */
export function lookupGitHubTagRef(
  repository: string,
  tag: string,
  request: GitHubTagRefRequest = (path) =>
    execFileSync("gh", ["api", path], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
): GitHubTagRef {
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    !tag ||
    /[\r\n\0]/.test(tag)
  )
    throw Error("Invalid GitHub tag lookup identity");
  let response: string;
  try {
    response = request(
      "repos/" + repository + "/git/ref/tags/" + encodeURIComponent(tag),
    );
  } catch (error) {
    const stderr = String(
      (error as { stderr?: unknown } | null)?.stderr ?? "",
    ).trimEnd();
    if (/\(HTTP 404\)$/.test(stderr)) return { state: "absent" };
    return { state: "unknown", reason: "GitHub tag lookup failed" };
  }
  try {
    const result = JSON.parse(response);
    const sha = result?.object?.sha;
    if (
      result?.ref !== "refs/tags/" + tag ||
      typeof sha !== "string" ||
      !/^[a-f0-9]{40}$/i.test(sha)
    )
      return {
        state: "unknown",
        reason: "Invalid GitHub tag reference response",
      };
    return { state: "present", sha };
  } catch {
    return { state: "unknown", reason: "Invalid GitHub tag reference JSON" };
  }
}

/** Require confirmed tag state before making a release mutation. */
export function requireKnownGitHubTagRef(
  result: GitHubTagRef,
): Exclude<GitHubTagRef, { state: "unknown" }> {
  if (result.state === "unknown")
    throw Error(result.reason + "; state is unknown");
  return result;
}
