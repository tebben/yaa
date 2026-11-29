// What one response of the agent used, as the chat shows it on hover: the
// model, the tokens, how long it took and, from an agent that reports it,
// what it cost.
export type TurnStats = {
	model: string | undefined;
	tokens:
		| {
				total: number;
				input: number;
				output: number;
				thought: number | undefined;
				cacheRead: number | undefined;
				cacheWrite: number | undefined;
		  }
		| undefined;
	// In milliseconds, from the prompt to the end of the turn.
	took: number | undefined;
	cost: { amount: number; currency: string } | undefined;
};

// A model as a person says it, from the id an agent reports:
// `claude-haiku-4-5-20251001` is Haiku 4.5. An id that is not of that shape
// stays as it is.
export const modelName = (id: string): string => {
	const match = /^claude-([a-z]+)-(\d+(?:-\d+)?)(?:-\d{8})?$/.exec(id);
	if (match === null) return id;
	const [, family = "", version = ""] = match;
	return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${version.replace("-", ".")}`;
};

export const formatTokens = (count: number): string =>
	count < 1000
		? String(count)
		: `${(count / 1000).toFixed(count < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;

// An amount of money to a few significant digits: "$0.0024", "$1.20".
export const formatCost = ({
	amount,
	currency,
}: {
	amount: number;
	currency: string;
}): string => {
	const text = amount >= 0.1 ? amount.toFixed(2) : amount.toPrecision(2);
	return currency === "USD" ? `$${text}` : `${text} ${currency}`;
};

const seconds = (ms: number) => {
	const total = Math.round(ms / 1000);
	return total < 60 ? `${total}s` : `${Math.floor(total / 60)}m ${total % 60}s`;
};

// The line under a response: "Haiku 4.5 · 20.2k tokens · 12s · $0.0024".
export const statsLine = (stats: TurnStats): string =>
	[
		...(stats.model === undefined ? [] : [modelName(stats.model)]),
		...(stats.tokens === undefined
			? []
			: [`${formatTokens(stats.tokens.total)} tokens`]),
		...(stats.took === undefined || stats.took < 1000
			? []
			: [seconds(stats.took)]),
		...(stats.cost === undefined ? [] : [formatCost(stats.cost)]),
	].join(" · ");

// The tokens, told apart, for the tooltip.
export const tokenDetail = (tokens: NonNullable<TurnStats["tokens"]>): string =>
	[
		`${tokens.input.toLocaleString()} in`,
		...(tokens.cacheRead
			? [`${tokens.cacheRead.toLocaleString()} cached`]
			: []),
		...(tokens.cacheWrite
			? [`${tokens.cacheWrite.toLocaleString()} cache writes`]
			: []),
		`${tokens.output.toLocaleString()} out`,
		...(tokens.thought ? [`${tokens.thought.toLocaleString()} thinking`] : []),
	].join(", ");
