import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  verifyWorkflowRelease,
  pinWorkflowReferences,
} from "./workflow-release-pin.ts";
const [tag, directory, mode = "preview"] = process.argv.slice(2);
if (!tag || !directory || !["preview", "write"].includes(mode))
  throw Error("Expected tag, workflow directory, and preview/write");
if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
  throw Error("Invalid repository release tag");
const repo = "moyarich/reusable-workflows";
const gh = (path: string) =>
  JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));
const release = gh("repos/" + repo + "/releases/tags/" + tag);
let object = gh("repos/" + repo + "/git/ref/tags/" + tag).object;
for (let depth = 0; object.type === "tag" && depth < 8; depth++)
  object = gh("repos/" + repo + "/git/tags/" + object.sha).object;
if (object.type !== "commit")
  throw Error("Release tag does not resolve to a commit");
verifyWorkflowRelease(tag, release, object.sha);
const changes = readdirSync(directory, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
  .map((entry) => {
    const path = join(directory, entry.name);
    const before = readFileSync(path, "utf8");
    return { path, before, after: pinWorkflowReferences(before, tag) };
  })
  .filter((item) => item.before !== item.after);
if (mode === "write")
  for (const item of changes) writeFileSync(item.path, item.after);
console.log(
  JSON.stringify(
    {
      tag,
      commit: object.sha,
      mode,
      changed: changes.map((item) => item.path),
    },
    null,
    2,
  ),
);
