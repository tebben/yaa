import { pluginFileUrl } from "@yaa/contracts/app-urls";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { AgentReport } from "@yaa/contracts/providers";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import { updateTo } from "./agent-labels.ts";

export type ListedAgent = PluginManifest["contributes"]["providers"][number];

// The latest version of an agent that can be updated, or why it is unknown.
export type LatestVersion =
	| { state: "found"; version: string }
	| { state: "failed"; problem: string };

// The agents the loaded plugins provide, what the last check of each found,
// the latest version of each that can be updated, and the one open on the
// Agents page (docs/spec/05-agents-chat.md, Agents page). A check keeps the
// last report until it ends, so a row does not change while it runs.
export const createAgents = ({
	client,
	manifests,
	onManifestsChanged,
	activeWorktree,
	openTerminal,
	report,
}: {
	client: CoreClient;
	manifests: Promise<readonly PluginManifest[]>;
	onManifestsChanged?: (
		listener: (plugins: readonly PluginManifest[]) => void,
	) => void;
	activeWorktree(): string | undefined;
	openTerminal(worktree: string, terminal: string): void;
	report(message: string): void;
}) => {
	let listed = $state.raw<readonly ListedAgent[]>([]);
	const reports = new SvelteMap<string, AgentReport>();
	const latest = new SvelteMap<string, LatestVersion>();
	const checking = new SvelteSet<string>();
	// The agents whose sign-in or update runs in a terminal, and of those
	// the ones updating, until the check after it.
	const waiting = new Set<string>();
	const updating = new SvelteSet<string>();
	let open = $state<string | undefined>(undefined);
	let selected = $state<string | undefined>(undefined);
	const take = (plugins: readonly PluginManifest[]) => {
		listed = plugins.flatMap(({ id, contributes }) =>
			contributes.providers.map((provider) =>
				provider.icon === undefined
					? provider
					: { ...provider, icon: pluginFileUrl(id, provider.icon) },
			),
		);
	};
	const loaded = manifests.then(take);
	onManifestsChanged?.(take);

	const readLatest = async (id: string) => {
		if (listed.find((agent) => agent.id === id)?.update === undefined) return;
		try {
			const { version } = await client.request("providers.latest", {
				provider: id,
			});
			latest.set(id, { state: "found", version });
		} catch (reason) {
			latest.set(id, { state: "failed", problem: errorMessage(reason) });
		}
	};
	const check = async (id: string) => {
		if (checking.has(id)) return;
		checking.add(id);
		void readLatest(id);
		try {
			reports.set(
				id,
				await client.request("providers.inspect", { provider: id }),
			);
		} catch (reason) {
			reports.set(id, { state: "failed", problem: errorMessage(reason) });
		} finally {
			checking.delete(id);
			waiting.delete(id);
			updating.delete(id);
		}
	};
	// An agent is checked again once its sign-in or update ends.
	client.subscribe("providers.commandEnded", ({ provider }) => {
		if (waiting.has(provider)) void check(provider);
	});
	// Runs the agent's sign-in or update command in a terminal of the open
	// worktree, and shows it.
	const runInTerminal = async (id: string, what: "signIn" | "update") => {
		const worktree = activeWorktree();
		if (worktree === undefined) {
			report(
				what === "signIn"
					? "Open a worktree to sign in"
					: "Open a worktree to update",
			);
			return;
		}
		try {
			const { terminal } = await client.request(
				what === "signIn" ? "agent.signIn" : "agent.update",
				{ worktree, provider: id },
			);
			waiting.add(id);
			if (what === "update") updating.add(id);
			openTerminal(worktree, terminal);
		} catch (reason) {
			report(errorMessage(reason));
		}
	};

	return {
		get listed() {
			return listed;
		},
		report: (id: string) => reports.get(id),
		latest: (id: string) => latest.get(id),
		// The newer version an agent that can be updated can go to.
		newer: (id: string) =>
			listed.find((agent) => agent.id === id)?.update === undefined
				? undefined
				: updateTo(reports.get(id), latest.get(id)),
		checking: (id: string) => checking.has(id),
		updating: (id: string) => updating.has(id),
		check,
		checkAll() {
			loaded.then(
				() => Promise.all(listed.map(({ id }) => check(id))),
				// The plugins report an unreachable core.
				() => undefined,
			);
		},
		signIn: (id: string) => runInTerminal(id, "signIn"),
		update: (id: string) => runInTerminal(id, "update"),
		// Whether a worktree is open for a sign-in or an update to run in.
		get canRunCommands() {
			return activeWorktree() !== undefined;
		},
		// The agent whose details show under its row.
		get open() {
			return open;
		},
		toggle(id: string) {
			open = open === id ? undefined : id;
		},
		// The agent row that has the focus, which the keys act on.
		get selected() {
			return selected;
		},
		set selected(id: string | undefined) {
			selected = id;
		},
	};
};

export type AgentsController = ReturnType<typeof createAgents>;
