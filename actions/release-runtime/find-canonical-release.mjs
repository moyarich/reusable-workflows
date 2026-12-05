import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { n as selectCanonicalRelease, t as findCanonicalRelease } from "./find-canonical-release-7Ts19qY_.mjs";
// ../cli/src/release-finalize/canonical-release-cli.ts
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const release = findCanonicalRelease(JSON.parse(readFileSync(0, "utf8")), process.argv[2]);
	if (release) console.log(JSON.stringify(release));
}
export { findCanonicalRelease, selectCanonicalRelease };
