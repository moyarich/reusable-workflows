import { pathToFileURL } from "node:url";
import { recoverVsix } from "./recover-vsix.js";

export { recoverVsix, vsixUrl } from "./recover-vsix.js";

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [source, name, version, variant, output] = process.argv.slice(2);
  await recoverVsix(source, name, version, variant, output);
}
