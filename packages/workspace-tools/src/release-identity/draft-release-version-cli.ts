import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveDraftReleaseVersion } from "./draft-release-version.ts";

const e = process.env;
if (!e.GITHUB_OUTPUT) throw Error("Expected GITHUB_OUTPUT");
const version = resolveDraftReleaseVersion({
  persistent: e.PERSISTENT_VERSION,
  planned: e.PLANNED_VERSION,
  explicit: e.EXPLICIT,
  mode: e.MODE,
  bump: e.BUMP,
  exact: e.EXACT,
  previousTag: e.PREVIOUS_TAG,
  prefix: e.PREFIX,
  initial: e.INITIAL ?? "",
  readManifest(prepared) {
    const directory = (prepared && e.TARGET_PATH) || e.DIRECTORY || ".";
    try {
      return (
        JSON.parse(readFileSync(join(directory, "package.json"), "utf8"))
          .version ?? ""
      );
    } catch (error) {
      if (
        e.MODE !== "package-json" &&
        (error as NodeJS.ErrnoException).code === "ENOENT"
      )
        return "";
      throw error;
    }
  },
});
appendFileSync(e.GITHUB_OUTPUT, "version=" + version + "\n");
