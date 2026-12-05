import { selectRelease } from "../release-publication/release-selection.js";
import { readDraftTag } from "../release-identity/release-marker.js";
import { readPublication } from "../release-publication/publication.js";

export interface ReleaseCandidate {
  id: number;
  tag_name: string;
  draft: boolean;
  body?: string | null;
}

export function matchesCanonicalTag(
  release: ReleaseCandidate,
  tag: string,
): boolean {
  if (!release.draft) return release.tag_name === tag;
  const body = release.body ?? "";
  const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
  if (
    (release.tag_name === tag || tags.includes(tag)) &&
    tags.some((value) => value !== tag)
  )
    throw Error("Conflicting release identity metadata: " + release.id);
  return release.tag_name === tag || tags.includes(tag);
}

export function selectCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
) {
  return selectRelease<T>(releases.flat() as T[], tag, matchesCanonicalTag);
}

export function findCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
): T | null {
  return selectCanonicalRelease<T>(releases, tag).release;
}
