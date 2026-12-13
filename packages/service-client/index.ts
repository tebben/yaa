// Reaching yaa's core from another process: the app, and yaa-kb
// (docs/decisions/0018-core-transport-messageport.md). The core writes where it listens
// to `service.json` in the data folder; a connection opens with a line
// carrying its token and role.
import { readFile } from "node:fs/promises";
import type { Socket } from "node:net";
import { connect } from "node:net";
import { join } from "node:path";
import {
	SERVICE_FILE,
	type ServiceFile,
	type ServiceHello,
	serviceFile,
} from "@yaa/contracts/process-control";
import type { Port } from "@yaa/contracts/protocol";
import { fromSocket } from "@yaa/contracts/service-port";

const POLL_MS = 100;

const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

// A socket greeted as `role`, for one that speaks something else on it,
// such as MCP.
export const openSocket = (
	service: ServiceFile,
	role: ServiceHello["role"],
): Promise<Socket> =>
	new Promise((resolve, reject) => {
		const socket = connect(service.socket);
		socket.once("error", reject);
		socket.once("connect", () => {
			socket.off("error", reject);
			socket.write(`${JSON.stringify({ token: service.token, role })}\n`);
			resolve(socket);
		});
	});

// A connection to the core as `role`, one message a line.
export const openConnection = async (
	service: ServiceFile,
	role: ServiceHello["role"],
): Promise<Port> => fromSocket(await openSocket(service, role));

// The core serving the data folder, if one answers on its socket. The
// probe never greets, so the core does not count it as connected.
export const runningService = async (
	dataDir: string,
): Promise<ServiceFile | undefined> => {
	let written: ServiceFile;
	try {
		written = serviceFile.parse(
			JSON.parse(await readFile(join(dataDir, SERVICE_FILE), "utf8")),
		);
	} catch {
		return undefined;
	}
	const answers = await new Promise<boolean>((resolve) => {
		const probe = connect(written.socket);
		probe.once("connect", () => {
			probe.destroy();
			resolve(true);
		});
		probe.once("error", () => resolve(false));
	});
	return answers ? written : undefined;
};

// Waits for a core to serve the data folder, after starting one; undefined
// when `gaveUp` says to stop waiting or the time runs out.
export const waitForService = async (
	dataDir: string,
	timeoutMs: number,
	gaveUp: () => boolean = () => false,
): Promise<ServiceFile | undefined> => {
	const until = Date.now() + timeoutMs;
	while (Date.now() < until && !gaveUp()) {
		const found = await runningService(dataDir);
		if (found !== undefined) return found;
		await sleep(POLL_MS);
	}
	return runningService(dataDir);
};
