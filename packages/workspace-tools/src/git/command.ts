import { execFileSync } from "node:child_process";

export type GitCommand = (args: string[]) => string;

/** Bind Git execution to an optional checkout without invoking a shell. */
export function createGitCommand(root?: string, trim = true): GitCommand {
  return (args) => {
    const output = execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
    return trim ? output.trim() : output;
  };
}
