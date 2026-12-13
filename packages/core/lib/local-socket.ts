import { basename, join } from "node:path";

// Where a socket of core's listens, in a folder made for it that only this
// user can enter: a file there, or on Windows, whose sockets are named pipes
// and live in no folder, a pipe named after the folder, which no other start
// shares.
export const localSocketPath = (dir: string, name: string): string =>
	process.platform === "win32"
		? `\\\\.\\pipe\\${basename(dir)}-${name}`
		: join(dir, name);
