import { randomUUID } from "node:crypto";
import { basename, isAbsolute, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	AddProjectResult,
	Project,
	Worktree,
} from "@yaa/contracts/projects";
import type { GitService } from "../git/git-service.ts";
import type { Machines } from "../machine/machines.ts";
import { configHosts, isHostName } from "../machine/ssh-command.ts";
import { createRemovedStore } from "../storage/removed-store.ts";
import { inTransaction } from "../storage/transaction.ts";
import {
	expandHome,
	projectRow,
	toWorktree,
	WORKTREE_COLUMNS,
	worktreeRow,
} from "./rows.ts";

export type Projects = {
	// In the order they were added, each with its worktrees.
	list(): Project[];
	// One listed worktree, read by itself.
	worktree(id: string): Worktree | undefined;
	// A listed worktree with its project.
	locate(id: string): { project: Project; worktree: Worktree } | undefined;
	add(path: string): Promise<AddProjectResult>;
	// The hosts the user's SSH configuration names, in its order.
	sshHosts(): Promise<string[]>;
	// Adds the repository at a folder of an SSH host, connecting to it.
	addSsh(host: string, path: string): Promise<AddProjectResult>;
	// Connects to an SSH project's host again; the problem when it fails.
	reconnect(id: string): Promise<{ problem?: string }>;
	// Forwards a port of this machine to the same port of an SSH project's
	// host; the problem when it cannot.
	forwardPort(id: string, port: number): Promise<{ problem?: string }>;
	closeForward(id: string, port: number): Promise<void>;
	// The SSH host of a listed project's or worktree's folder.
	listedHost(dir: string): string | undefined;
	remove(id: string): void;
	onChange(listener: () => void): void;
};

type ProjectsOptions = {
	db: DatabaseSync;
	git: Pick<GitService, "mainCheckout" | "defaultBranch">;
	// What a leading ~ in a path stands for on this machine.
	home: string;
	machines: Pick<Machines, "local" | "ssh" | "claim" | "onChange">;
	newId?: () => string;
	now?: () => number;
};

// The projects in the database (docs/spec/02-worktrees.md). A project is
// stored by its main checkout, whichever of its folders was given, and the
// main checkout is its first worktree. Removing a project takes it and its
// worktrees off the list, keeps their usage and leaves every folder alone.
export const createProjects = ({
	db,
	git,
	home,
	machines,
	newId = randomUUID,
	now = Date.now,
}: ProjectsOptions): Projects => {
	const selectAll = db.prepare(
		"SELECT id, path, name, default_branch, ssh_host FROM projects ORDER BY added_at, rowid",
	);
	const selectWorktrees = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees ORDER BY idx > 0, created_at, rowid`,
	);
	const selectWorktree = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees WHERE id = ?`,
	);
	const selectByPath = db.prepare("SELECT id FROM projects WHERE path = ?");
	const selectHost = db.prepare(
		`SELECT p.ssh_host FROM projects p
			WHERE p.path = ?1
				OR p.id IN (SELECT project_id FROM worktrees WHERE path = ?1)`,
	);
	const insert = db.prepare(
		"INSERT INTO projects (id, path, name, default_branch, ssh_host, added_at) VALUES (?, ?, ?, ?, ?, ?)",
	);
	const insertMain = db.prepare(
		"INSERT INTO worktrees (id, project_id, branch, path, idx, created_at) VALUES (?, ?, ?, ?, 0, ?)",
	);
	const removed = createRemovedStore(db, now);
	const listeners = new Set<() => void>();

	const sshOf = (host: string | null) =>
		host === null
			? {}
			: {
					ssh: {
						host,
						connection: machines.ssh(host).connection(),
						forwards: machines.ssh(host).forwards(),
					},
				};

	const list = (): Project[] => {
		const worktrees = selectWorktrees
			.all()
			.map((raw) => worktreeRow.parse(raw));
		return selectAll.all().map((raw) => {
			const { id, path, name, default_branch, ssh_host } =
				projectRow.parse(raw);
			return {
				id,
				path,
				name,
				defaultBranch: default_branch,
				...sshOf(ssh_host),
				worktrees: worktrees
					.filter(({ projectId }) => projectId === id)
					.map(toWorktree),
			};
		});
	};
	const changed = () => {
		for (const listener of listeners) listener();
	};
	// A host's connection shows on its projects.
	machines.onChange(changed);

	const hostOf = (id: string) =>
		list().find((project) => project.id === id)?.ssh?.host;

	// Adds the repository holding `path`, on the SSH host or on this machine.
	const addAt = async (
		path: string,
		host: string | null,
	): Promise<AddProjectResult> => {
		let checkout: string;
		let defaultBranch: string;
		// The main checkout may be another folder than the one given.
		let release = () => {};
		try {
			checkout = await git.mainCheckout(path);
			if (host !== null) release = machines.claim(checkout, host);
			defaultBranch = await git.defaultBranch(checkout);
		} catch (error) {
			release();
			return { problem: errorMessage(error) };
		}
		if (selectByPath.get(checkout) !== undefined) {
			release();
			return { problem: `${checkout} is already in the list` };
		}
		let id = newId();
		const main: Worktree = {
			id: newId(),
			branch: defaultBranch,
			path: checkout,
			index: 0,
			archived: false,
		};
		const at = now();
		inTransaction(db, () => {
			// A project added back takes up its id, and with it its usage.
			id = removed.restore(checkout) ?? id;
			insert.run(id, checkout, basename(checkout), defaultBranch, host, at);
			insertMain.run(main.id, id, defaultBranch, checkout, at);
		});
		release();
		changed();
		return {
			project: {
				id,
				name: basename(checkout),
				path: checkout,
				defaultBranch,
				worktrees: [main],
				...sshOf(host),
			},
		};
	};

	return {
		list,
		worktree(id) {
			const raw = selectWorktree.get(id);
			return raw === undefined ? undefined : toWorktree(worktreeRow.parse(raw));
		},
		locate(id) {
			for (const project of list()) {
				const found = project.worktrees.find((one) => one.id === id);
				if (found !== undefined) return { project, worktree: found };
			}
			return undefined;
		},
		add(given) {
			const path = expandHome(given.trim(), home);
			if (!isAbsolute(path)) {
				return Promise.resolve({
					problem: "Give the full path, or one that starts with ~",
				});
			}
			return addAt(path, null);
		},
		async sshHosts() {
			const config = await machines.local.files.read(
				join(home, ".ssh", "config"),
			);
			return config === undefined ? [] : configHosts(config.toString());
		},
		async addSsh(host, given) {
			if (!isHostName(host)) {
				return {
					problem: "Give a host from your SSH configuration, or user@host",
				};
			}
			const machine = machines.ssh(host);
			try {
				await machine.connect();
			} catch (error) {
				return { problem: `${host}: ${errorMessage(error)}` };
			}
			const path = expandHome(given.trim(), machine.home);
			if (!isAbsolute(path)) {
				return {
					problem: "Give the full path on the host, or one that starts with ~",
				};
			}
			// Typed, not picked, so it may name nothing: git's own words for
			// that say little.
			let kind: string | undefined;
			try {
				kind = (await machine.files.stat(path))?.kind;
			} catch (error) {
				return { problem: `${host}: ${errorMessage(error)}` };
			}
			if (kind !== "folder") {
				return {
					problem:
						kind === undefined
							? `There is no ${path} on ${host}`
							: `${path} on ${host} is not a folder`,
				};
			}
			const release = machines.claim(path, host);
			try {
				return await addAt(path, host);
			} finally {
				release();
			}
		},
		async forwardPort(id, port) {
			const host = hostOf(id);
			if (host === undefined) return { problem: "Not an SSH project" };
			try {
				await machines.ssh(host).forward(port);
				return {};
			} catch (error) {
				return { problem: errorMessage(error) };
			}
		},
		async closeForward(id, port) {
			const host = hostOf(id);
			if (host !== undefined) await machines.ssh(host).closeForward(port);
		},
		async reconnect(id) {
			const host = hostOf(id);
			if (host === undefined) return {};
			try {
				await machines.ssh(host).connect();
				return {};
			} catch (error) {
				return { problem: errorMessage(error) };
			}
		},
		listedHost(dir) {
			const row = selectHost.get(dir);
			const host = row?.["ssh_host"];
			return typeof host === "string" ? host : undefined;
		},
		remove(id) {
			if (removed.project(id)) changed();
		},
		onChange(listener) {
			listeners.add(listener);
		},
	};
};
