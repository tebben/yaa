import { renameSync, writeFileSync } from "node:fs";

// Errors Windows gives for a moment while another program, such as a virus
// scanner, has the file open: renaming over it works again once it lets go.
const BUSY = new Set(["EPERM", "EACCES", "EBUSY"]);
const TRIES = 20;
const WAIT_MS = 50;

const codeOf = (error: unknown) =>
	error instanceof Error && "code" in error ? error.code : undefined;

// Renames `from` over `to`, trying again for up to a second on Windows while
// the target is busy.
export const renameOver = (
	from: string,
	to: string,
	rename: (from: string, to: string) => void = renameSync,
	platform: NodeJS.Platform = process.platform,
) => {
	for (let tried = 1; ; tried += 1) {
		try {
			rename(from, to);
			return;
		} catch (error) {
			const busy =
				platform === "win32" &&
				BUSY.has(String(codeOf(error))) &&
				tried < TRIES;
			if (!busy) throw error;
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAIT_MS);
		}
	}
};

// Writes `text` to `path` through a file beside it renamed over it, so an
// editor that has it open, or the core's next read, never sees half of it.
export const replaceFile = (path: string, text: string) => {
	const temporary = `${path}.${process.pid}.tmp`;
	writeFileSync(temporary, text);
	renameOver(temporary, path);
};
