import { fileURLToPath } from "node:url";

console.log(
  fileURLToPath(
    import.meta.resolve("@moyarich/workspace-tools/" + process.argv[2]),
  ),
);
