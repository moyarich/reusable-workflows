import semver from "semver";
import { queryNpmField } from "./npm-registry.js";

export type RecoveryRegistryStatus = "published" | "missing" | "unknown";
export interface RecoveryRegistryState {
  npm: RecoveryRegistryStatus;
  github: RecoveryRegistryStatus;
  publishedRegistries: string[];
}

/** Inspect exact-version publication independently at both supported recovery registries. */
export function inspectRecoveryRegistryState(
  identity: { name: string; version: string },
  githubToken?: string,
  query: typeof queryNpmField = queryNpmField,
): RecoveryRegistryState {
  if (
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(identity.name) ||
    !semver.valid(identity.version)
  )
    throw new Error("Expected an exact package identity for recovery");
  const publishedRegistries: string[] = [];
  function inspect(url: string, token?: string): RecoveryRegistryStatus {
    try {
      const response = query(identity, { url, token }, "version");
      if (response === true) {
        publishedRegistries.push(url);
        return "published";
      }
      return response === null ? "missing" : "unknown";
    } catch {
      return "unknown";
    }
  }
  return {
    npm: inspect("https://registry.npmjs.org"),
    github: inspect("https://npm.pkg.github.com", githubToken),
    publishedRegistries,
  };
}
