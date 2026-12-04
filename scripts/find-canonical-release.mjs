import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function findCanonicalRelease(releases, tag) {
  const matches = releases.flat().filter((release) => {
    if (release.tag_name === tag) return true;
    if (!release.draft) return false;
    const body = release.body ?? "";
    const publication = [
      ...body.matchAll(/<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g),
    ];
    const identity = [
      ...body.matchAll(/<!--\s*release-draft-sync:v2\b([\s\S]*?)-->/g),
    ];
    if (publication.length > 1 || identity.length > 1)
      throw Error("Duplicate release identity metadata: " + release.id);
    const tags = [];
    if (publication.length)
      tags.push(
        JSON.parse(Buffer.from(publication[0][1], "base64").toString("utf8"))
          .tag,
      );
    if (identity.length) {
      const fields = identity[0][1]
        .trim()
        .split("\n")
        .filter((line) => line.startsWith("tag="));
      if (fields.length !== 1)
        throw Error("Invalid release identity metadata: " + release.id);
      tags.push(fields[0].slice(4));
    }
    if (tags.includes(tag) && tags.some((value) => value !== tag))
      throw Error("Conflicting release identity metadata: " + release.id);
    return tags.includes(tag);
  });
  if (matches.length > 1) throw Error("Ambiguous release identity: " + tag);
  return matches[0] ?? null;
}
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
