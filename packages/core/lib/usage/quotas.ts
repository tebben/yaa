import { errorMessage } from "@yaa/contracts/errors";
import { errorData, type Logger } from "@yaa/contracts/log";
import type { ProviderQuota, Quota } from "@yaa/contracts/providers";

// How long limits read are taken as they are before they are read again.
export const QUOTA_FRESH_MS = 60_000;

type QuotasOptions = {
	// The providers whose agent reads its subscription limits.
	providers(): readonly string[];
	// Reads them on the SSH host, or on this machine without one.
	read(provider: string, host: string | undefined): Promise<Quota | null>;
	// Says that limits were read.
	changed(): void;
	log: Logger;
	now?: () => number;
};

type Entry = {
	// When it was last read; undefined before it first was.
	at?: number;
	// What was read; null for an agent that is not on a subscription.
	read?: ProviderQuota | null;
	reading?: Promise<void> | undefined;
	// The next read, put off until a window starts over or the last read is
	// no longer fresh.
	later?: { at: number; timer: ReturnType<typeof setTimeout> } | undefined;
};

// The subscription limits of each provider's agent on each machine, read
// when asked for and again when stale or after a turn
// (docs/spec/08-usage-cost.md). Agents take a second or two to say, so what
// was read is kept.
export const createQuotas = ({
	providers,
	read,
	changed,
	log,
	now = Date.now,
}: QuotasOptions) => {
	const entries = new Map<string, Entry>();
	const keyOf = (provider: string, host: string | undefined) =>
		JSON.stringify([provider, host ?? null]);
	const entryOf = (provider: string, host: string | undefined) => {
		const key = keyOf(provider, host);
		const known = entries.get(key);
		if (known !== undefined) return known;
		const made: Entry = {};
		entries.set(key, made);
		return made;
	};

	// Reads at `at`, unless a read is already set for then or sooner.
	const readAt = (provider: string, host: string | undefined, at: number) => {
		const entry = entryOf(provider, host);
		if (entry.later !== undefined && entry.later.at <= at) return;
		clearTimeout(entry.later?.timer);
		const timer = setTimeout(
			() => void readNow(provider, host),
			Math.max(at - now(), 0),
		);
		timer.unref();
		entry.later = { at, timer };
	};

	const readNow = (provider: string, host: string | undefined) => {
		const entry = entryOf(provider, host);
		if (entry.reading !== undefined) return entry.reading;
		clearTimeout(entry.later?.timer);
		entry.later = undefined;
		entry.reading = read(provider, host)
			.then(
				(quota): ProviderQuota | null =>
					quota === null ? null : { state: "read", provider, quota, at: now() },
				(error: unknown): ProviderQuota => {
					log.warn("reading subscription limits failed", {
						provider,
						...(host === undefined ? {} : { host }),
						...errorData(error),
					});
					return { state: "failed", provider, problem: errorMessage(error) };
				},
			)
			.then((result) => {
				const at = now();
				entry.read = result;
				entry.at = at;
				entry.reading = undefined;
				// Read again as the first window starts over.
				const resets =
					result?.state === "read"
						? result.quota.windows.flatMap(({ resetsAt }) =>
								resetsAt === undefined || resetsAt <= at ? [] : [resetsAt],
							)
						: [];
				if (resets.length > 0) readAt(provider, host, Math.min(...resets));
				changed();
			});
		return entry.reading;
	};

	// Read over a minute ago, or a window has started over since. A window
	// an agent says started over before it was read does not count, or it
	// would be read again on each ask.
	const stale = ({ at, read }: Entry, time: number) =>
		at === undefined ||
		time - at >= QUOTA_FRESH_MS ||
		(read?.state === "read" &&
			read.quota.windows.some(
				({ resetsAt }) =>
					resetsAt !== undefined && resetsAt > at && resetsAt <= time,
			));

	return {
		// What the agents on the SSH host, or on this machine without one, have
		// used of their subscriptions, leaving out those not on one. Limits not
		// read yet, and with `refresh` all of them, are read before it answers;
		// stale ones after.
		async read(
			host: string | undefined,
			refresh: boolean,
		): Promise<ProviderQuota[]> {
			const listed = providers();
			await Promise.all(
				listed.map((provider) => {
					const entry = entryOf(provider, host);
					if (refresh || entry.at === undefined) {
						return readNow(provider, host);
					}
					if (stale(entry, now())) void readNow(provider, host);
					return undefined;
				}),
			);
			return listed.flatMap(
				(provider) => entries.get(keyOf(provider, host))?.read ?? [],
			);
		},
		// A turn of the provider's agent ended, which used some of its limits:
		// read them again, once the last read is no longer fresh. Limits no one
		// has asked for are left unread.
		turnEnded(provider: string, host: string | undefined) {
			const entry = entries.get(keyOf(provider, host));
			if (entry?.at === undefined || entry.reading !== undefined) return;
			readAt(provider, host, Math.max(entry.at + QUOTA_FRESH_MS, now()));
		},
	};
};

export type Quotas = ReturnType<typeof createQuotas>;
