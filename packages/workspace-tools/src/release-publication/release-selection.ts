interface ReleaseRecord {
  id: number;
  tag_name: string;
  draft: boolean;
}

export type ReleaseSelection<T> =
  | { action: "skipped"; release: T; reason: "already published" }
  | { action: "reused"; release: T }
  | { action: "create"; release: null };

/** Decide which record owns a release identity before any workflow writes it. */
export function selectRelease<T extends ReleaseRecord>(
  releases: readonly T[],
  tag: string,
  matchesDraft: (release: T, tag: string) => boolean = (release, tag) =>
    release.tag_name === tag,
): ReleaseSelection<T> {
  const published = releases.find(
    (release) => !release.draft && release.tag_name === tag,
  );
  if (published)
    return {
      action: "skipped",
      release: published,
      reason: "already published",
    };

  const drafts = releases.filter(
    (release) => release.draft && matchesDraft(release, tag),
  );
  if (drafts.length > 1) throw Error("Ambiguous release identity: " + tag);
  if (drafts.length === 1) return { action: "reused", release: drafts[0] };
  return { action: "create", release: null };
}
