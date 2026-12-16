import { toBase64 } from "@yaa/contracts/base64";
import type { FilesProtocol } from "@yaa/contracts/files";
import type { Handlers } from "@yaa/contracts/server";
import {
	type ConnectorAuthStatus,
	ConnectorError,
	type PluginContext,
} from "@yaa/plugin-api";
import {
	classifyProtonError,
	parseProtonAccount,
	parseProtonList,
	parseProtonOutcomes,
	parseProtonRevision,
	parseProtonVersion,
} from "./parsers.ts";

const MISSING =
	"Proton Drive CLI was not found. Install `proton-drive` and make sure it is on the PATH yaa starts with.";
// The root of the account's own files.
const ROOT = "/my-files";
// Listing a folder and downloading a file go over the network, and
// decrypt on this computer.
const LIST_MS = 60_000;
const DOWNLOAD_MS = 5 * 60_000;
// The folder picker stops after this many folders.
const MAX_FOLDERS = 2000;

const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

// The Proton Drive CLI (docs/spec/04-connectors.md, Files): it signs in
// through the browser and keeps its session in the OS keyring, and reads
// and writes the drive end-to-end encrypted. Paths start at /my-files.
export const createProtonDrive = (programs: PluginContext["programs"]) => {
	const installed = async () => {
		const path = await programs.find("proton-drive");
		if (path === undefined) throw new ConnectorError("error", MISSING);
		return path;
	};

	const run = async (args: string[], timeoutMs = LIST_MS) => {
		const { code, stdout, stderr } = await programs.run(
			await installed(),
			[...args, "--json"],
			{ env: { NO_COLOR: "1" }, timeoutMs },
		);
		if (code !== 0) throw classifyProtonError(stderr, stdout);
		return stdout;
	};

	const list = async (folder: string) =>
		parseProtonList(await run(["filesystem", "list", folder]), folder);

	// Whether there is a node at the path.
	const exists = (path: string) =>
		run(["filesystem", "info", path]).then(
			() => true,
			(error: unknown) => {
				if (error instanceof ConnectorError && error.kind === "not-found") {
					return false;
				}
				throw error;
			},
		);

	// Makes the folder, and the folders above it that are missing.
	const ensureFolder = async (path: string): Promise<void> => {
		if (path === ROOT || (await exists(path))) return;
		await ensureFolder(parentOf(path));
		await run(["filesystem", "create-folder", parentOf(path), baseName(path)]);
	};

	const settled = (stdout: string) => {
		const [problem] = parseProtonOutcomes(stdout);
		if (problem !== undefined) throw new ConnectorError("error", problem);
	};

	const handlers: Handlers<FilesProtocol> = {
		async "files.folders"() {
			const folders: string[] = [];
			const queue = [ROOT];
			for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
				folders.push(next);
				if (folders.length >= MAX_FOLDERS) break;
				queue.push(...(await list(next)).folders);
			}
			return { folders };
		},
		async "files.list"({ folder, subfolders }) {
			const found = await list(folder);
			if (!subfolders) return { files: found.files };
			const nested = await Promise.all(
				found.folders.map((path) =>
					handlers["files.list"]({ folder: path, subfolders: true }),
				),
			);
			return {
				files: [...found.files, ...nested.flatMap(({ files }) => files)],
			};
		},
		async "files.read"({ path }) {
			const { code, stdout, stderr, files } = await programs.runForFiles(
				await installed(),
				["filesystem", "download", path, "{folder}", "-f", "rename", "--json"],
				{ env: { NO_COLOR: "1" }, timeoutMs: DOWNLOAD_MS },
			);
			if (code !== 0) throw classifyProtonError(stderr, stdout);
			const file =
				files.find(({ name }) => name === baseName(path)) ?? files[0];
			if (file === undefined) {
				throw new ConnectorError(
					"error",
					`Proton Drive gave no file for ${path}`,
				);
			}
			return { base64: toBase64(file.bytes) };
		},
		// Checks the revision right before, so an edit that synced since the
		// file was read keeps it where it is.
		async "files.settle"({ path, revision, action }) {
			const now = parseProtonRevision(await run(["filesystem", "info", path]));
			if (now !== revision) return { done: false };
			if (action.action === "trash") {
				settled(await run(["filesystem", "trash", path]));
			} else {
				await ensureFolder(action.to);
				settled(await run(["filesystem", "move", path, action.to]));
			}
			return { done: true };
		},
	};

	return {
		detect: () =>
			programs.detect("proton-drive", {
				parseVersion: parseProtonVersion,
				missing: MISSING,
			}),
		// The CLI has no status command: reading the root tells.
		async authStatus(): Promise<ConnectorAuthStatus> {
			try {
				const account = parseProtonAccount(
					await run(["filesystem", "info", ROOT]),
				);
				return account === undefined
					? { state: "connected" }
					: { state: "connected", account };
			} catch (error) {
				if (error instanceof ConnectorError && error.kind === "auth") {
					return { state: "signed-out", how: "proton-drive auth login" };
				}
				throw error;
			}
		},
		handlers,
	};
};
