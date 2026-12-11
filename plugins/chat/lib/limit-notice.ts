import type { ProviderQuota } from "@yaa/contracts/providers";
import {
	quotaLevel,
	resetText,
	tightestWindow,
	usedPercent,
	windowsFor,
} from "@yaa/contracts/quota-windows";

// What the composer says of a limit its chat is close to.
export type LimitNotice = {
	// Tells the window apart from others and from its next turn, for hiding
	// it until it starts over.
	key: string;
	level: "warning" | "reached";
	text: string;
};

// The notice for a chat with the provider's agent on the model with this
// label: of the tightest window that limits it, once that is 80% used.
export const limitNotice = (
	providers: readonly ProviderQuota[],
	chat: { provider: string; model: string | undefined },
	now: number,
): LimitNotice | undefined => {
	const read = providers.find(({ provider }) => provider === chat.provider);
	if (read?.state !== "read") return undefined;
	const tightest = tightestWindow(windowsFor(read.quota, chat.model));
	if (tightest === undefined) return undefined;
	const level = quotaLevel(tightest.used);
	if (level === "normal") return undefined;
	const { group, name, used, resetsAt } = tightest;
	const limit = `${group === undefined ? "" : `${group} · `}${name} limit`;
	const figure =
		level === "reached"
			? `${limit} reached`
			: `${limit} ${usedPercent(used)} used`;
	return {
		key: JSON.stringify([chat.provider, group ?? null, name, resetsAt ?? null]),
		level,
		text:
			resetsAt === undefined
				? figure
				: `${figure} · resets ${resetText(resetsAt, now)}`,
	};
};
