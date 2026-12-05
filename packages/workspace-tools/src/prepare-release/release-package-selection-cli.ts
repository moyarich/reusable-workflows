import { selectChangedDraftPackages } from "./release-package-selection.ts";

const { PACKAGES_JSON, VERSION_BUMP } = process.env;
process.stdout.write(
  JSON.stringify(
    selectChangedDraftPackages(
      process.cwd(),
      JSON.parse(PACKAGES_JSON || "[]"),
      VERSION_BUMP || "patch",
    ),
  ),
);
