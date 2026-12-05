import { readFileSync } from "node:fs";
import {
  verifyReviewedDraft,
  verifyReleaseBranch,
} from "./publication-guards.ts";
const [command, expected, actual] = process.argv.slice(2);
if (command === "branch") verifyReleaseBranch(expected, actual);
else if (command === "draft") {
  const input = readFileSync(0, "utf8").trim();
  verifyReviewedDraft(
    input ? JSON.parse(input) : null,
    process.env.EXISTING_DRAFT_ID || "",
    process.env.EXPECTED_DRAFT_BODY || "",
  );
} else throw Error("Unsupported publication guard command");
