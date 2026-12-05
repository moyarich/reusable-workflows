import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { findCanonicalRelease } from "./find-canonical-release.ts";
export {
  findCanonicalRelease,
  selectCanonicalRelease,
} from "./find-canonical-release.ts";

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const release = findCanonicalRelease(
    JSON.parse(readFileSync(0, "utf8")),
    process.argv[2],
  );
  if (release) console.log(JSON.stringify(release));
}
