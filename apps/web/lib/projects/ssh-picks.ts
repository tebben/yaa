import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import type { Project } from "@yaa/contracts/projects";
import type { PaletteItem, PaletteSource } from "../palette/index.ts";

// The host of a new SSH project: one from the user's SSH configuration, or
// whatever is typed, such as `user@host` (docs/spec/02-worktrees.md).
export const hostPick = (
	hosts: readonly string[],
	accept: (host: string) => void,
): PaletteSource => {
	const known = hosts.map(
		(host): PaletteItem => ({ id: host, label: host, mono: true }),
	);
	return {
		label: "Add project over SSH",
		placeholder: "Host from your SSH configuration, or user@host",
		items(query) {
			const typed = query.trim();
			const found = fuzzyMatch(typed, known, ({ label }) => label);
			return typed === "" || hosts.includes(typed)
				? found
				: [
						...found,
						{ id: typed, label: typed, mono: true, detail: "Connect" },
					];
		},
		empty: () =>
			"No hosts in ~/.ssh/config. Type one, such as user@example.org",
		accept: ({ id }) => accept(id),
	};
};

// The folder of the repository on the host.
export const pathPick = (
	host: string,
	accept: (path: string) => void,
): PaletteSource => ({
	label: `Add project on ${host}`,
	placeholder: `Folder of the repository on ${host}, such as ~/code/app`,
	items: (query) =>
		query.trim() === ""
			? []
			: [{ id: "add", label: query.trim(), mono: true, detail: `On ${host}` }],
	empty: () => "",
	accept: ({ label }) => accept(label),
});

// The port of an SSH project's host to reach on the same port here.
export const portPick = (
	host: string,
	accept: (port: number) => void,
): PaletteSource => {
	const portOf = (query: string) => {
		const typed = query.trim();
		const port = /^\d{1,5}$/.test(typed) ? Number(typed) : 0;
		return port >= 1 && port <= 65535 ? port : undefined;
	};
	return {
		label: "Forward port",
		placeholder: `Port on ${host}, such as 3000`,
		items(query) {
			const port = portOf(query);
			return port === undefined
				? []
				: [
						{
							id: String(port),
							label: `localhost:${port}`,
							mono: true,
							detail: `To port ${port} on ${host}`,
						},
					];
		},
		empty: (query) =>
			query.trim() === "" ? "" : "A port is a number from 1 to 65535",
		accept: ({ id }) => accept(Number(id)),
	};
};

// The forwarded ports of every SSH project's host, to close one.
export const forwardsPick = (
	projects: readonly Project[],
	close: (project: string, port: number) => void,
): PaletteSource => {
	// One project of each host stands for it: forwards are the host's.
	const hosts = new Map<string, Project>();
	for (const project of projects) {
		if (project.ssh !== undefined && !hosts.has(project.ssh.host)) {
			hosts.set(project.ssh.host, project);
		}
	}
	const targets = new Map<string, { project: string; port: number }>();
	const items = [...hosts].flatMap(([host, project]) =>
		(project.ssh?.forwards ?? []).map((port): PaletteItem => {
			const id = `${host} ${port}`;
			targets.set(id, { project: project.id, port });
			return {
				id,
				label: `localhost:${port}`,
				mono: true,
				detail: `${host}, close`,
			};
		}),
	);
	return {
		label: "Forwarded ports",
		placeholder: "Forwarded port to close",
		items: (query) => fuzzyMatch(query, items, ({ label }) => label),
		empty: () =>
			items.length === 0 ? "No ports are forwarded" : "No matching ports",
		accept({ id }) {
			const target = targets.get(id);
			if (target !== undefined) close(target.project, target.port);
		},
	};
};

// What a project's row says of where it is: its folder, and for an SSH
// project the host before it and why it is not connected.
export const projectPlace = ({ path, ssh }: Project): string => {
	if (ssh === undefined) return path;
	const place = `${ssh.host}:${path}`;
	if (ssh.connection.state === "connected") return place;
	if (ssh.connection.state === "connecting") return `${place}, connecting`;
	const { problem } = ssh.connection;
	return `${place}, not connected${problem === null ? "" : `: ${problem}`}`;
};
