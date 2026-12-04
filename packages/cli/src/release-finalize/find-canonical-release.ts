import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readDraftTag } from "../release-draft-sync/identity.ts";
import { readPublication } from "../../../workspace-tools/src/release-publication/publication.ts";

interface ReleaseCandidate {
  id: number;
  tag_name: string;
  draft: boolean;
  body?: string | null;
}

export function matchesCanonicalTag(
  release: ReleaseCandidate,
  tag: string,
): boolean {
  if (release.tag_name === tag) return true;
  if (!release.draft) return false;
  const body = release.body ?? "";
  const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
  if (tags.includes(tag) && tags.some((value) => value !== tag))
    throw Error("Conflicting release identity metadata: " + release.id);
  return tags.includes(tag);
}

export function findCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
): T | null {
  const candidates = releases.flat() as T[];
  const matches = candidates.filter((release) =>
    matchesCanonicalTag(release, tag),
  );
  if (matches.length > 1) throw Error("Ambiguous release identity: " + tag);
  return matches[0] ?? null;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const release = findCanonicalRelease(
    JSON.parse(readFileSync(0, "utf8")),
    process.argv[2],
  );
  if (release) console.log(JSON.stringify(release));
}
