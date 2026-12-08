import { t as runAction } from "../_chunks/dist-CoSRBplQ.mjs";
// src/validate-release-identity/action-entry.ts
/** Executable entrypoint for release identity validation action. */
try {
	runAction();
} catch (error) {
	console.error("::error::" + (error instanceof Error ? error.message : String(error)));
	process.exitCode = 1;
}
export {};
