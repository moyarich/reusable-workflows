import { pathToFileURL } from "node:url";
import {
  artifactName,
  artifactTypes,
  verifyArtifact,
  type ArtifactType,
} from "./release-artifact.ts";
export { planPublishedAssetBackfill } from "./release-artifact.ts";

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [command, type, name, version, variant, file, digest] =
    process.argv.slice(2);
  if (!Object.hasOwn(artifactTypes, type))
    throw Error("Unsupported artifact type");
  const identity = { type: type as ArtifactType, name, version, variant };
  if (command === "name") console.log(artifactName(identity));
  else if (command === "verify") {
    artifactName(identity);
    console.log(verifyArtifact(file, identity, digest));
  } else throw Error("Unknown artifact command");
}
