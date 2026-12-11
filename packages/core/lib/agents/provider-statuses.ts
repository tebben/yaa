import { errorData, type Logger } from "@yaa/contracts/log";
import type { ProviderCheck, ProviderStatus } from "@yaa/contracts/providers";

// The key of this machine among the SSH hosts.
const LOCAL = "local";

export type ProviderStatusesOptions = {
	// The ids of the providers the loaded plugins contribute.
	providers(): readonly string[];
	// Checks the provider's agent on this machine, or on the SSH host.
	check(provider: string, host: string | undefined): Promise<ProviderStatus>;
	// What core knows of a provider on the machine changed.
	changed(host: string | undefined): void;
	log: Logger;
};

type Entry = { status?: ProviderStatus; checking?: Promise<ProviderStatus> };

// Whether a chat can start with each provider, per machine, as last checked
// (docs/spec/05-agents-chat.md). A machine's providers are checked when it
// is first asked about or connects, and again when something may have
// changed them: a check asked for, a sign-in, a failed start, a plugin
// reload. Asking otherwise answers what is known.
export const createProviderStatuses = ({
	providers,
	check,
	changed,
	log,
}: ProviderStatusesOptions) => {
	const machines = new Map<string, Map<string, Entry>>();
	// The SSH hosts connected, to tell a new connection.
	const connected = new Set<string>();

	const entriesOn = (host: string | undefined) => {
		const key = host ?? LOCAL;
		let entries = machines.get(key);
		if (entries === undefined) {
			entries = new Map();
			machines.set(key, entries);
		}
		return entries;
	};

	// Checks anew; a check already running is superseded, as it may predate
	// what changed. What was known stays until the new answer.
	const checkAnew = (provider: string, host: string | undefined) => {
		const entries = entriesOn(host);
		const known = entries.get(provider)?.status;
		const current = () => entries.get(provider)?.checking === running;
		const running: Promise<ProviderStatus> = check(provider, host).then(
			(status) => {
				if (current()) {
					entries.set(provider, { status });
					changed(host);
				}
				return status;
			},
			(error: unknown) => {
				if (current()) {
					entries.set(provider, known === undefined ? {} : { status: known });
					changed(host);
				}
				throw error;
			},
		);
		entries.set(provider, { ...entries.get(provider), checking: running });
		changed(host);
		return running;
	};

	// A check nobody waits for, such as on start, only logs how it failed.
	const recheckQuietly = (provider: string, host: string | undefined) => {
		checkAnew(provider, host).catch((error: unknown) =>
			log.warn(`checking the agent ${provider} failed`, {
				...(host === undefined ? {} : { host }),
				...errorData(error),
			}),
		);
	};
	const recheckAll = (host: string | undefined) => {
		for (const provider of providers()) recheckQuietly(provider, host);
	};

	const hostOf = (key: string) => (key === LOCAL ? undefined : key);

	return {
		// What is known of the provider, or the answer of its first check.
		status(provider: string, host: string | undefined) {
			const entry = entriesOn(host).get(provider);
			if (entry?.status !== undefined) return Promise.resolve(entry.status);
			return entry?.checking ?? checkAnew(provider, host);
		},
		// Checks anew and answers what it finds.
		check: checkAnew,
		// Checks anew for those who ask later, as after a sign-in or a failed
		// start.
		recheck: recheckQuietly,
		// Every provider on the machine as known now; the ones never asked
		// about are checked.
		list(host: string | undefined): ProviderCheck[] {
			const entries = entriesOn(host);
			for (const provider of providers()) {
				if (!entries.has(provider)) recheckQuietly(provider, host);
			}
			return providers().map((provider) => {
				const { status, checking } = entries.get(provider) ?? {};
				return {
					provider,
					...(status === undefined ? {} : { status }),
					checking: checking !== undefined,
				};
			});
		},
		// Checks every provider on the machine anew.
		refresh: recheckAll,
		// Checks every provider anew on each machine asked about, as when the
		// plugins changed.
		refreshAll() {
			for (const key of machines.keys()) recheckAll(hostOf(key));
		},
		// An SSH host's connection changed; a new one may find other agents.
		hostChanged(host: string, isConnected: boolean) {
			if (!isConnected) {
				connected.delete(host);
				return;
			}
			if (connected.has(host)) return;
			connected.add(host);
			recheckAll(host);
		},
	};
};

export type ProviderStatuses = ReturnType<typeof createProviderStatuses>;
