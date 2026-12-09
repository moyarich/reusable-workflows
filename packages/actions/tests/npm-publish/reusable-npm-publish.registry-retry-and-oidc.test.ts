import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  fileURLToPath(
    new URL(
      "../../../../.github/workflows/reusable_npm-publish.yml",
      import.meta.url,
    ),
  ),
  "utf8",
);
const bulk = readFileSync(
  fileURLToPath(
    new URL(
      "../../../../.github/workflows/reusable_bulk-npm-publish.yml",
      import.meta.url,
    ),
  ),
  "utf8",
);
const action = (name: string) =>
  readFileSync(
    new URL("../../actions/npm-publish-" + name + "/run.sh", import.meta.url),
    "utf8",
  );
const plan = action("resolve-publish-plan");
const aggregate = action("collect-results-and-fail-closed");
const step =
  workflow
    .split("      - name: Publish one configured registry\n")[1]
    ?.split("      - name: Record registry result\n")[0] +
  action("publish-one-configured-registry");

describe("npm registry publishing is safe to retry", () => {
  it("names artifacts by canonical package identity, not only by shared version", () => {
    expect(plan).toContain('ARTIFACT_KEY="$(printf');
    expect(plan).toContain('"$PACKAGE_NAME@$PACKAGE_VERSION" | sha256sum');
    expect(workflow).toContain(
      "artifact-key: ${{ steps.plan.outputs.artifact-key }}",
    );
    expect(workflow).toContain(
      "npm-package-${{ steps.plan.outputs.artifact-key",
    );
    expect(workflow).toContain(
      "npm-package-${{ needs.publish-package.outputs.artifact-key }}",
    );
    expect(workflow).toContain(
      "npm-registry-result-${{ needs.publish-package.outputs.artifact-key }}-${{ matrix.target.alias }}",
    );
    expect(workflow).toContain(
      "pattern: npm-registry-result-${{ needs.publish-package.outputs.artifact-key }}-*",
    );
    expect(workflow).not.toContain(
      "name: npm-package-${{ steps.plan.outputs.version",
    );
    expect(workflow).not.toContain("pattern: npm-registry-result-*");
  });

  it("fails closed before registry requests when a downloaded artifact belongs to another package", () => {
    expect(step).toContain(
      "expected-package-name: ${{ needs.publish-package.outputs.package-name }}",
    );
    expect(step).toContain(
      "expected-package-version: ${{ needs.publish-package.outputs.package-version }}",
    );
    expect(step).toContain('pkg_name="$EXPECTED_PACKAGE_NAME"');
    expect(step).toContain('pkg_version="$EXPECTED_PACKAGE_VERSION"');
    expect(step).toContain("workspace-tools check-npm-publication");
    expect(step.indexOf("workspace-tools check-npm-publication")).toBeLessThan(
      step.indexOf("args=(stage publish"),
    );
  });

  it("warns and skips versions that already exist without attempting to publish them again", () => {
    expect(step).toContain('if [ "$registry_state" != missing ]; then');
    expect(step).toContain("existing artifact left unchanged");
    expect(step).toContain("::warning title=Already published:");
    expect(step).toContain('echo "status=skipped" >> "$GITHUB_OUTPUT"');
    expect(step).toContain("skipping registry publication");
    expect(step.indexOf("workspace-tools check-npm-publication")).toBeLessThan(
      step.indexOf('args=(publish "${files[0]}"'),
    );
  });

  it("treats skipped existing versions as completed without hiding genuine registry failures", () => {
    expect(aggregate).toContain("aggregateRegistryResults(");
    expect(aggregate).toContain("One or more registry jobs failed");
    expect(aggregate).toContain(
      "Required registry publication did not complete",
    );
  });

  it("uses OIDC for npm trusted publishing and propagates id-token permission through every nested stage", () => {
    expect(workflow).toContain("id-token: write");
    expect(workflow).toContain("package-manager-cache: false");
    expect(step).toContain("ACTIONS_ID_TOKEN_REQUEST_URL");
    expect(workflow).toContain("npm install --global 'npm@^11.21.0'");
    expect(step).toContain("npm stage publish requires npm >= 11.15.0");
    expect((bulk.match(/id-token: write/g) ?? []).length).toBe(8);
  });

  it("stages new npmjs.org versions instead of publishing directly or prompting for OTP", () => {
    expect(step).toContain(
      'if [ "$REGISTRY_URL" = "https://registry.npmjs.org" ]; then',
    );
    expect(step).toContain('args=(stage publish "${files[0]}"');
    expect(step).toContain('echo "status=staged" >> "$GITHUB_OUTPUT"');
    expect(step).toContain("manual 2FA approval required");
    expect(step).toContain('args=(publish "${files[0]}"');
    expect(step.indexOf('if [ "$DRY_RUN" = "true" ]; then')).toBeLessThan(
      step.indexOf('args=(stage publish "${files[0]}"'),
    );
  });

  it("skips npm stage E409 only when npm confirms the version was previously published", () => {
    expect(step).toContain("npm error code E409");
    expect(step).toContain("Cannot stage previously published version");
    expect(step).toContain(
      'echo "::warning title=Already published: $pkg_name@$pkg_version (npmjs.org)',
    );
    expect(step).toContain('echo "status=skipped" >> "$GITHUB_OUTPUT"');
    expect(step).toContain('npm "${args[@]}" >"$stage_log" 2>&1');
    expect(step).toContain(
      'echo "::error::Could not stage $pkg_name@$pkg_version on npmjs.org',
    );
  });

  it("does not finalize GitHub Releases while npmjs.org publication is only staged", () => {
    expect(aggregate).toContain("aggregateRegistryResults(");
    expect(aggregate).toContain('echo "fully-published=$(jq');
    expect(workflow).toContain("needs.mark-staged-release.result == 'success'");
  });

  it("keeps dry runs mutation-free while validating registry versions", () => {
    expect(step).toContain('if [ "$DRY_RUN" = "true" ]; then');
    expect(step).toContain("status=preview");
    expect(step).toContain('npm "${args[@]}" || {');
    expect(step).toContain("Registry $REGISTRY_ALIAS rejected publishing");
  });
});

describe("npm registry result identity", () => {
  it("requires one valid publication result per selected registry", () => {
    expect(aggregate).toContain("release-publication/registry-results");
    expect(workflow).toContain("ref: ${{ job.workflow_sha }}");
    expect(aggregate).toContain(
      "aggregateRegistryResults(JSON.parse(process.env.EXPECTED), results)",
    );
  });
});
