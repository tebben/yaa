import type { UsageGroup, UsageTokens } from "@yaa/contracts/usage-protocol";

// What a group of turns, or several together, used. `unpriced` says that some
// of the tokens are of a model without a price, so `cost` leaves them out.
export type UsageFigures = Pick<UsageGroup, "agentTime" | "tokens" | "cost"> & {
	unpriced: boolean;
};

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

// Every token, cache included (docs/decisions/0104-token-buckets.md).
export const totalTokens = (tokens: UsageTokens): number =>
	tokens.input +
	tokens.output +
	(tokens.reasoning ?? 0) +
	tokens.cacheRead +
	tokens.cacheWrite;

// Output with its reasoning, for views that do not show thinking apart.
export const outputTokens = (tokens: UsageTokens): number =>
	tokens.output + (tokens.reasoning ?? 0);

// The share of the input that came from the cache, undefined without any.
export const cacheHit = (tokens: UsageTokens): number | undefined => {
	const input = tokens.input + tokens.cacheRead + tokens.cacheWrite;
	return input === 0 ? undefined : tokens.cacheRead / input;
};

export const figuresOf = (group: UsageGroup): UsageFigures => ({
	agentTime: group.agentTime,
	tokens: group.tokens,
	cost: group.cost,
	unpriced: group.tokens !== null && group.cost === null,
});

const addTokens = (
	sum: UsageTokens | null,
	more: UsageTokens | null,
): UsageTokens | null => {
	if (sum === null || more === null) return sum ?? more;
	return {
		input: sum.input + more.input,
		output: sum.output + more.output,
		reasoning:
			sum.reasoning === null && more.reasoning === null
				? null
				: (sum.reasoning ?? 0) + (more.reasoning ?? 0),
		cacheRead: sum.cacheRead + more.cacheRead,
		cacheWrite: sum.cacheWrite + more.cacheWrite,
	};
};

export const totalUsage = (groups: readonly UsageFigures[]): UsageFigures =>
	groups.reduce<UsageFigures>(
		(sum, group) => ({
			agentTime: sum.agentTime + group.agentTime,
			tokens: addTokens(sum.tokens, group.tokens),
			cost:
				sum.cost === null && group.cost === null
					? null
					: (sum.cost ?? 0) + (group.cost ?? 0),
			unpriced: sum.unpriced || group.unpriced,
		}),
		{ agentTime: 0, tokens: null, cost: null, unpriced: false },
	);

// Cost in dollars, or `—` where nothing was priced; a star marks a figure
// that leaves some tokens out for want of a price.
export const formatCost = ({ cost, unpriced }: UsageFigures): string => {
	const star = unpriced ? " *" : "";
	return cost === null ? `—${star}` : `$${cost.toFixed(2)}${star}`;
};

// A moment as the details show it: "Dec 4, 09:12".
export const formatMoment = (at: number): string =>
	new Date(at).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	});

const line = (counts: readonly string[], agentTime: number) =>
	[...counts, formatTime(agentTime)].join(" · ");

// "12.4K tokens · 5m 12s". Without tokens, the time alone.
export const usageSummary = ({ agentTime, tokens }: UsageFigures): string =>
	line(
		tokens === null ? [] : [`${formatCount(totalTokens(tokens))} tokens`],
		agentTime,
	);

// "10K in · 2.4K out · 1.1M cache read · 5K cache write", or undefined when
// no tokens were reported. Reasoning is named only where it is told apart.
export const tokenSummary = (tokens: UsageTokens | null): string | undefined =>
	tokens === null
		? undefined
		: [
				`${formatCount(tokens.input)} in`,
				`${formatCount(tokens.output)} out`,
				...(tokens.reasoning === null
					? []
					: [`${formatCount(tokens.reasoning)} thinking`]),
				`${formatCount(tokens.cacheRead)} cache read`,
				`${formatCount(tokens.cacheWrite)} cache write`,
			].join(" · ");

// The tokens, then the cost where there is one, then the time.
export const usageDetail = (figures: UsageFigures): string => {
	const counts = tokenSummary(figures.tokens);
	const cost = figures.cost === null ? [] : [formatCost(figures)];
	return line(
		[...(counts === undefined ? [] : [counts]), ...cost],
		figures.agentTime,
	);
};
