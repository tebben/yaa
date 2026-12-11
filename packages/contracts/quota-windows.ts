import type { Quota, QuotaWindow } from "./providers.ts";

// How much of a window may be used before yaa warns about it
// (docs/spec/08-usage-cost.md).
export const QUOTA_WARNING = 0.8;

// How close a window is to its limit.
export type QuotaLevel = "normal" | "warning" | "reached";

export const quotaLevel = (used: number): QuotaLevel =>
	used >= 1 ? "reached" : used >= QUOTA_WARNING ? "warning" : "normal";

// How much of a window is used, as a whole percentage that shows 100% only
// once the limit is reached.
export const usedPercent = (used: number) => `${Math.floor(used * 100)}%`;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// When a window starts over, as people read it: "in 2h 14m" within a day,
// the day and the 24-hour time after, such as "Mon 09:00", in local time.
export const resetText = (resetsAt: number, now: number): string => {
	const minutes = Math.max(Math.ceil((resetsAt - now) / MINUTE), 1);
	if (minutes * MINUTE < DAY) {
		const hours = Math.floor(minutes / 60);
		const rest = minutes % 60;
		if (hours === 0) return `in ${rest}m`;
		return rest === 0 ? `in ${hours}h` : `in ${hours}h ${rest}m`;
	}
	// Agents give the second, a little before the minute it starts over at.
	const at = new Date(Math.round(resetsAt / MINUTE) * MINUTE);
	const day = at.toLocaleDateString("en-GB", { weekday: "short" });
	const time = at.toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	});
	return `${day} ${time}`;
};

const covers = (name: string, model: string) =>
	model === name || model.startsWith(`${name} `);

// The windows that limit a chat on the model with this label: those for every
// model, and those that name it. A chat whose model is not known yet is
// limited only by the windows for every model.
export const windowsFor = (
	quota: Quota,
	model: string | undefined,
): QuotaWindow[] =>
	quota.windows.filter(
		({ models }) =>
			models === undefined ||
			(model !== undefined && models.some((name) => covers(name, model))),
	);

// The window closest to its limit; the one that starts over last of those
// used alike, as it holds the longest. Undefined for none.
export const tightestWindow = (
	windows: readonly QuotaWindow[],
): QuotaWindow | undefined =>
	windows.reduce<QuotaWindow | undefined>(
		(tightest, window) =>
			tightest === undefined ||
			window.used > tightest.used ||
			(window.used === tightest.used &&
				(window.resetsAt ?? 0) > (tightest.resetsAt ?? 0))
				? window
				: tightest,
		undefined,
	);
