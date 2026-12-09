import { validateReleaseMarker } from "../release-identity/release-marker.js";

export interface RecoveryReleaseBackupRecord {
  id: number;
  body?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  immutable?: boolean;
}

export interface RecoveryReleaseBackup {
  releaseId: string;
  bodyBase64: string;
  updatedAt: string;
  seedSha: string;
  disposition: "eligible" | "audit-only" | "blocked";
}

/** Derive backup metadata and mutation eligibility from a release snapshot. */
export function prepareRecoveryReleaseBackup(
  release: RecoveryReleaseBackupRecord | null,
  tag: string,
  operation: "reset" | "restore",
  dryRun: boolean,
  skipFinalized: boolean,
): RecoveryReleaseBackup {
  if (!tag || !["reset", "restore"].includes(operation))
    throw Error("Invalid recovery backup configuration");
  if (!release)
    return {
      releaseId: "",
      bodyBase64: "",
      updatedAt: "",
      seedSha: "",
      disposition: "eligible",
    };
  if (
    !Number.isSafeInteger(release.id) ||
    release.id <= 0 ||
    (release.body != null && typeof release.body !== "string") ||
    (release.immutable !== undefined && typeof release.immutable !== "boolean")
  )
    throw Error("Invalid recovery release record");
  const body = release.body ?? "";
  const marker = validateReleaseMarker(body, { tag });
  const seedSha = "seed-sha" in marker ? (marker["seed-sha"] ?? "") : "";
  if (seedSha && !/^[a-f0-9]{40}$/i.test(seedSha))
    throw Error("Invalid release seed SHA");
  const updatedAt = release.updated_at ?? release.created_at ?? "";
  if (typeof updatedAt !== "string" || /[\r\n]/.test(updatedAt))
    throw Error("Invalid recovery release timestamp");
  return {
    releaseId: String(release.id),
    bodyBase64: Buffer.from(body, "utf8").toString("base64"),
    updatedAt,
    seedSha,
    disposition: !release.immutable
      ? "eligible"
      : operation === "restore" && (dryRun || skipFinalized)
        ? "audit-only"
        : "blocked",
  };
}
