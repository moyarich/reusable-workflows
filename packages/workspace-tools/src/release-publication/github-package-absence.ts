import { execFileSync } from "node:child_process";

/** Injectable npm command runner for registry discovery. */
export type RegistryCommand = (
  command: string,
  args: string[],
  options: {
    cwd: string;
    encoding: "utf8";
    stdio: ["ignore", "pipe", "pipe"];
    env?: NodeJS.ProcessEnv;
  },
) => string;

/** Verify a GitHub Packages miss with an owner-wide, authenticated inventory.
 * Repository-scoped tokens cannot prove owner-wide absence; require a
 * separately configured owner credential and a successful inventory response.
 */
export function verifyGitHubPackageAbsence(
  root: string,
  packageName: string,
  ownerToken: string | undefined,
  run: RegistryCommand = execFileSync,
): boolean {
  if (!ownerToken) return false;
  const match = /^@([a-z\d-]+)\/([a-z\d._-]+)$/i.exec(packageName);
  if (!match) return false;
  const [, owner, name] = match;
  const options = {
    cwd: root,
    env: { ...process.env, GH_TOKEN: ownerToken },
    encoding: "utf8" as const,
    stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"],
  };
  try {
    const account = JSON.parse(run("gh", ["api", "user"], options));
    if (account?.login?.toLowerCase() !== owner.toLowerCase()) {
      console.error(
        "GitHub package inventory credential does not belong to the package owner.",
      );
      return false;
    }
    const pages = JSON.parse(
      run(
        "gh",
        [
          "api",
          "--paginate",
          "--slurp",
          "user/packages?package_type=npm&per_page=100",
        ],
        options,
      ),
    );
    return (
      Array.isArray(pages) &&
      pages.length > 0 &&
      pages.every(
        (page) =>
          Array.isArray(page) &&
          page.every(
            (entry) =>
              typeof entry?.name === "string" &&
              ![name.toLowerCase(), packageName.toLowerCase()].includes(
                entry.name.toLowerCase(),
              ),
          ),
      )
    );
  } catch (error) {
    const failure = error as { status?: number; stderr?: string | Buffer };
    const status = String(failure.stderr ?? "").match(/HTTP (\d{3})/)?.[1];
    console.error(
      "GitHub package inventory verification failed" +
        (status ? " (HTTP " + status + ")" : "") +
        "; check the owner credential and read:packages permission.",
    );
    return false;
  }
}
