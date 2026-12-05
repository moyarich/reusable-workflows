import type { ChangesetsPlan } from "./changesets-engine.ts";
import type { PublishedVersions } from "./publication-state.ts";

/** Prepared package identity shared by preparation reports and review selection. */
export type PreparedPackage = ChangesetsPlan["packages"][number];
export interface PreparationReport {
  packages: (PreparedPackage & {
    publishedVersion: string | null;
    reason?: string;
    gitBaseline?: { tags: string[]; range: string };
  })[];
  pending: string[];
  excludedPending: string[];
}
export type PreparationManifest = { packages: PreparedPackage[] };
export type { PublishedVersions };
