import { accessSync, constants, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { programNames } from "@yaa/contracts/program-names";
import type { Machine } from "./machine.ts";
import { createSshMachine, type SshMachine } from "./ssh-machine.ts";

// The machines projects are on: this one, and the SSH hosts in use
// (docs/decisions/0119-ssh-projects.md). A folder's machine is told from
// the project list, so a folder is listed once, on one machine.
export type Machines = {
	local: Machine;
	// The machine a project's or worktree's folder is on; this one for a
	// folder that is neither.
	at(dir: string): Machine;
	// The SSH host of such a folder, undefined on this machine.
	hostAt(dir: string): string | undefined;
	ssh(host: string): SshMachine;
	// Says which machine a folder is on before the list holds it, and until
	// the claim is released.
	claim(dir: string, host: string | undefined): () => void;
	// A host's connection changed.
	onChange(listener: (host: string) => void): void;
	// For the core's exit: ends every connection.
	shutdown(): void;
};

export type MachinesOptions = {
	local: Machine;
	// The SSH host of a listed project's or worktree's folder.
	listedHost(dir: string): string | undefined;
	env?: NodeJS.ProcessEnv;
};

const runnable = (path: string) => {
	try {
		accessSync(path, constants.X_OK);
		return true;
	} catch {
		// Not there, or not this user's to run.
		return false;
	}
};

const findSsh = (env: NodeJS.ProcessEnv) => {
	const names = programNames("ssh", process.platform, env["PATHEXT"]);
	const found = (env["PATH"] ?? "")
		.split(delimiter)
		.filter((folder) => isAbsolute(folder))
		.flatMap((folder) => names.map((name) => join(folder, name)))
		.find(runnable);
	if (found === undefined) throw new Error("ssh is not installed");
	return found;
};

export const createMachines = ({
	local,
	listedHost,
	env = process.env,
}: MachinesOptions): Machines => {
	const hosts = new Map<string, SshMachine>();
	const claims = new Map<string, string | undefined>();
	const listeners = new Set<(host: string) => void>();
	// Made when the first host is used: most users have none.
	let controlDir: string | undefined;

	const ssh = (host: string) => {
		let machine = hosts.get(host);
		if (machine === undefined) {
			controlDir ??= mkdtempSync(join(tmpdir(), "yaa-ssh-"));
			machine = createSshMachine({
				host,
				ssh: findSsh(env),
				local,
				controlDir,
			});
			machine.onChange(() => {
				for (const listener of listeners) listener(host);
			});
			hosts.set(host, machine);
		}
		return machine;
	};

	const hostAt = (dir: string) =>
		claims.has(dir) ? claims.get(dir) : listedHost(dir);

	return {
		local,
		hostAt,
		at(dir) {
			const host = hostAt(dir);
			return host === undefined ? local : ssh(host);
		},
		ssh,
		claim(dir, host) {
			claims.set(dir, host);
			return () => claims.delete(dir);
		},
		onChange(listener) {
			listeners.add(listener);
		},
		shutdown() {
			for (const machine of hosts.values()) machine.close();
			if (controlDir !== undefined) {
				rmSync(controlDir, { recursive: true, force: true });
			}
		},
	};
};
