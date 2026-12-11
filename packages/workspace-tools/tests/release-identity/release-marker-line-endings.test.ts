import { expect, test } from "vitest";
import {
  parseReleaseMarker,
  readDraftTag,
  validateReleaseMarker,
} from "../../src/release-identity/release-marker.js";
import { findCanonicalRelease } from "../../src/release-finalize/find-canonical-release.js";

const identity = {
  package: "@moyarich/vite-plugin-package-bin",
  version: "0.1.0",
  tag: "@moyarich/vite-plugin-package-bin@0.1.0",
  target: "packages/vite-plugin-package-bin",
  "seed-sha": "a".repeat(40),
};

test.each(["\n", "\r\n"])(
  "resolves canonical draft metadata with line ending %j",
  (eol) => {
    const body = [
      "<!-- release-draft-sync:v2",
      ...Object.entries(identity).map(([key, value]) => key + "=" + value),
      "-->",
      "",
      "Release notes",
    ].join(eol);
    const draft = {
      id: 473994705,
      draft: true,
      tag_name: "untagged-test",
      body,
    };
    expect(readDraftTag(body)).toBe(identity.tag);
    expect(parseReleaseMarker(body)).toEqual({ format: "v2", ...identity });
    expect(validateReleaseMarker(body, identity)).toEqual({
      format: "v2",
      ...identity,
    });
    expect(findCanonicalRelease([draft], identity.tag)).toEqual(draft);
    expect(findCanonicalRelease([draft], "other@0.1.0")).toBeNull();
  },
);
