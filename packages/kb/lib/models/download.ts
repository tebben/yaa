import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Artifact } from "./catalog.ts";

export type Fetch = (
	url: string,
	init: { signal: AbortSignal },
) => Promise<Response>;

const untar = (archive: string, into: string) =>
	new Promise<void>((resolve, reject) => {
		// bsdtar, which Windows ships as tar.exe, reads zip too.
		const tar = spawn("tar", ["-xf", archive, "-C", into], {
			windowsHide: true,
			stdio: ["ignore", "ignore", "pipe"],
		});
		let errors = "";
		tar.stderr.on("data", (data: Buffer) => {
			errors += data.toString();
		});
		tar.on("error", reject);
		tar.on("exit", (code) => {
			if (code === 0) resolve();
			else reject(new Error(`Unpacking failed: ${errors.trim() || code}`));
		});
	});

// Downloads an artifact into `dir` unless it is there, checks its size and
// SHA-256, and unpacks an archive. Nothing takes its final name before it is
// checked, so what is in `dir` under that name is whole.
export const download = async ({
	artifact,
	dir,
	fetch,
	signal,
	onProgress,
}: {
	artifact: Artifact;
	dir: string;
	fetch: Fetch;
	signal: AbortSignal;
	onProgress(received: number): void;
}): Promise<string> => {
	const target = join(dir, artifact.name);
	if (existsSync(target)) return target;
	await mkdir(dir, { recursive: true });
	const part = `${target}.part`;
	try {
		const response = await fetch(artifact.url, { signal }).catch(
			(error: unknown) => {
				if (signal.aborted) throw error;
				throw new Error(
					`Could not reach ${new URL(artifact.url).host} to download ${artifact.name}`,
					{ cause: error },
				);
			},
		);
		if (!response.ok || response.body === null) {
			throw new Error(
				`Downloading ${artifact.name} failed: ${response.status}`,
			);
		}
		const hash = createHash("sha256");
		let received = 0;
		const count = new Transform({
			transform(chunk: Buffer, _encoding, done) {
				hash.update(chunk);
				received += chunk.length;
				if (received > artifact.bytes) {
					done(new Error(`${artifact.name} is larger than it should be`));
					return;
				}
				onProgress(received);
				done(null, chunk);
			},
		});
		await pipeline(
			Readable.fromWeb(response.body),
			count,
			createWriteStream(part),
			{ signal },
		);
		const sha256 = hash.digest("hex");
		if (received !== artifact.bytes || sha256 !== artifact.sha256) {
			throw new Error(
				`${artifact.name} is not the pinned file: ${received} bytes, SHA-256 ${sha256}`,
			);
		}
		if (artifact.archive) {
			const unpacking = `${target}.unpack`;
			await rm(unpacking, { recursive: true, force: true });
			await mkdir(unpacking);
			await untar(part, unpacking);
			await rename(unpacking, target);
			await rm(part);
		} else {
			await rename(part, target);
		}
		return target;
	} catch (error) {
		await rm(part, { force: true });
		await rm(`${target}.unpack`, { recursive: true, force: true });
		throw error;
	}
};
