/** Pure release-note extraction and content classification. */
export function changelogSection(markdown: string, version: string) {
  if (!version) return "";
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const heading = new RegExp(
    "^##\\s+\\[?" + escaped + "\\]?(?:\\s+-\\s+.+)?\\s*$",
  );
  const notes: string[] = [];
  let collecting = false;
  for (const line of markdown.split("\n")) {
    if (!collecting && heading.test(line.trim())) {
      collecting = true;
      continue;
    }
    if (collecting && /^##\s+/.test(line)) break;
    if (collecting) notes.push(line);
  }
  return notes.join("\n").trim();
}
export function hasMeaningfulGeneratedBody(body: string) {
  return (
    body
      .replace(
        /^---\r?\n> \[!WARNING\]\r?\n> Release Drafter could not find a previous \*\*published release\*\* for \x60[^\r\n]+\x60\. This draft was created \*\*without a comparison baseline\*\*\.\r?\n\r?\n> \[!IMPORTANT\]\r?\n> Treat this draft as a manual starting point\.\r?\n> Review the proposed version, tag, and notes before publishing\.\r?\n\r?\nIf you did not expect this to happen, \[open an issue\]\(https:\/\/github\.com\/release-drafter\/release-drafter\/issues\/new\?template=previous-published-release-not-found\.yml\)\.\r?\n(?:[ \t]*\r?\n)*---[ \t]*$/gm,
        "",
      )
      .replace(
        /^<!-- release-draft-sync:candidate package=[^\r\n]+ -->[ \t]*$/gm,
        "",
      )
      .replace(
        /^## Install[ \t]*\r?\n(?:[ \t]*\r?\n)*\x60{3}sh\r?\nnpm install [^\r\n]+\r?\n\x60{3}[ \t]*$/gm,
        "",
      )
      .replace(/^[ \t]*[*-]\s*No changes\.?[ \t]*$/gim, "")
      .replace(
        /^[ \t]*#+[ \t]+(?:Changes|Release notes|What's Changed)[ \t]*$/gim,
        "",
      )
      .trim().length > 0
  );
}
