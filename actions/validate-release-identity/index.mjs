import { t as runAction } from "../_chunks/src-Dpb1dOvw.mjs";
// src/runtime/validate-release-identity-entry.ts
/** Executable entrypoint for release identity validation action. */
try {
	runAction();
} catch (error) {
	console.error("::error::" + (error instanceof Error ? error.message : String(error)));
	process.exitCode = 1;
}
export {};
