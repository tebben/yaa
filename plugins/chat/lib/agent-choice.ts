import type {
	ProviderCheck,
	ProviderStatus,
	ProviderStatuses,
} from "@yaa/contracts/providers";

// Whether the agent is on the machine: the picker lists these.
export const isInstalled = ({ status }: ProviderCheck) =>
	status?.state === "ready" || status?.state === "signed-out";

// What a picker row says beside the agent's name.
export const rowNote = (
	status: ProviderStatus | undefined,
	{ isDefault, starting }: { isDefault: boolean; starting: boolean },
) => {
	if (starting) return "Starting…";
	if (status?.state === "signed-out") return "Signed out";
	const account = status?.state === "ready" ? status.account : undefined;
	return [isDefault ? "Default" : undefined, account]
		.filter((part) => part !== undefined)
		.join(" · ");
};

// Whether a first check is still to say if a provider is there.
export const stillChecking = ({ providers }: ProviderStatuses) =>
	providers.some(({ status, checking }) => status === undefined && checking);

// The agent a new chat starts with without asking: the project's default
// when it is ready, else, with no default, the only agent that is ready once
// every provider has been checked. Undefined asks.
export const directAgent = (statuses: ProviderStatuses): string | undefined => {
	const ready = statuses.providers.filter(
		({ status }) => status?.state === "ready",
	);
	if (statuses.defaultAgent !== undefined) {
		return ready.some(({ provider }) => provider === statuses.defaultAgent)
			? statuses.defaultAgent
			: undefined;
	}
	const [only, ...others] = ready;
	return only !== undefined && others.length === 0 && !stillChecking(statuses)
		? only.provider
		: undefined;
};
