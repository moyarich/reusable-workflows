import { text } from "node:stream/consumers";
import type { Readable } from "node:stream";

/** Read a complete input stream, including non-blocking shell pipes. */
export async function readStdin(
  input: Readable = process.stdin,
): Promise<string> {
  return text(input);
}
