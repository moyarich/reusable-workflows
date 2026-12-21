import { isFullGitSha } from "../git/reference.js";
import type { GitCommand } from "../git/command.js";

/** Confirm an exact tag mutation through the Git remote, not a potentially stale API read. */
export function verifyPushedReleaseTag(
  git: GitCommand,
  ref: string,
  expectedCommit: string,
): void {
  const output = git(["ls-remote", "--refs", "origin", ref]);
  const lines = output.split("\n").filter(Boolean);
  if (lines.length !== 1) throw Error("Release tag mutation not confirmed");
  const fields = lines[0]?.split("\t");
  if (
    fields?.length !== 2 ||
    fields[1] !== ref ||
    !isFullGitSha(fields[0]) ||
    fields[0].toLowerCase() !== expectedCommit.toLowerCase()
  )
    throw Error("Release tag mutation not confirmed");
}
