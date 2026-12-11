import type { QuotaWindow } from "@yaa/contracts/providers";
import {
	type QuotaLevel,
	quotaLevel,
	resetText,
	tightestWindow,
	usedPercent,
	windowsFor,
} from "@yaa/contracts/quota-windows";
import type { WorktreeQuota } from "@yaa/contracts/usage-protocol";

// One window as the card shows it.
export type LimitRow = {
	name: string;
	used: number;
	percent: string;
	level: QuotaLevel;
	// When it starts over; empty while nothing is used of it.
	reset: string;
};

// One agent as the card shows it.
export type LimitCard = {
	provider: string;
	title: string;
	plan?: string;
	// Whether the worktree's active chat is with this agent.
	chat: boolean;
} & (
	| {
			state: "read";
			// The windows by group of models; the name is undefined for those
			// in no group.
			groups: { name: string | undefined; rows: LimitRow[] }[];
			extra?: string;
	  }
	| { state: "failed"; problem: string }
	// The active chat's agent, which has no subscription limits to show.
	| { state: "none" }
);

// What the footer chip says: the tightest limit of the active chat, or no
// figure when it has none to show.
export type LimitChip = { text: string; level: QuotaLevel } | undefined;

const rowOf = (window: QuotaWindow, now: number): LimitRow => ({
	name: window.name,
	used: window.used,
	percent: usedPercent(window.used),
	level: quotaLevel(window.used),
	reset: window.resetsAt === undefined ? "" : resetText(window.resetsAt, now),
});

// The windows by group, in the order the agent names the groups.
const groupsOf = (windows: readonly QuotaWindow[], now: number) => {
	const groups = new Map<string | undefined, LimitRow[]>();
	for (const window of windows) {
		groups.set(window.group, [
			...(groups.get(window.group) ?? []),
			rowOf(window, now),
		]);
	}
	return [...groups].map(([name, rows]) => ({ name, rows }));
};

// The agents of the worktree's machine that have limits, the active chat's
// first when it has none to show, as the card lists them.
export const limitCards = (
	{ providers, chat }: WorktreeQuota,
	title: (provider: string) => string,
	now: number,
): LimitCard[] => {
	const cards = providers.map((read): LimitCard => {
		const base = {
			provider: read.provider,
			title: title(read.provider),
			chat: read.provider === chat?.provider,
		};
		if (read.state === "failed") {
			return { ...base, state: "failed", problem: read.problem };
		}
		const { plan, windows, extra } = read.quota;
		return {
			...base,
			...(plan === undefined ? {} : { plan }),
			state: "read",
			groups: groupsOf(windows, now),
			...(extra === undefined
				? {}
				: { extra: `Extra usage ${usedPercent(extra)}` }),
		};
	});
	if (chat === null || cards.some(({ chat }) => chat)) return cards;
	return [
		{
			provider: chat.provider,
			title: title(chat.provider),
			chat: true,
			state: "none",
		},
		...cards,
	];
};

// The tightest window that limits the worktree's active chat, named by its
// group or else its agent.
export const limitChip = (
	{ providers, chat }: WorktreeQuota,
	title: (provider: string) => string,
	now: number,
): LimitChip => {
	const read = providers.find(({ provider }) => provider === chat?.provider);
	if (read?.state !== "read") return undefined;
	const tightest = tightestWindow(windowsFor(read.quota, chat?.model));
	if (tightest === undefined) return undefined;
	const name = tightest.group ?? title(read.provider);
	const level = quotaLevel(tightest.used);
	const reset =
		tightest.resetsAt === undefined ? "" : resetText(tightest.resetsAt, now);
	const figure =
		level === "reached"
			? `${name} limit`
			: `${name} ${usedPercent(tightest.used)}`;
	return { text: reset === "" ? figure : `${figure} · ${reset}`, level };
};
