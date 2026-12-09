import { readFileSync, existsSync } from "node:fs";
import { expect, test } from "vitest";

test("exports only intentional typed library modules and schemas", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  expect(pkg.exports["./*"]).toBeUndefined();
  expect(pkg.exports["./cli"]).toBeUndefined();
  expect(pkg.exports["./schemas/*"]).toBe("./dist/schemas/*");
  for (const [key, target] of Object.entries(pkg.exports)) {
    if (key === "./schemas/*") continue;
    expect(key).not.toMatch(/(?:-cli|\/bin\/|\*)/);
    const entry = target as { types: string; import: string };
    expect(entry.types).toBe(entry.import.replace(/\.js$/, ".d.ts"));
    expect(
      existsSync(
        new URL(
          "../" +
            entry.import.replace("./dist/", "src/").replace(/\.js$/, ".ts"),
          import.meta.url,
        ),
      ),
      key,
    ).toBe(true);
  }
});
