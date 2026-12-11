import { errorMessage } from "@yaa/contracts/errors";
import type { CoreClient } from "../core-connection.ts";
import type { PaletteController } from "../palette/index.ts";
import type { ProjectsController } from "./projects.svelte.ts";
import { forwardsPick, hostPick, pathPick, portPick } from "./ssh-picks.ts";

type SshProjectsOptions = {
	client: CoreClient;
	projects: ProjectsController;
	palette: PaletteController;
	// A failure, keyed by what failed when a later success clears it.
	report(message: string, key?: string): void;
	clear(key: string): void;
};

// Adding a project that lives on an SSH host, by the palette's steps,
// connecting to its host again and forwarding its ports
// (docs/spec/02-worktrees.md).
export const createSshProjects = ({
	client,
	projects,
	palette,
	report,
	clear,
}: SshProjectsOptions) => {
	const failed = (key: string) => (reason: unknown) =>
		report(`Projects: ${errorMessage(reason)}`, key);

	const addAt = (host: string, path: string) => {
		client.request("projects.addSsh", { host, path }).then((result) => {
			if ("problem" in result) {
				report(result.problem, "project.addSsh");
				return;
			}
			clear("project.addSsh");
			projects.go({ project: result.project.id });
		}, failed("project.addSsh"));
	};

	return {
		// Asks for the host, then for the folder there, and adds its
		// repository, selecting the overview; the footer says why one cannot
		// be added.
		add() {
			client
				.request("projects.sshHosts", {})
				.then(
					({ hosts }) =>
						palette.pick(
							hostPick(hosts, (host) =>
								palette.pick(pathPick(host, (path) => addAt(host, path))),
							),
						),
					failed("project.addSsh"),
				);
		},
		// Connects to the project's host again; the footer says why it fails.
		reconnect(id: string) {
			const key = `project.reconnect:${id}`;
			client.request("projects.reconnect", { id }).then(({ problem }) => {
				if (problem === undefined) clear(key);
				else report(problem, key);
			}, failed(key));
		},
		// Asks for a port of the project's host and forwards the same port of
		// this machine to it.
		forward(id: string) {
			const host = projects.project(id)?.ssh?.host;
			if (host === undefined) return;
			palette.pick(
				portPick(host, (port) => {
					const key = `project.forward:${host}:${port}`;
					client
						.request("projects.forwardPort", { id, port })
						.then(({ problem }) => {
							if (problem === undefined) clear(key);
							else report(problem, key);
						}, failed(key));
				}),
			);
		},
		// Lists the forwarded ports; picking one closes it.
		showForwards() {
			palette.pick(
				forwardsPick(projects.projects, (id, port) => {
					client
						.request("projects.closeForward", { id, port })
						.catch(failed(`project.forward:${id}:${port}`));
				}),
			);
		},
	};
};

export type SshProjectsController = ReturnType<typeof createSshProjects>;
