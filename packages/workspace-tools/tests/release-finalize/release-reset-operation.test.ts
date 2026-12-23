import { expect, test, vi } from "vitest";
import {
  executeReleaseReset,
  type ReleaseResetApi,
} from "../../src/release-finalize/release-reset-operation.js";

const tag = "pkg@1";
const published = {
  id: 1,
  tag_name: tag,
  draft: false,
  prerelease: false,
  name: "Title",
  body: "notes",
  assets: [],
};
const draft = { ...published, id: 2, draft: true };

test("reset recreates a mutable release and verifies the resulting draft and tag", () => {
  const api: ReleaseResetApi = {
    releases: vi
      .fn()
      .mockReturnValueOnce([published])
      .mockReturnValueOnce([])
      .mockReturnValue([draft]),
    ref: vi
      .fn()
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValue({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    deleteAsset: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "1", false)).toBe("reset");
  expect(api.deleteRelease).toHaveBeenCalledWith("1");
  expect(api.createDraft).toHaveBeenCalledWith({
    tag_name: tag,
    name: "Title",
    body: "notes",
    prerelease: false,
  });
  expect(api.deleteTag).toHaveBeenCalledWith(tag);
});

test("preview performs no writes and immutable releases are blocked", () => {
  const api: ReleaseResetApi = {
    releases: () => [published],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    deleteAsset: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "1", true)).toBe("preview");
  api.releases = () => [{ ...published, immutable: true }];
  expect(() => executeReleaseReset(api, tag, "1", false)).toThrow("immutable");
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.createDraft).not.toHaveBeenCalled();
  expect(api.deleteTag).not.toHaveBeenCalled();
});

test("reset preserves an existing canonical draft with a temporary GitHub tag", () => {
  const temporary = {
    ...draft,
    tag_name: "untagged-test",
    body: "<!-- release-draft-sync:v2\ntag=pkg@1\n-->",
  };
  const api: ReleaseResetApi = {
    releases: () => [temporary],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    deleteAsset: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "2", true)).toBe("preview");
  expect(executeReleaseReset(api, tag, "2", false)).toBe("reset");
  expect(() => executeReleaseReset(api, tag, "1", true)).toThrow(
    "changed since resolution",
  );
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.createDraft).not.toHaveBeenCalled();
  expect(api.deleteTag).not.toHaveBeenCalled();
});

test("reset deletes only the canonical Git ref for a temporary draft", () => {
  const temporary = {
    ...draft,
    tag_name: "untagged-test",
    body: "<!-- release-draft-sync:v2\ntag=pkg@1\n-->",
  };
  const api: ReleaseResetApi = {
    releases: () => [temporary],
    ref: vi
      .fn()
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValue({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    deleteAsset: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "2", false)).toBe("reset");
  expect(api.deleteTag).toHaveBeenCalledExactlyOnceWith(tag);
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.createDraft).not.toHaveBeenCalled();
});

test("reset clears stale draft assets and preserves the release identity", () => {
  const asset = { id: 10, name: "package.tgz", state: "uploaded" };
  let current = { ...draft, assets: [asset] };
  const api: ReleaseResetApi = {
    releases: () => [current],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    createDraft: vi.fn(),
    deleteAsset: vi.fn(() => {
      current = { ...current, assets: [] };
    }),
  };
  expect(executeReleaseReset(api, tag, "2", true)).toBe("preview");
  expect(api.deleteAsset).not.toHaveBeenCalled();
  expect(executeReleaseReset(api, tag, "2", false)).toBe("reset");
  expect(api.deleteAsset).toHaveBeenCalledExactlyOnceWith("10");
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.createDraft).not.toHaveBeenCalled();
});

test("reset fails when a stale asset remains", () => {
  const api: ReleaseResetApi = {
    releases: () => [
      {
        ...draft,
        assets: [{ id: 10, name: "package.zip", state: "uploaded" }],
      },
    ],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    createDraft: vi.fn(),
    deleteAsset: vi.fn(),
  };
  expect(() => executeReleaseReset(api, tag, "2", false)).toThrow(
    "Release assets remain after reset",
  );
});
