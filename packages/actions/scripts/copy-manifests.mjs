import { cpSync } from "node:fs";
cpSync("actions", "dist/actions", { recursive: true });
