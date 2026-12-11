import { PassThrough } from "node:stream";
import { expect, test } from "vitest";
import { readStdin } from "../../src/cli/stdin.js";

test("waits for delayed JSON chunks and EOF", async () => {
  const input = new PassThrough();
  const result = readStdin(input);
  input.write('{"tag":');
  await new Promise<void>((resolve) => setImmediate(resolve));
  input.end('"core@1.0.0"}');
  expect(JSON.parse(await result)).toEqual({ tag: "core@1.0.0" });
});

test("propagates input stream failures", async () => {
  const input = new PassThrough();
  const result = readStdin(input);
  input.destroy(new Error("input failed"));
  await expect(result).rejects.toThrow("input failed");
});
