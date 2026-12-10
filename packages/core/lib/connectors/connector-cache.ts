import { randomUUID } from "node:crypto";
import type {
	CachePriority,
	CacheSnapshot,
	ConnectorCallResult,
} from "@yaa/contracts/connectors";
import { errorMessage } from "@yaa/contracts/errors";
import type { Logger } from "@yaa/contracts/log";
import { ProtocolError } from "@yaa/contracts/protocol";
import type { Caller } from "@yaa/contracts/server";
import {
	DEFAULT_RATE_LIMIT_MS,
	HOT_MS,
	MIN_STALE_MS,
	nextPollDelay,
} from "./poll-policy.ts";

export type CacheWatchSpec = {
	connector: string;
	repository: string;
	resource: string;
	method: string;
	params: unknown;
	priority: CachePriority;
};

export type CacheChangedEvent = {
	connector: string;
	repository: string;
	resource: string;
	snapshot: CacheSnapshot;
};

export type ConnectorCacheOptions = {
	fetch(
		connector: string,
		method: string,
		params: unknown,
	): Promise<ConnectorCallResult>;
	onChange(event: CacheChangedEvent): void;
	log: Logger;
	now?: () => number;
	newId?: () => string;
};

type CacheEntry = {
	connector: string;
	repository: string;
	resource: string;
	spec: CacheWatchSpec;
	watchers: Map<string, CachePriority>;
	snapshot: CacheSnapshot;
	consecutiveErrors: number;
	// Polled fast until then, after something changed what it holds.
	hotUntil: number | undefined;
	inFlight: Promise<CacheSnapshot> | undefined;
	timer: NodeJS.Timeout | undefined;
};

const entryKey = (connector: string, repository: string, resource: string) =>
	`${connector}\0${repository}\0${resource}`;

const repoKey = (connector: string, repository: string) =>
	`${connector}\0${repository}`;

const effectivePriority = (entry: CacheEntry): CachePriority => {
	for (const priority of entry.watchers.values()) {
		if (priority === "active") return "active";
	}
	return "background";
};

// Shared per-(connector, repository, resource) polling cache
// (docs/spec/04-connectors.md): polls only watched resources, deduplicates
// concurrent callers, adapts cadence to active checks, applies exponential
// backoff on errors and enforces shared per-repository rate-limit windows.
export const createConnectorCache = ({
	fetch,
	onChange,
	log,
	now = Date.now,
	newId = randomUUID,
}: ConnectorCacheOptions) => {
	const entries = new Map<string, CacheEntry>();
	// Each watch's entry, with what stops waiting for its caller's connection
	// to close.
	const subscriptions = new Map<
		string,
		{ entry: CacheEntry; forget: () => void }
	>();
	const rateLimits = new Map<string, number>();
	let closed = false;

	const emit = (entry: CacheEntry) => {
		onChange({
			connector: entry.connector,
			repository: entry.repository,
			resource: entry.resource,
			snapshot: entry.snapshot,
		});
	};

	const clearTimer = (entry: CacheEntry) => {
		if (entry.timer !== undefined) {
			clearTimeout(entry.timer);
			entry.timer = undefined;
		}
	};

	const getOrCreate = (spec: CacheWatchSpec): CacheEntry => {
		const key = entryKey(spec.connector, spec.repository, spec.resource);
		let entry = entries.get(key);
		if (entry === undefined) {
			entry = {
				connector: spec.connector,
				repository: spec.repository,
				resource: spec.resource,
				spec,
				watchers: new Map(),
				snapshot: { status: "idle" },
				consecutiveErrors: 0,
				hotUntil: undefined,
				inFlight: undefined,
				timer: undefined,
			};
			entries.set(key, entry);
		} else {
			entry.spec = spec;
		}
		return entry;
	};

	// Polls a watched entry; one nobody watches is forgotten once a new watch
	// would read it again anyway.
	const schedule = (entry: CacheEntry) => {
		clearTimer(entry);
		if (closed) return;
		if (entry.watchers.size === 0) {
			const key = entryKey(entry.connector, entry.repository, entry.resource);
			entry.timer = setTimeout(() => {
				if (entries.get(key) === entry) entries.delete(key);
			}, MIN_STALE_MS);
			return;
		}
		const delay = nextPollDelay({
			priority: effectivePriority(entry),
			data: entry.snapshot.data,
			consecutiveErrors: entry.consecutiveErrors,
			errorKind: entry.snapshot.errorKind,
			rateLimitedUntil: rateLimits.get(
				repoKey(entry.connector, entry.repository),
			),
			hotUntil: entry.hotUntil,
			now: now(),
		});
		entry.timer = setTimeout(() => {
			entry.timer = undefined;
			void fetchEntry(entry, true);
		}, delay);
	};

	const errorSnapshot = (
		entry: CacheEntry,
		message: string,
		kind: NonNullable<CacheSnapshot["errorKind"]>,
		rateLimitedUntil: number | undefined,
	): CacheSnapshot => ({
		status: "error",
		...(entry.snapshot.data === undefined ? {} : { data: entry.snapshot.data }),
		...(entry.snapshot.updatedAt === undefined
			? {}
			: { updatedAt: entry.snapshot.updatedAt }),
		error: message,
		errorKind: kind,
		...(rateLimitedUntil === undefined ? {} : { rateLimitedUntil }),
	});

	const fetchEntry = (
		entry: CacheEntry,
		force: boolean,
	): Promise<CacheSnapshot> => {
		if (entry.inFlight !== undefined) return entry.inFlight;
		clearTimer(entry);
		const limitKey = repoKey(entry.connector, entry.repository);
		const limitedUntil = rateLimits.get(limitKey);
		const currentNow = now();
		if (limitedUntil !== undefined && limitedUntil > currentNow) {
			entry.snapshot = errorSnapshot(
				entry,
				entry.snapshot.error ?? "Rate limit exceeded",
				"rate-limit",
				limitedUntil,
			);
			emit(entry);
			schedule(entry);
			return Promise.resolve(entry.snapshot);
		}
		if (
			!force &&
			entry.snapshot.status === "ready" &&
			entry.snapshot.updatedAt !== undefined &&
			currentNow - entry.snapshot.updatedAt < MIN_STALE_MS
		) {
			schedule(entry);
			return Promise.resolve(entry.snapshot);
		}

		// The cache only reads, so a call the plugin host went away from, as on a
		// reload, is asked of the next host; each loss takes a host with it.
		const ask = async (): Promise<ConnectorCallResult> => {
			try {
				return await fetch(
					entry.connector,
					entry.spec.method,
					entry.spec.params,
				);
			} catch (error) {
				if (
					error instanceof ProtocolError &&
					error.code === "connection_lost"
				) {
					return ask();
				}
				return { ok: false, kind: "error", message: errorMessage(error) };
			}
		};

		const run = (async () => {
			const reply = await ask();
			const finishedAt = now();
			if (reply.ok) {
				entry.consecutiveErrors = 0;
				const storedLimit = rateLimits.get(limitKey);
				if (storedLimit !== undefined && storedLimit <= finishedAt) {
					rateLimits.delete(limitKey);
				}
				entry.snapshot = {
					status: "ready",
					data: reply.result,
					updatedAt: finishedAt,
				};
				emit(entry);
			} else {
				entry.consecutiveErrors += 1;
				const retryAfter =
					reply.kind === "rate-limit"
						? finishedAt + (reply.retryAfterMs ?? DEFAULT_RATE_LIMIT_MS)
						: undefined;
				if (retryAfter !== undefined) {
					rateLimits.set(limitKey, retryAfter);
					log.warn("connector rate-limited", {
						connector: entry.connector,
						repository: entry.repository,
						retryAfterMs: retryAfter - finishedAt,
					});
				}
				entry.snapshot = errorSnapshot(
					entry,
					reply.message,
					reply.kind,
					retryAfter,
				);
				emit(entry);
				if (retryAfter !== undefined) {
					for (const other of entries.values()) {
						if (
							other === entry ||
							other.connector !== entry.connector ||
							other.repository !== entry.repository ||
							other.watchers.size === 0
						) {
							continue;
						}
						other.snapshot = errorSnapshot(
							other,
							reply.message,
							"rate-limit",
							retryAfter,
						);
						emit(other);
						if (other.inFlight === undefined) schedule(other);
					}
				}
			}
			return entry.snapshot;
		})();

		entry.inFlight = run.finally(() => {
			entry.inFlight = undefined;
			schedule(entry);
		});
		return entry.inFlight;
	};

	const unwatch = (subscriptionId: string) => {
		const subscription = subscriptions.get(subscriptionId);
		if (subscription === undefined) return;
		const { entry, forget } = subscription;
		subscriptions.delete(subscriptionId);
		forget();
		entry.watchers.delete(subscriptionId);
		if (entry.inFlight === undefined) schedule(entry);
	};

	return {
		watch(
			spec: CacheWatchSpec,
			caller?: Pick<Caller, "onClose">,
		): { subscriptionId: string; snapshot: CacheSnapshot } {
			const entry = getOrCreate(spec);
			const subscriptionId = newId();
			entry.watchers.set(subscriptionId, spec.priority);
			subscriptions.set(subscriptionId, {
				entry,
				forget: caller?.onClose(() => unwatch(subscriptionId)) ?? (() => {}),
			});

			const currentNow = now();
			const limitedUntil = rateLimits.get(
				repoKey(spec.connector, spec.repository),
			);
			const isRateLimited =
				limitedUntil !== undefined && limitedUntil > currentNow;
			const isFresh =
				entry.snapshot.status === "ready" &&
				entry.snapshot.updatedAt !== undefined &&
				currentNow - entry.snapshot.updatedAt < MIN_STALE_MS;

			if (!isFresh && !isRateLimited) {
				if (entry.snapshot.status === "idle") {
					entry.snapshot = { status: "loading" };
				}
				void fetchEntry(entry, false);
			} else if (entry.inFlight === undefined) {
				schedule(entry);
			}

			return { subscriptionId, snapshot: entry.snapshot };
		},
		unwatch,
		refresh(spec: Omit<CacheWatchSpec, "priority">): Promise<CacheSnapshot> {
			const entry = getOrCreate({ ...spec, priority: "active" });
			return fetchEntry(entry, true);
		},
		// What an entry holds now, idle when nobody watched it.
		snapshot(
			connector: string,
			repository: string,
			resource: string,
		): CacheSnapshot {
			return (
				entries.get(entryKey(connector, repository, resource))?.snapshot ?? {
					status: "idle",
				}
			);
		},
		// Something changed what the matching entries hold: each watched one is
		// read again now and polled fast for a while (`HOT_MS`).
		invalidate(filter: {
			connector: string;
			repository?: string | undefined;
			resource?: string | undefined;
		}) {
			const hotUntil = now() + HOT_MS;
			for (const entry of entries.values()) {
				if (entry.connector !== filter.connector) continue;
				if (
					filter.repository !== undefined &&
					entry.repository !== filter.repository
				) {
					continue;
				}
				if (
					filter.resource !== undefined &&
					entry.resource !== filter.resource
				) {
					continue;
				}
				entry.consecutiveErrors = 0;
				entry.hotUntil = hotUntil;
				if (entry.snapshot.updatedAt !== undefined) {
					const { updatedAt: _drop, ...rest } = entry.snapshot;
					entry.snapshot = rest;
				}
				if (entry.watchers.size > 0) void fetchEntry(entry, true);
			}
		},
		clearRateLimits(connector: string) {
			for (const key of rateLimits.keys()) {
				if (key.startsWith(`${connector}\0`)) rateLimits.delete(key);
			}
		},
		shutdown() {
			closed = true;
			for (const entry of entries.values()) clearTimer(entry);
			subscriptions.clear();
		},
	};
};

export type ConnectorCache = ReturnType<typeof createConnectorCache>;
