import {
	isOffWord,
	normalizeEffortWord,
	THINKING_MODEL_TOKENS,
	type ThinkingIntent,
	tokenize,
} from "./resolve-effort.ts";

export type ModelOption = {
	value: string;
	label: string;
	description?: string | undefined;
};

export type AvailableProvider = {
	id: string;
	title: string;
	models: readonly ModelOption[];
	defaultModel?: string | undefined;
};

// Parses semantic versions separately from 8-digit snapshot dates like
// 20250929 so a dated 4.5 snapshot never outranks 4.6.
type ParsedVersion = { parts: number[]; snapshotDate: number };

const compareNumberTuple = (
	left: readonly number[],
	right: readonly number[],
): number => {
	const len = Math.max(left.length, right.length);
	for (let i = 0; i < len; i += 1) {
		const diff = (left[i] ?? 0) - (right[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
};

const parseModelVersion = (tokens: readonly string[]): ParsedVersion => {
	let bestParts: number[] = [];
	let bestDate = 0;
	for (const token of tokens) {
		if (!/^\d+(?:\.\d+)*$/.test(token)) continue;
		const nums = token.split(".").map(Number);
		const first = nums[0] ?? 0;
		if (nums.length === 1 && first >= 100_000) {
			if (first > bestDate) bestDate = first;
			continue;
		}
		if (first >= 1000 && nums.length === 1) continue;
		if (compareNumberTuple(nums, bestParts) > 0) bestParts = nums;
	}
	return { parts: bestParts, snapshotDate: bestDate };
};

const compareParsedVersion = (a: ParsedVersion, b: ParsedVersion): number => {
	const sem = compareNumberTuple(a.parts, b.parts);
	return sem !== 0 ? sem : a.snapshotDate - b.snapshotDate;
};

const modelTokens = (model: ModelOption): string[] => [
	...new Set(tokenize(`${model.value} ${model.label}`)),
];

export const isThinkingModel = (model: ModelOption): boolean =>
	modelTokens(model).some((token) => THINKING_MODEL_TOKENS.has(token));

const queryHasVersionToken = (tokens: readonly string[]): boolean =>
	tokens.some((token) => /^\d+(?:\.\d+)*$/.test(token));

type ModelMatchOutcome =
	| { kind: "matched"; model: ModelOption }
	| { kind: "ambiguous"; candidates: readonly ModelOption[] }
	| { kind: "none" };

// The provider's model the query names: by exact value or label, else by its
// tokens, narrowed by thinking, effort, the newest version, fewest extra
// tokens and the provider's default.
export const matchModelTokens = (
	provider: AvailableProvider,
	queryText: string,
	queryTokens: readonly string[],
	options: {
		thinkingIntent?: ThinkingIntent | undefined;
		effort?: string | undefined;
	},
): ModelMatchOutcome => {
	const lower = queryText.toLowerCase();
	const exactValue = provider.models.find(
		({ value }) => value.toLowerCase() === lower,
	);
	if (exactValue !== undefined) return { kind: "matched", model: exactValue };
	const exactLabel = provider.models.find(
		({ label }) => label.toLowerCase() === lower,
	);
	if (exactLabel !== undefined) return { kind: "matched", model: exactLabel };
	if (queryTokens.length === 0) return { kind: "none" };

	let candidates = provider.models.filter((model) => {
		const offered = new Set(modelTokens(model));
		return queryTokens.every((token) => offered.has(token));
	});
	if (candidates.length === 0) return { kind: "none" };
	if (candidates.length === 1 && candidates[0] !== undefined) {
		return { kind: "matched", model: candidates[0] };
	}

	// Exact token equality (e.g. alias "sonnet" when query is ["sonnet"]).
	const querySet = new Set(queryTokens);
	const exactTokenMatches = candidates.filter((model) => {
		const valTokens = tokenize(model.value);
		const lblTokens = tokenize(model.label);
		const matchesSet = (tokens: readonly string[]) =>
			tokens.length === querySet.size &&
			tokens.every((token) => querySet.has(token));
		return matchesSet(valTokens) || matchesSet(lblTokens);
	});
	if (exactTokenMatches.length === 1 && exactTokenMatches[0] !== undefined) {
		return { kind: "matched", model: exactTokenMatches[0] };
	}
	if (exactTokenMatches.length > 1) candidates = exactTokenMatches;

	// Thinking variant preference.
	const wantsOff =
		options.thinkingIntent === "off" || isOffWord(options.effort);
	const wantsOn =
		options.thinkingIntent === "on" ||
		queryTokens.some((token) => THINKING_MODEL_TOKENS.has(token));
	if (wantsOff) {
		const nonThinking = candidates.filter((model) => !isThinkingModel(model));
		if (nonThinking.length > 0) candidates = nonThinking;
	} else if (wantsOn) {
		const thinking = candidates.filter(isThinkingModel);
		if (thinking.length > 0) candidates = thinking;
	} else {
		const nonThinking = candidates.filter((model) => !isThinkingModel(model));
		if (nonThinking.length > 0) candidates = nonThinking;
	}
	if (candidates.length === 1 && candidates[0] !== undefined) {
		return { kind: "matched", model: candidates[0] };
	}

	// Break ties by an explicit non-off effort token encoded in the label,
	// e.g. "Gemini 3 Pro (High)" when effort: "high" was passed separately.
	if (options.effort !== undefined && !isOffWord(options.effort)) {
		const normalizedEffort = normalizeEffortWord(options.effort);
		const effortMatches = candidates.filter((model) =>
			modelTokens(model).includes(normalizedEffort),
		);
		if (effortMatches.length > 0) candidates = effortMatches;
		if (candidates.length === 1 && candidates[0] !== undefined) {
			return { kind: "matched", model: candidates[0] };
		}
	}

	// Highest numeric version when the query specifies no version.
	if (!queryHasVersionToken(queryTokens)) {
		const withVersions = candidates.map((model) => ({
			model,
			version: parseModelVersion(modelTokens(model)),
		}));
		let best = withVersions[0]?.version ?? { parts: [], snapshotDate: 0 };
		for (const item of withVersions.slice(1)) {
			if (compareParsedVersion(item.version, best) > 0) best = item.version;
		}
		candidates = withVersions
			.filter(({ version }) => compareParsedVersion(version, best) === 0)
			.map(({ model }) => model);
		if (candidates.length === 1 && candidates[0] !== undefined) {
			return { kind: "matched", model: candidates[0] };
		}
		if (provider.defaultModel !== undefined) {
			const defaulted = candidates.find(
				({ value }) => value === provider.defaultModel,
			);
			if (defaulted !== undefined) return { kind: "matched", model: defaulted };
		}
	}

	// Fewer extra unmatched tokens (e.g. "Claude Sonnet 4.6" over "(1M context)").
	const scored = candidates.map((model) => ({
		model,
		extra: modelTokens(model).filter((token) => !querySet.has(token)).length,
	}));
	const minExtra = Math.min(...scored.map(({ extra }) => extra));
	candidates = scored
		.filter(({ extra }) => extra === minExtra)
		.map(({ model }) => model);
	if (candidates.length === 1 && candidates[0] !== undefined) {
		return { kind: "matched", model: candidates[0] };
	}

	if (provider.defaultModel !== undefined) {
		const defaulted = candidates.find(
			({ value }) => value === provider.defaultModel,
		);
		if (defaulted !== undefined) return { kind: "matched", model: defaulted };
	}

	return { kind: "ambiguous", candidates };
};
