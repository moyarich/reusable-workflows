/** Guard a reviewed draft against replacement, publication, or content drift. */
export function verifyReviewedDraft(
  release: { id: number | string; draft: boolean; body?: string | null } | null,
  expectedId: string,
  expectedBody: string,
): void {
  if (!expectedBody) return;
  if (
    !release ||
    release.draft !== true ||
    String(release.id) !== expectedId ||
    (release.body ?? "").trimEnd() !== expectedBody.trimEnd()
  )
    throw Error("Reviewed draft changed or disappeared");
}

/** Ensure the branch still identifies the verified source commit. */
export function verifyReleaseBranch(
  expectedCommit: string,
  liveCommit: string,
): void {
  if (!/^[a-f0-9]{40}$/.test(expectedCommit) || expectedCommit !== liveCommit)
    throw Error("Release branch advanced or invalid commit identity");
}
