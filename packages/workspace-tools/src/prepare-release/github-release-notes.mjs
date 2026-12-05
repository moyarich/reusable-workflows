import { execFileSync } from "node:child_process";

// Read-only GitHub sources. Standalone CLI users can supply reviewed notes
// without GitHub credentials; the reusable workflow supplies GH_TOKEN.
export function githubReleaseNotes(root, pkg, baseline, source) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GH_TOKEN) return "";
  const gh = (endpoint) =>
    JSON.parse(
      execFileSync("gh", ["api", "--paginate", "--slurp", endpoint], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ).flat();
  const prefixes = [
    ...new Set([pkg.name, pkg.directory === "." ? pkg.name : pkg.directory]),
  ];
  if (source === "draft") {
    const tags = new Set(
      prefixes.flatMap((prefix) => [
        prefix + "@" + pkg.version,
        prefix + "@v" + pkg.version,
      ]),
    );
    const drafts = gh("repos/" + repo + "/releases?per_page=100").filter(
      (release) => release.draft && tags.has(release.tag_name),
    );
    if (drafts.length > 1)
      throw new Error("Multiple matching drafts: " + pkg.name);
    return draftNotes(drafts[0]?.body ?? "");
  }
  const range = baseline.range;
  const commits = execFileSync(
    "git",
    ["log", "--format=%H", range, "--", pkg.directory],
    {
      cwd: root,
      encoding: "utf8",
    },
  )
    .trim()
    .split("\n")
    .filter(Boolean);
  const seen = new Set();
  const groups = new Map();
  for (const sha of commits) {
    for (const pr of gh(
      "repos/" + repo + "/commits/" + sha + "/pulls?per_page=100",
    )) {
      if (!pr.merged_at || seen.has(pr.number)) continue;
      seen.add(pr.number);
      const labels = new Set(
        (pr.labels ?? []).map((label) => label.name.toLowerCase()),
      );
      if (
        ["skip-changelog", "chore", "maintenance", "ci", "tests"].some(
          (label) => labels.has(label),
        )
      )
        continue;
      if (
        /^(chore|ci|test|build|style|refactor)(?:\([^)]*\))?:/i.test(
          pr.title,
        ) &&
        !labels.has("breaking")
      )
        continue;
      const files = gh(
        "repos/" + repo + "/pulls/" + pr.number + "/files?per_page=100",
      );
      const relevant = files.some(({ filename }) => {
        const prefix = pkg.directory === "." ? "" : pkg.directory + "/";
        if (!filename.startsWith(prefix)) return false;
        const local = filename.slice(prefix.length);
        return (
          !/(^|\/)(tests?|__tests__|__mocks__|__snapshots__)(\/|$)|\.(test|spec)\.[^/]+$/.test(
            local,
          ) && !/^(CHANGELOG\.md|package-lock\.json)$/.test(local)
        );
      });
      if (!relevant) continue;
      const category = labels.has("breaking")
        ? "Changed"
        : labels.has("enhancement") ||
            labels.has("feature") ||
            /^feat(?:\([^)]*\))?:/i.test(pr.title)
          ? "Added"
          : labels.has("bug") ||
              labels.has("fix") ||
              /^fix(?:\([^)]*\))?:/i.test(pr.title)
            ? "Fixed"
            : "Changed";
      if (!groups.has(category)) groups.set(category, []);
      groups
        .get(category)
        .push(
          "- " +
            pr.title.replace(/[\r\n]+/g, " ").trim() +
            " (#" +
            pr.number +
            ")",
        );
    }
  }
  return [...groups]
    .map(([category, lines]) => "### " + category + "\n\n" + lines.join("\n"))
    .join("\n\n");
}

// Convert the existing draft's public notes to Keep a Changelog categories,
// without importing generated-region metadata or installation instructions.
export function draftNotes(body) {
  const groups = new Map();
  let category = "Changed";
  let skippingInstall = false;
  let installFence = "";
  for (const raw of body.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (skippingInstall) {
      const fence = line.match(/^(`{3,}|~{3,})/)?.[1];
      if (fence && !installFence) installFence = fence;
      else if (fence && fence.startsWith(installFence)) installFence = "";
      if (fence || installFence || !/^#{2,3} /.test(line)) continue;
      skippingInstall = false;
    }
    if (/^## Install\b/i.test(line)) {
      skippingInstall = true;
      continue;
    }
    if (/^#{2,3} /.test(line)) {
      const heading = line.replace(/^#+\s*/, "").toLowerCase();
      category =
        {
          features: "Added",
          added: "Added",
          "bug fixes": "Fixed",
          fixed: "Fixed",
          removed: "Removed",
          deprecated: "Deprecated",
          security: "Security",
        }[heading] ?? "Changed";
      continue;
    }
    if (
      !line ||
      /^(?:[-*]\s*)?(?:initial release|no changes)\.?$/i.test(line) ||
      /^[-]{3,}$|^>|^\x60{3}/.test(line)
    )
      continue;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push("- " + line.replace(/^[-*]\s+/, ""));
  }
  return [...groups]
    .map(
      ([heading, lines]) =>
        "### " + heading + "\n\n" + [...new Set(lines)].join("\n"),
    )
    .join("\n\n");
}
