import { Argument, Command } from "commander";
import {
  artifactName,
  artifactTypes,
  verifyArtifact,
  type ArtifactType,
} from "./release-artifact.js";

/** Create the release artifact naming and verification command. */
export function createReleaseArtifactCommand(): Command {
  const command = new Command("release-artifact").description(
    "Name or verify a canonical release artifact",
  );
  command
    .command("name")
    .addArgument(new Argument("<type>").choices(Object.keys(artifactTypes)))
    .argument("<name>")
    .argument("<version>")
    .argument("<variant>")
    .action(
      (type: ArtifactType, name: string, version: string, variant: string) => {
        console.log(artifactName({ type, name, version, variant }));
      },
    );
  command
    .command("verify")
    .addArgument(new Argument("<type>").choices(Object.keys(artifactTypes)))
    .argument("<name>")
    .argument("<version>")
    .argument("<variant>")
    .argument("<file>")
    .argument("[digest]")
    .action(
      (
        type: ArtifactType,
        name: string,
        version: string,
        variant: string,
        file: string,
        digest?: string,
      ) => {
        const identity = { type, name, version, variant };
        artifactName(identity);
        console.log(verifyArtifact(file, identity, digest));
      },
    );
  return command;
}
