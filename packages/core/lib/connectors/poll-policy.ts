import type {
	CachePriority,
	ConnectorErrorKind,
} from "@yaa/contracts/connectors";
import * as z from "zod";

// Polling intervals and backoff limits for core's shared connector cache
// (docs/spec/04-connectors.md).
export const FAST_POLL_MS = 10_000;
export const NORMAL_POLL_MS = 60_000;
export const SLOW_POLL_MS = 180_000;
export const MIN_STALE_MS = 5_000;
export const DEFAULT_RATE_LIMIT_MS = 60_000;
export const MAX_BACKOFF_MS = 900_000;
// How long an entry polls fast after something changed it, such as a push,
// a merge or an agent's turn: the host takes a moment to show checks.
export const HOT_MS = 120_000;

const checkList = z.object({
	checks: z.array(z.object({ status: z.string() })),
});
const singleWrapper = z.object({ request: checkList.nullable() });
const listWrapper = z.object({ requests: z.array(checkList) });

const hasActiveCheck = (checks: readonly { status: string }[]) =>
	checks.some(({ status }) => status === "queued" || status === "running");

// True when a cached change request (or list of requests) has any check job in
// `queued` or `running`, so an active view polls faster while CI runs.
export const hasRunningChecks = (data: unknown): boolean => {
	const direct = checkList.safeParse(data);
	if (direct.success) return hasActiveCheck(direct.data.checks);
	const single = singleWrapper.safeParse(data);
	if (single.success) {
		return (
			single.data.request !== null && hasActiveCheck(single.data.request.checks)
		);
	}
	const list = listWrapper.safeParse(data);
	if (list.success) {
		return list.data.requests.some((req) => hasActiveCheck(req.checks));
	}
	return false;
};

export type PollDelayInput = {
	priority: CachePriority;
	data: unknown;
	consecutiveErrors: number;
	errorKind?: ConnectorErrorKind | undefined;
	rateLimitedUntil?: number | undefined;
	// Until when the entry polls fast whatever its priority, after a change.
	hotUntil?: number | undefined;
	now: number;
};

export const nextPollDelay = ({
	priority,
	data,
	consecutiveErrors,
	errorKind,
	rateLimitedUntil,
	hotUntil,
	now,
}: PollDelayInput): number => {
	const base =
		hotUntil !== undefined && hotUntil > now
			? FAST_POLL_MS
			: priority === "active"
				? hasRunningChecks(data)
					? FAST_POLL_MS
					: NORMAL_POLL_MS
				: SLOW_POLL_MS;
	let delay = base;
	if (consecutiveErrors > 0) {
		delay =
			errorKind === "auth"
				? MAX_BACKOFF_MS
				: Math.min(base * 2 ** consecutiveErrors, MAX_BACKOFF_MS);
	}
	if (rateLimitedUntil !== undefined && rateLimitedUntil > now) {
		delay = Math.max(delay, rateLimitedUntil - now);
	}
	return delay;
};
