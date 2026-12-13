import { pluginFileUrl } from "@yaa/contracts/app-urls";
import type { ConnectorReport } from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { CoreClient } from "../core-connection.ts";
import type { ListedConnector } from "./connector-groups.ts";

type ConnectorsOptions = {
	client: CoreClient;
	manifests: Promise<readonly PluginManifest[]>;
	onManifestsChanged?: (
		listener: (plugins: readonly PluginManifest[]) => void,
	) => void;
	activeWorktree(): string | undefined;
	openTerminal(worktree: string, terminal: string): void;
	report(message: string): void;
};

// The connectors the loaded plugins contribute, what the last check found for
// each, and the Settings screen's sign-in / sign-out actions.
export const createConnectors = ({
	client,
	manifests,
	onManifestsChanged,
	activeWorktree,
	openTerminal,
	report,
}: ConnectorsOptions) => {
	let listed = $state.raw<readonly ListedConnector[]>([]);
	const reports = new SvelteMap<string, ConnectorReport>();
	const checking = new SvelteSet<string>();
	const busy = new SvelteSet<string>();
	const formOpen = new SvelteSet<string>();
	const formErrors = new SvelteMap<string, string>();

	const take = (plugins: readonly PluginManifest[]) => {
		listed = plugins.flatMap(({ id, contributes }) =>
			contributes.connectors.map((connector) =>
				connector.icon === undefined
					? connector
					: { ...connector, icon: pluginFileUrl(id, connector.icon) },
			),
		);
	};
	const loaded = manifests.then(take);
	onManifestsChanged?.(take);

	const check = async (id: string) => {
		if (checking.has(id)) return;
		checking.add(id);
		try {
			reports.set(
				id,
				await client.request("connectors.inspect", { connector: id }),
			);
		} catch (reason) {
			reports.set(id, { state: "failed", problem: errorMessage(reason) });
		} finally {
			checking.delete(id);
		}
	};

	// A device sign-in waits on the user at the service's page: check every
	// few seconds until it is done or its code expires.
	const DEVICE_POLL_MS = 3000;
	const awaitDevice = (id: string) => {
		const again = () => {
			const report = reports.get(id);
			if (
				report?.state !== "signed-out" ||
				report.device === undefined ||
				report.device.expiresAt < Date.now()
			) {
				return;
			}
			setTimeout(() => void check(id).then(again), DEVICE_POLL_MS);
		};
		again();
	};

	const openForm = (id: string) => {
		formErrors.delete(id);
		formOpen.add(id);
	};

	const closeForm = (id: string) => {
		formOpen.delete(id);
		formErrors.delete(id);
	};

	const runTerminalAction = async (id: string, kind: "signIn" | "signOut") => {
		if (busy.has(id)) return;
		const worktree = activeWorktree();
		if (worktree === undefined) {
			report(
				kind === "signIn"
					? "Open a worktree to sign in"
					: "Open a worktree to sign out",
			);
			return;
		}
		busy.add(id);
		try {
			const reply =
				kind === "signIn"
					? await client.request("connectors.signIn", {
							connector: id,
							worktree,
						})
					: await client.request("connectors.signOut", {
							connector: id,
							worktree,
						});
			if (reply.kind === "terminal") {
				openTerminal(worktree, reply.terminal);
			} else {
				reports.set(id, reply.report);
			}
		} catch (reason) {
			report(errorMessage(reason));
		} finally {
			busy.delete(id);
		}
	};

	return {
		get listed() {
			return listed;
		},
		report: (id: string) => reports.get(id),
		copy: (text: string) =>
			client
				.request("clipboard.write", { text })
				.catch((reason: unknown) => report(errorMessage(reason))),
		checking: (id: string) => checking.has(id),
		busy: (id: string) => busy.has(id),
		isFormOpen: (id: string) => formOpen.has(id),
		formError: (id: string) => formErrors.get(id),
		openForm,
		closeForm,
		check,
		checkAll() {
			loaded.then(
				() => Promise.all(listed.map(({ id }) => check(id))),
				() => undefined,
			);
		},
		signInTerminal: (id: string) => runTerminalAction(id, "signIn"),
		async signInForm(id: string, values: Record<string, string>) {
			if (busy.has(id)) return;
			busy.add(id);
			formErrors.delete(id);
			try {
				const reply = await client.request("connectors.signIn", {
					connector: id,
					values,
				});
				if (reply.kind !== "report") return;
				reports.set(id, reply.report);
				if (reply.report.state === "connected") {
					formOpen.delete(id);
					formErrors.delete(id);
				} else if (reply.report.state === "signed-out") {
					if (reply.report.device === undefined) {
						formErrors.set(id, reply.report.how);
					} else {
						formOpen.delete(id);
						awaitDevice(id);
					}
				} else {
					formErrors.set(id, reply.report.problem);
				}
			} catch (reason) {
				formErrors.set(id, errorMessage(reason));
			} finally {
				busy.delete(id);
			}
		},
		async signInNone(id: string) {
			if (busy.has(id)) return;
			busy.add(id);
			try {
				const reply = await client.request("connectors.signIn", {
					connector: id,
				});
				if (reply.kind === "report") reports.set(id, reply.report);
			} catch (reason) {
				report(errorMessage(reason));
			} finally {
				busy.delete(id);
			}
		},
		async signOut(id: string) {
			const def = listed.find((connector) => connector.id === id);
			if (def?.auth.kind === "terminal") {
				await runTerminalAction(id, "signOut");
				return;
			}
			if (busy.has(id)) return;
			busy.add(id);
			try {
				const reply = await client.request("connectors.signOut", {
					connector: id,
				});
				if (reply.kind === "report") {
					reports.set(id, reply.report);
					formOpen.delete(id);
					formErrors.delete(id);
				}
			} catch (reason) {
				report(errorMessage(reason));
			} finally {
				busy.delete(id);
			}
		},
	};
};

export type ConnectorsController = ReturnType<typeof createConnectors>;
