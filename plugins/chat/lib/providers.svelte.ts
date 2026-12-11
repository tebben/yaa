import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import type { ProviderStatuses } from "@yaa/contracts/providers";
import type { PanelAgents } from "@yaa/plugin-api/ui";
import { directAgent, isInstalled, stillChecking } from "./agent-choice.ts";

// The agent providers and whether a chat can start with each, as core last
// checked on the worktree's machine.
export const createProviders = (
	agents: PanelAgents,
	failed: (reason: unknown) => void,
) => {
	let listed = $state.raw<readonly PluginProvider[]>([]);
	let statuses = $state.raw<ProviderStatuses>({ providers: [] });
	agents.providers().then((providers) => {
		listed = providers;
	}, failed);
	agents.watchStatuses((next) => {
		statuses = next;
	}, failed);

	const checkOf = (provider: string) =>
		statuses.providers.find((check) => check.provider === provider);
	// The ones installed on the machine, in the plugins' order.
	const installed = $derived(
		listed.filter(({ id }) => {
			const check = checkOf(id);
			return check !== undefined && isInstalled(check);
		}),
	);
	const direct = $derived(directAgent(statuses));
	const loading = $derived(stillChecking(statuses));
	const anyChecking = $derived(
		statuses.providers.some(({ checking }) => checking),
	);

	return {
		get listed() {
			return listed;
		},
		get installed() {
			return installed;
		},
		// Whether a first check is still to say which are installed.
		get loading() {
			return loading;
		},
		get anyChecking() {
			return anyChecking;
		},
		// The agent a new chat starts with without asking, if one does.
		get direct() {
			return direct;
		},
		get defaultAgent() {
			return statuses.defaultAgent;
		},
		title: (provider: string) =>
			listed.find(({ id }) => id === provider)?.title ?? provider,
		// The provider's resolved icon URL, if its manifest declared one.
		icon: (provider: string) => listed.find(({ id }) => id === provider)?.icon,
		// How the provider applies permission modes, if it does.
		permissionModes: (provider: string) =>
			listed.find(({ id }) => id === provider)?.permissionModes,
		status: (provider: string) => checkOf(provider)?.status,
		check(provider: string) {
			agents.check(provider).catch(failed);
		},
		// Checks every provider again, the ones not shown too: one may have
		// been installed since.
		checkAll() {
			for (const { provider } of statuses.providers) {
				agents.check(provider).catch(failed);
			}
		},
	};
};

export type Providers = ReturnType<typeof createProviders>;
