import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import type { ChangesetsPlan } from "./changesets-engine.js";

/** Apply release file updates and restore original files if lockfile regeneration fails. */
export function applyReleaseFileUpdates(
  root: string,
  updates: ChangesetsPlan["updates"],
  regenerateLockfile: (root: string) => void = regenerateReleaseLockfile,
): void {
  const lock = resolve(root, "package-lock.json");
  const originals = new Map(
    updates.map(({ file }) => [
      file,
      existsSync(file) ? readFileSync(file) : null,
    ]),
  );
  const originalLock = existsSync(lock) ? readFileSync(lock) : null;
  try {
    for (const { file, content } of updates) writeFileSync(file, content);
    if (
      updates.some(
        ({ file }) =>
          file.endsWith("/package.json") || file.endsWith("\\package.json"),
      )
    )
      regenerateLockfile(root);
  } catch (error) {
    for (const [file, content] of originals) {
      if (content === null) rmSync(file, { force: true });
      else writeFileSync(file, content);
    }
    if (originalLock !== null) writeFileSync(lock, originalLock);
    else rmSync(lock, { force: true });
    throw error;
  }
}

/** Regenerate the workspace lockfile without lifecycle scripts. */
export function regenerateReleaseLockfile(root: string): void {
  execFileSync(
    "npm",
    [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
  );
}
