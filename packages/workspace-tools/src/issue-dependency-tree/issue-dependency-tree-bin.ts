import { createIssueDependencyTreeCommand } from "./issue-dependency-tree-cli.js";

createIssueDependencyTreeCommand()
  .parseAsync()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`issue-dependency-tree: ${message}\n`);
    process.exitCode = 1;
  });
