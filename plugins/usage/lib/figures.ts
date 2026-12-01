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

const addTokens = (
	sum: UsageTokens | null,
	more: UsageTokens | null,
): UsageTokens | null => {
	if (sum === null || more === null) return sum ?? more;
	return {
		input: sum.input + more.input,
		cached: sum.cached + more.cached,
		output: sum.output + more.output,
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

const line = (counts: readonly string[], agentTime: number) =>
	[...counts, formatTime(agentTime)].join(" · ");

// "12.4K tokens · 5m 12s": input and output together, without the cached
// input, which would swamp them. Without tokens, the time alone.
export const usageSummary = ({ agentTime, tokens }: UsageFigures): string =>
	line(
		tokens === null
			? []
			: [`${formatCount(tokens.input + tokens.output)} tokens`],
		agentTime,
	);

// "10K in · 1.1M cached · 2.4K out", or undefined when no tokens were reported.
export const tokenSummary = (tokens: UsageTokens | null): string | undefined =>
	tokens === null
		? undefined
		: [
				`${formatCount(tokens.input)} in`,
				`${formatCount(tokens.cached)} cached`,
				`${formatCount(tokens.output)} out`,
			].join(" · ");

// "10K in · 1.1M cached · 2.4K out · 5m 12s".
export const usageDetail = ({ agentTime, tokens }: UsageFigures): string => {
	const counts = tokenSummary(tokens);
	return line(counts === undefined ? [] : [counts], agentTime);
};
