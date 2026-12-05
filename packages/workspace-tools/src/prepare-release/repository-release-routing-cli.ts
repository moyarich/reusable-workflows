import { readFileSync } from "node:fs";
import {
  requireCommitSha,
  selectRepositoryPreparation,
  verifyRepositoryRevision,
} from "./repository-release-routing.ts";
const [command, ...args] = process.argv.slice(2);
switch (command) {
  case "sha":
    console.log(requireCommitSha(args[0] || ""));
    break;
  case "route": {
    const pages = JSON.parse(readFileSync(args[0], "utf8"));
    if (!Array.isArray(pages) || !pages.every(Array.isArray))
      throw Error("Expected paginated pull request list");
    const match = selectRepositoryPreparation(pages.flat(), args[1], args[2]);
    if (match) console.log(match.number);
    break;
  }
  case "verify":
    console.log(verifyRepositoryRevision(args[0], args[1], args[2], args[3]));
    break;
  default:
    throw Error("Unsupported repository routing command");
}
