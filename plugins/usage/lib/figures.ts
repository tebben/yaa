import type { UsageGroup, UsageTokens } from "@yaa/contracts/usage-protocol";

// What a group of turns, or several together, used.
export type UsageFigures = Pick<UsageGroup, "agentTime" | "tokens">;

const UNITS = ["K", "M", "B"];

// A large number said short: 950, 12.4K, 3.1M.
export const formatCount = (count: number): string => {
	if (count < 1000) return String(count);
	let value = count;
	let text = "";
	for (const unit of UNITS) {
		value /= 1000;
		const rounded = value.toFixed(1);
		text = `${rounded.replace(/\.0$/, "")}${unit}`;
		// 999,999 rounds up to the next unit.
		if (Number(rounded) < 1000) break;
	}
	return text;
};

// Agent time in its two largest units: 45s, 5m 12s, 2h 5m.
export const formatTime = (ms: number): string => {
	const seconds = Math.round(ms / 1000);
	if (seconds < 60) return `${seconds}s`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
	const minutes = Math.round(seconds / 60);
	return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

// The one figure for tokens: cached ones are told apart, since an agent's
// cache reads would swamp the rest.
export const headlineTokens = ({
	input,
	output,
	reasoning,
}: UsageTokens): number => input + output + reasoning;

const addTokens = (
	sum: UsageTokens | null,
	more: UsageTokens | null,
): UsageTokens | null => {
	if (sum === null || more === null) return sum ?? more;
	return {
		input: sum.input + more.input,
		output: sum.output + more.output,
		cached: sum.cached + more.cached,
		reasoning: sum.reasoning + more.reasoning,
	};
};

export const totalUsage = (groups: readonly UsageFigures[]): UsageFigures =>
	groups.reduce<UsageFigures>(
		(sum, group) => ({
			agentTime: sum.agentTime + group.agentTime,
			tokens: addTokens(sum.tokens, group.tokens),
		}),
		{ agentTime: 0, tokens: null },
	);

// "12.4K tokens · 1.1M cached · 5m 12s"; without tokens, the time alone.
export const usageText = (
	{ agentTime, tokens }: UsageFigures,
	{ cached }: { cached: boolean },
): string =>
	[
		...(tokens === null
			? []
			: [`${formatCount(headlineTokens(tokens))} tokens`]),
		...(cached && tokens !== null && tokens.cached > 0
			? [`${formatCount(tokens.cached)} cached`]
			: []),
		formatTime(agentTime),
	].join(" · ");
