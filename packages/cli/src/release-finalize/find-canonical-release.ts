import { selectRelease } from "../../../workspace-tools/src/release-publication/release-selection.ts";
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

export function selectCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
) {
  return selectRelease(releases.flat() as T[], tag, matchesCanonicalTag);
}

export function findCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
): T | null {
  return selectCanonicalRelease(releases, tag).release;
}
