import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const snapshot = readFileSync(
  new URL(
    "../packages/actions/actions/release-recovery-snapshot/run.sh",
    import.meta.url,
  ),
  "utf8",
);

const afterState = readFileSync(
  new URL(
    "../packages/actions/actions/release-recovery-after-state/run.sh",
    import.meta.url,
  ),
  "utf8",
);

describe("release recovery tag contract", () => {
  for (const operation of ["reset", "restore"]) {
    it(`${operation} uses manifest names for root and workspace packages`, () => {
      const source = readFileSync(
        new URL(
          `../.github/workflows/reusable_release-${operation}.yml`,
          import.meta.url,
        ),
        "utf8",
      );
      expect(snapshot).toContain('TAG="$PACKAGE_NAME@$VERSION"');
      const action = readFileSync(
        new URL(
          "../packages/actions/actions/" +
            (operation === "reset"
              ? "release-reset-resolve-package-identity"
              : "release-restore-resolve-historical-package-identity") +
            "/run.sh",
          import.meta.url,
        ),
        "utf8",
      );
      expect(action).toContain("workspace-tools recovery-identity");
      expect(source).toContain("ref: ${{ job.workflow_sha }}");
      expect(source).toContain('node-version: "24"');
      expect(action).not.toContain('TAG_PREFIX="$PACKAGE_NAME@"');
      expect(action).not.toContain('TAG_PREFIX="$PACKAGE_DIRECTORY@"');
      expect(action).toContain("workspace-tools recovery-release-backup");
      expect(snapshot).toContain('TAG="$EXACT_TAG"');
      const bulk = readFileSync(
        new URL(
          `../.github/workflows/reusable_release-bulk-${operation}.yml`,
          import.meta.url,
        ),
        "utf8",
      );
      expect(bulk).toContain("match-mode: ${{ inputs.match-mode }}");
      expect(bulk).toContain("exact-tag: ${{ inputs.exact-tag }}");
      expect(bulk).not.toContain("matrix.directory, matrix.version");
    });
  }
});

describe("release cleanup verification contract", () => {
  const source = readFileSync(
    new URL(
      "../.github/workflows/reusable_release-delete-tag.yml",
      import.meta.url,
    ),
    "utf8",
  );

  it("requires confirmed absence before deletion and after cleanup", () => {
    const resolve = readFileSync(
      new URL(
        "../packages/actions/actions/release-delete-resolve/run.sh",
        import.meta.url,
      ),
      "utf8",
    );
    const verify = readFileSync(
      new URL(
        "../packages/actions/actions/release-delete-verify/run.sh",
        import.meta.url,
      ),
      "utf8",
    );
    for (const step of [resolve, verify]) {
      expect(step).toContain("HTTP 404");
      expect(step).toContain('2>"$REF_ERROR"');
      expect(step).toContain("state is unknown");
      expect(step).toContain("exit 1");
    }
    expect(resolve).toContain("jq -er");
    expect(source).toContain(
      "deleted: ${{ steps.verify.outputs.deleted || 'false' }}",
    );
  });
});

describe("recovery audit snapshots", () => {
  for (const operation of ["reset", "restore"]) {
    it(`${operation} rejects ambiguous before-state and reports unknown after-state`, () => {
      const source = readFileSync(
        new URL(
          `../.github/workflows/reusable_release-${operation}.yml`,
          import.meta.url,
        ),
        "utf8",
      );
      expect(snapshot).toContain("before-state is ambiguous");
      expect(source).toContain(
        "uses: ./.github/workflows/reusable_release-recovery-snapshot.yml",
      );
      expect(source).toContain(
        "uses: ./.github/workflows/reusable_release-recovery-after-state.yml",
      );
      expect(afterState).toContain("after-state is ambiguous");
      expect(afterState).toContain(
        "After-state tag response has no valid object SHA",
      );
      expect(afterState).toContain("RELEASE_STATUS=unknown");
      expect(afterState).toContain("TAG_STATUS=unknown");
      expect(afterState.match(/git\/ref\/tags\/\$ENCODED_TAG/g)).toHaveLength(
        1,
      );
      expect(snapshot.match(/git\/ref\/tags\/\$ENCODED_TAG/g)).toHaveLength(1);
    });
  }
});

describe("live recovery mutation protection", () => {
  it("uses the shared guard before deletion and prevents fuzzy restore deletion", () => {
    const deletion = readFileSync(
      new URL(
        "../packages/actions/actions/release-delete-execute/run.sh",
        import.meta.url,
      ),
      "utf8",
    );
    const restore = readFileSync(
      new URL(
        "../.github/workflows/reusable_release-restore.yml",
        import.meta.url,
      ),
      "utf8",
    );
    expect(deletion).toContain(
      'workspace-tools recovery-mutation-guard "$RESOLVED_TAG" "$RELEASE_ID"',
    );
    expect(deletion).toContain(
      'workspace-tools recovery-mutation-guard "$RESOLVED_TAG" ""',
    );
    expect(restore).toContain("exact-only: true");
  });
  it("uses draft-only protection and a ref lease before moving tags", () => {
    const move = readFileSync(
      new URL(
        "../packages/actions/actions/release-move-tag/run.sh",
        import.meta.url,
      ),
      "utf8",
    );
    expect(move).toContain(
      'workspace-tools recovery-mutation-guard "$RELEASE_TAG" --require-draft',
    );
    expect(move).toContain("git push --force-with-lease=");
  });
});
