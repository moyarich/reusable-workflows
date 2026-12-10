import { assertMutableRelease } from "./immutable-release-policy.js";
import { selectRecoveryRelease } from "./recovery-release-selection.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";

/** Revalidate live canonical release identity before a recovery mutation. */
export function verifyRecoveryMutation<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
  options: { expectedId?: string; requireDraft?: boolean } = {},
): T | null {
  const { release } = selectRecoveryRelease(releases, [], tag, "package-json");
  if (
    options.expectedId !== undefined &&
    String(release?.id ?? "") !== options.expectedId
  )
    throw Error("Recovery release changed since resolution");
  if (release) {
    if (
      !Number.isSafeInteger(release.id) ||
      release.id <= 0 ||
      typeof release.draft !== "boolean"
    )
      throw Error("Invalid live recovery release");
    assertMutableRelease(release);
    if (options.requireDraft && !release.draft)
      throw Error("Recovery tag is owned by a published release");
  }
  return release;
}
