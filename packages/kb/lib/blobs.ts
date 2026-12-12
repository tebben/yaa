import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

export type Blobs = {
	// Stores the bytes under their SHA-256, once; returns the hash.
	put(bytes: Uint8Array): string;
	read(hash: string): Uint8Array;
	remove(hash: string): void;
};

export const hashOf = (bytes: Uint8Array): string =>
	createHash("sha256").update(bytes).digest("hex");

// The originals, named by their SHA-256 in `blobs/`, two levels of folders
// by the hash's first characters.
export const createBlobs = (dir: string): Blobs => {
	const pathOf = (hash: string) =>
		join(dir, "blobs", hash.slice(0, 2), hash.slice(2));
	return {
		put(bytes) {
			const hash = hashOf(bytes);
			const path = pathOf(hash);
			mkdirSync(join(dir, "blobs", hash.slice(0, 2)), { recursive: true });
			if (!existsSync(path)) writeFileSync(path, bytes);
			return hash;
		},
		read: (hash) => new Uint8Array(readFileSync(pathOf(hash))),
		remove: (hash) => rmSync(pathOf(hash), { force: true }),
	};
};
