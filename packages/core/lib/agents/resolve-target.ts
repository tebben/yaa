import {
	clean,
	isEffortWord,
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

export type DisconnectedProvider = {
	id: string;
	title: string;
	state: "missing" | "signed-out" | "failed";
	reason: string;
};

export type CallerAgent = {
	provider: string;
	model?: string | undefined;
	modelLabel?: string | undefined;
	effort?: string | undefined;
};

export type TargetRequest = {
	provider?: string | undefined;
	model?: string | undefined;
	effort?: string | undefined;
};

export type ResolvedTarget =
	| {
			ok: true;
			provider: string;
			model?: string | undefined;
			modelLabel?: string | undefined;
			effort?: string | undefined;
			thinkingIntent?: ThinkingIntent | undefined;
			effortExplicit: boolean;
	  }
	| { ok: false; problem: string };

const NEGATIVE_THINKING_PHRASES = [
	"without thinking",
	"no thinking",
	"non-thinking",
	"non thinking",
	"thinking off",
	"no reasoning",
] as const;

const POSITIVE_THINKING_PHRASE = "with thinking";

const PROVIDER_ALIASES: Readonly<Record<string, string>> = {
	agy: "antigravity",
};

const VENDOR_FAMILY_TOKENS = new Set([
	"gemini",
	"google",
	"anthropic",
	"openai",
]);

const extractThinkingIntent = (
	query: string,
): { query: string; thinkingIntent?: ThinkingIntent } => {
	let updated = query;
	let thinkingIntent: ThinkingIntent | undefined;
	for (const phrase of NEGATIVE_THINKING_PHRASES) {
		const pattern = new RegExp(`\\b${phrase.replace(" ", "\\s+")}\\b`, "gi");
		if (pattern.test(updated)) {
			thinkingIntent = "off";
			updated = updated.replace(pattern, " ");
		}
	}
	const positive = new RegExp(
		`\\b${POSITIVE_THINKING_PHRASE.replace(" ", "\\s+")}\\b`,
		"gi",
	);
	if (positive.test(updated)) {
		thinkingIntent ??= "on";
		// Keep "thinking" in the query so model variants like "(Thinking)" match
		// directly; providers without it fall back below.
		updated = updated.replace(/\bwith(?=\s+thinking\b)/gi, " ");
	}
	return {
		query: updated.replace(/\s+/g, " ").trim(),
		...(thinkingIntent === undefined ? {} : { thinkingIntent }),
	};
};

const providerTokens = (
	provider: Pick<AvailableProvider, "id" | "title">,
): string[] => {
	const tokens = new Set([
		...tokenize(provider.id),
		...tokenize(provider.title),
	]);
	for (const [alias, target] of Object.entries(PROVIDER_ALIASES)) {
		if (target === provider.id.toLowerCase()) tokens.add(alias);
	}
	return [...tokens];
};

const matchProviderDirect = <T extends Pick<AvailableProvider, "id" | "title">>(
	query: string,
	providers: readonly T[],
): T | undefined => {
	const lower = query.toLowerCase();
	const aliased = PROVIDER_ALIASES[lower] ?? lower;
	const exactId = providers.find(({ id }) => id.toLowerCase() === aliased);
	if (exactId !== undefined) return exactId;
	const exactTitle = providers.find(
		({ title }) => title.toLowerCase() === lower,
	);
	if (exactTitle !== undefined) return exactTitle;
	const queryTokens = tokenize(query).map(
		(token) => PROVIDER_ALIASES[token] ?? token,
	);
	if (queryTokens.length === 0) return undefined;
	const subset = providers.filter((provider) => {
		const offered = new Set(providerTokens(provider));
		return queryTokens.every((token) => offered.has(token));
	});
	return subset.length === 1 ? subset[0] : undefined;
};

// Matches a vendor/family hint such as "gemini" against providers that offer
// models carrying those tokens.
const matchProvidersByModelFamily = (
	tokens: readonly string[],
	providers: readonly AvailableProvider[],
): AvailableProvider[] => {
	if (tokens.length === 0) return [];
	return providers.filter((provider) =>
		provider.models.some((model) => {
			const offered = new Set(tokenize(`${model.value} ${model.label}`));
			return tokens.every((token) => offered.has(token));
		}),
	);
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

const isThinkingModel = (model: ModelOption): boolean =>
	modelTokens(model).some((token) => THINKING_MODEL_TOKENS.has(token));

const queryHasVersionToken = (tokens: readonly string[]): boolean =>
	tokens.some((token) => /^\d+(?:\.\d+)*$/.test(token));

type ModelMatchOutcome =
	| { kind: "matched"; model: ModelOption }
	| { kind: "ambiguous"; candidates: readonly ModelOption[] }
	| { kind: "none" };

const matchModelTokens = (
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

// Strips tokens belonging to the provider itself (or a vendor family present
// in its model list, such as "gemini" for Antigravity) when they are absent
// from a candidate model's label.
const stripProviderAndFamilyTokens = (
	tokens: readonly string[],
	provider: AvailableProvider,
): string[] => {
	const own = new Set(providerTokens(provider));
	const removable = new Set<string>();
	for (const token of tokens) {
		if (own.has(token)) {
			removable.add(token);
			continue;
		}
		if (
			VENDOR_FAMILY_TOKENS.has(token) &&
			matchProvidersByModelFamily([token], [provider]).length > 0
		) {
			removable.add(token);
		}
	}
	return tokens.filter((token) => !removable.has(token));
};

type ProviderMatchAttempt =
	| {
			kind: "matched";
			provider: string;
			model: ModelOption;
			effort?: string | undefined;
			thinkingIntent?: ThinkingIntent | undefined;
			effortExplicit: boolean;
	  }
	| { kind: "ambiguous"; provider: string; candidates: readonly ModelOption[] }
	| { kind: "none" };

const matchInProvider = (
	provider: AvailableProvider,
	queryText: string,
	explicitEffort: string | undefined,
	thinkingIntent: ThinkingIntent | undefined,
): ProviderMatchAttempt => {
	const baseTokens = tokenize(queryText);
	const tryTokens = (
		tokens: readonly string[],
		text: string,
		effort: string | undefined,
		intent: ThinkingIntent | undefined,
		effortExplicit: boolean,
	): ProviderMatchAttempt => {
		const direct = matchModelTokens(provider, text, tokens, {
			thinkingIntent: intent,
			effort,
		});
		if (direct.kind === "matched") {
			return {
				kind: "matched",
				provider: provider.id,
				model: direct.model,
				effort,
				thinkingIntent: intent,
				effortExplicit,
			};
		}
		if (direct.kind === "ambiguous") {
			return {
				kind: "ambiguous",
				provider: provider.id,
				candidates: direct.candidates,
			};
		}
		// Retry without provider/family tokens (e.g. "claude sonnet",
		// "gemini neon orchestrator").
		const stripped = stripProviderAndFamilyTokens(tokens, provider);
		if (stripped.length > 0 && stripped.length < tokens.length) {
			const retried = matchModelTokens(provider, stripped.join(" "), stripped, {
				thinkingIntent: intent,
				effort,
			});
			if (retried.kind === "matched") {
				return {
					kind: "matched",
					provider: provider.id,
					model: retried.model,
					effort,
					thinkingIntent: intent,
					effortExplicit,
				};
			}
			if (retried.kind === "ambiguous") {
				return {
					kind: "ambiguous",
					provider: provider.id,
					candidates: retried.candidates,
				};
			}
		}
		return { kind: "none" };
	};

	const baseExplicit = explicitEffort !== undefined || thinkingIntent === "off";
	const withoutThinking =
		thinkingIntent === "on" && baseTokens.includes("thinking")
			? baseTokens.filter((token) => token !== "thinking")
			: [];
	const tokenVariants: readonly (readonly string[])[] =
		withoutThinking.length > 0 ? [baseTokens, withoutThinking] : [baseTokens];

	// 1. Try each token variant directly so "gemini 3 pro high" matches "(High)"
	//    before peeling effort.
	for (const tokens of tokenVariants) {
		const text = tokens === baseTokens ? queryText : tokens.join(" ");
		const direct = tryTokens(
			tokens,
			text,
			explicitEffort,
			thinkingIntent,
			baseExplicit,
		);
		if (direct.kind !== "none") return direct;
	}

	// 2. If nothing matched and effort was omitted, peel a single effort/off
	//    token across each variant (so "sonnet 4.6 with thinking high" composes).
	if (explicitEffort === undefined) {
		for (const tokens of tokenVariants) {
			const effortTokens = tokens.filter(isEffortWord);
			if (effortTokens.length !== 1 || effortTokens[0] === undefined) continue;
			const rawEffort = effortTokens[0];
			const remaining = tokens.filter((token) => token !== rawEffort);
			if (remaining.length === 0) continue;
			const inferredOff = isOffWord(rawEffort);
			const normalized = normalizeEffortWord(rawEffort);
			const intent = inferredOff ? "off" : thinkingIntent;
			const retried = tryTokens(
				remaining,
				remaining.join(" "),
				normalized,
				intent,
				true,
			);
			if (retried.kind !== "none") return retried;
		}
	}

	return { kind: "none" };
};

const formatModelsList = (providers: readonly AvailableProvider[]): string =>
	providers
		.map(
			({ id, title, models }) =>
				`${id} (${title}): ${
					models.length === 0
						? "no models reported"
						: models.map(({ label, value }) => `${label} [${value}]`).join(", ")
				}`,
		)
		.join("; ");

const resolveAcrossProviders = (
	candidates: readonly AvailableProvider[],
	queryText: string,
	caller: CallerAgent | undefined,
	explicitEffort: string | undefined,
	thinkingIntent: ThinkingIntent | undefined,
): ResolvedTarget => {
	// Inherit the caller's effort only when staying on the caller's provider and
	// the user didn't ask for a specific effort or to turn thinking off.
	const finishMatch = (
		matched: Extract<ProviderMatchAttempt, { kind: "matched" }>,
	): ResolvedTarget => {
		const inheritCallerEffort =
			matched.effort === undefined &&
			thinkingIntent !== "off" &&
			!(thinkingIntent === "on" && isOffWord(caller?.effort)) &&
			caller !== undefined &&
			caller.provider === matched.provider;
		return {
			ok: true,
			provider: matched.provider,
			model: matched.model.value,
			modelLabel: matched.model.label,
			effort: inheritCallerEffort ? caller.effort : matched.effort,
			thinkingIntent: matched.thinkingIntent,
			effortExplicit: matched.effortExplicit,
		};
	};

	const attempts = candidates.map((provider) =>
		matchInProvider(provider, queryText, explicitEffort, thinkingIntent),
	);
	const matched = attempts.filter(
		(attempt): attempt is Extract<ProviderMatchAttempt, { kind: "matched" }> =>
			attempt.kind === "matched",
	);
	const ambiguous = attempts.filter(
		(
			attempt,
		): attempt is Extract<ProviderMatchAttempt, { kind: "ambiguous" }> =>
			attempt.kind === "ambiguous",
	);

	if (
		matched.length === 1 &&
		ambiguous.length === 0 &&
		matched[0] !== undefined
	) {
		return finishMatch(matched[0]);
	}
	if (matched.length + ambiguous.length === 0) {
		return {
			ok: false,
			problem: `No model matched "${queryText}". Available providers and models: ${formatModelsList(candidates)}`,
		};
	}
	if (
		ambiguous.length === 1 &&
		matched.length === 0 &&
		ambiguous[0] !== undefined
	) {
		const only = ambiguous[0];
		return {
			ok: false,
			problem: `Model "${queryText}" on ${only.provider} is ambiguous: ${only.candidates.map(({ label, value }) => `${label} [${value}]`).join(", ")}.`,
		};
	}
	const descriptions = [
		...matched.map(
			(item) => `${item.provider}: ${item.model.label} [${item.model.value}]`,
		),
		...ambiguous.flatMap((item) =>
			item.candidates.map(
				({ label, value }) => `${item.provider}: ${label} [${value}]`,
			),
		),
	];
	return {
		ok: false,
		problem: `Model "${queryText}" matches multiple providers/models: ${descriptions.join(", ")}. Specify the provider or exact model.`,
	};
};

const matchProviderToken = <T extends Pick<AvailableProvider, "id">>(
	token: string,
	providers: readonly T[],
): T | undefined => {
	const aliased = PROVIDER_ALIASES[token] ?? token;
	return providers.find(({ id }) => id.toLowerCase() === aliased);
};

// Detects when an un-prefixed query starts with or uniquely names a provider
// (e.g. "claude sonnet medium"), or names a provider alone ("claude").
const inferProviderFromModel = <
	T extends Pick<AvailableProvider, "id" | "title">,
>(
	queryText: string,
	providers: readonly T[],
): { provider?: T; remaining: string } => {
	const tokens = tokenize(queryText);
	if (tokens.length === 0) return { remaining: queryText };
	const directWhole = matchProviderDirect(queryText, providers);
	if (directWhole !== undefined) {
		return { provider: directWhole, remaining: "" };
	}
	const matchedProviders = tokens.flatMap((token) => {
		const found = matchProviderToken(token, providers);
		return found === undefined ? [] : [{ token, provider: found }];
	});
	const uniqueIds = new Set(
		matchedProviders.map(({ provider }) => provider.id),
	);
	if (uniqueIds.size === 1 && matchedProviders[0] !== undefined) {
		const first = matchedProviders[0];
		const remaining = tokens.filter((token) => token !== first.token).join(" ");
		return { provider: first.provider, remaining };
	}
	return { remaining: queryText };
};

export const mentionsProvider = (
	query: string,
	providers: readonly Pick<AvailableProvider, "id" | "title">[],
): boolean => {
	const cleaned = clean(query);
	if (cleaned === undefined) return false;
	const { query: stripped } = extractThinkingIntent(cleaned);
	return (
		inferProviderFromModel(stripped || cleaned, providers).provider !==
		undefined
	);
};

const disconnectedProblem = (
	provider: DisconnectedProvider,
): ResolvedTarget => ({
	ok: false,
	problem: `Provider "${provider.id}" (${provider.title}) is ${provider.state}: ${provider.reason}`,
});

const resolveCallerModelWithIntent = (
	caller: CallerAgent | undefined,
	callerProvider: AvailableProvider | undefined,
	normalizedEffort: string | undefined,
	thinkingIntent: ThinkingIntent | undefined,
): ResolvedTarget => {
	if (caller === undefined) {
		return { ok: false, problem: "No calling chat found: specify a provider." };
	}
	// If the caller is on a thinking-labeled model and asks "without thinking",
	// switch to its non-thinking sibling when the provider offers one.
	if (
		thinkingIntent === "off" &&
		callerProvider !== undefined &&
		caller.modelLabel !== undefined &&
		tokenize(caller.modelLabel).some((token) =>
			THINKING_MODEL_TOKENS.has(token),
		)
	) {
		const siblingTokens = tokenize(caller.modelLabel).filter(
			(token) => !THINKING_MODEL_TOKENS.has(token),
		);
		if (siblingTokens.length > 0) {
			const sibling = matchModelTokens(
				callerProvider,
				siblingTokens.join(" "),
				siblingTokens,
				{ thinkingIntent: "off", effort: normalizedEffort },
			);
			if (sibling.kind === "matched" && !isThinkingModel(sibling.model)) {
				return {
					ok: true,
					provider: caller.provider,
					model: sibling.model.value,
					modelLabel: sibling.model.label,
					...(normalizedEffort === undefined
						? {}
						: { effort: normalizedEffort }),
					thinkingIntent: "off",
					effortExplicit: true,
				};
			}
		}
	}
	const inheritEffort =
		normalizedEffort ??
		(thinkingIntent !== "off" &&
		!(thinkingIntent === "on" && isOffWord(caller.effort))
			? caller.effort
			: undefined);
	return {
		ok: true,
		provider: caller.provider,
		...(caller.model === undefined ? {} : { model: caller.model }),
		...(caller.modelLabel === undefined
			? {}
			: { modelLabel: caller.modelLabel }),
		...(inheritEffort === undefined ? {} : { effort: inheritEffort }),
		...(thinkingIntent === undefined ? {} : { thinkingIntent }),
		effortExplicit: normalizedEffort !== undefined || thinkingIntent === "off",
	};
};

// Resolves a natural agent/model/thinking request to a connected provider and
// model id, defaulting to the calling chat when omitted.
export const resolveAgentTarget = (
	request: TargetRequest,
	caller: CallerAgent | undefined,
	providers: readonly AvailableProvider[],
	disconnected: readonly DisconnectedProvider[] = [],
): ResolvedTarget => {
	const rawProvider = clean(request.provider);
	const rawModel = clean(request.model);
	const rawEffort = clean(request.effort);

	const normalizedEffort =
		rawEffort === undefined ? undefined : normalizeEffortWord(rawEffort);
	const effortIsOff = isOffWord(normalizedEffort);

	if (
		rawProvider === undefined &&
		rawModel === undefined &&
		normalizedEffort === undefined
	) {
		if (caller === undefined) {
			return {
				ok: false,
				problem: "No calling chat found: specify a provider.",
			};
		}
		return {
			ok: true,
			provider: caller.provider,
			model: caller.model,
			modelLabel: caller.modelLabel,
			effort: caller.effort,
			effortExplicit: false,
		};
	}

	if (rawProvider === undefined && rawModel === undefined) {
		if (caller === undefined) {
			return {
				ok: false,
				problem: "No calling chat found: specify a provider.",
			};
		}
		return {
			ok: true,
			provider: caller.provider,
			model: caller.model,
			modelLabel: caller.modelLabel,
			effort: normalizedEffort,
			...(effortIsOff ? { thinkingIntent: "off" as const } : {}),
			effortExplicit: true,
		};
	}

	const extracted =
		rawModel === undefined ? { query: "" } : extractThinkingIntent(rawModel);
	const thinkingIntent: ThinkingIntent | undefined =
		extracted.thinkingIntent ?? (effortIsOff ? "off" : undefined);
	const modelQuery = extracted.query;

	if (rawProvider !== undefined) {
		const direct = matchProviderDirect(rawProvider, providers);
		if (direct !== undefined) {
			if (modelQuery === "") {
				if (caller?.provider === direct.id) {
					return resolveCallerModelWithIntent(
						caller,
						direct,
						normalizedEffort,
						thinkingIntent,
					);
				}
				return {
					ok: true,
					provider: direct.id,
					...(normalizedEffort === undefined
						? {}
						: { effort: normalizedEffort }),
					...(thinkingIntent === undefined ? {} : { thinkingIntent }),
					effortExplicit:
						normalizedEffort !== undefined || thinkingIntent === "off",
				};
			}
			return resolveAcrossProviders(
				[direct],
				modelQuery,
				caller,
				normalizedEffort,
				thinkingIntent,
			);
		}
		// Never fall back to model-family matching when the named provider exists
		// but is not connected.
		const offline = matchProviderDirect(rawProvider, disconnected);
		if (offline !== undefined) return disconnectedProblem(offline);
		if (providers.length === 0) {
			return {
				ok: false,
				problem: "No connected agent providers are available.",
			};
		}
		// Fallback for vendor/family hints such as provider: "gemini".
		const familyCandidates = matchProvidersByModelFamily(
			tokenize(rawProvider),
			providers,
		);
		if (familyCandidates.length === 0) {
			const available = providers
				.map(({ id, title }) => `${id} (${title})`)
				.join(", ");
			return {
				ok: false,
				problem: `Unknown or disconnected provider "${rawProvider}". Available providers: ${available}.`,
			};
		}
		const queryToSearch = modelQuery === "" ? rawProvider : modelQuery;
		return resolveAcrossProviders(
			familyCandidates,
			queryToSearch,
			caller,
			normalizedEffort,
			thinkingIntent,
		);
	}

	// Only `model` was provided (`rawProvider === undefined`).
	if (modelQuery === "") {
		const callerProvider =
			caller === undefined
				? undefined
				: providers.find(({ id }) => id === caller.provider);
		return resolveCallerModelWithIntent(
			caller,
			callerProvider,
			normalizedEffort,
			thinkingIntent,
		);
	}

	const connectedIds = new Set(providers.map(({ id }) => id));
	const inferredFromAll = inferProviderFromModel(modelQuery, [
		...providers,
		...disconnected.filter(({ id }) => !connectedIds.has(id)),
	]);
	if (inferredFromAll.provider !== undefined) {
		const offline = disconnected.find(
			({ id }) => id === inferredFromAll.provider?.id && !connectedIds.has(id),
		);
		if (offline !== undefined) return disconnectedProblem(offline);

		const connected = providers.find(
			({ id }) => id === inferredFromAll.provider?.id,
		);
		if (connected !== undefined) {
			const remainingTokens = tokenize(inferredFromAll.remaining);
			// e.g. model: "claude" or model: "claude medium"
			if (remainingTokens.length === 0) {
				return {
					ok: true,
					provider: connected.id,
					...(normalizedEffort === undefined
						? {}
						: { effort: normalizedEffort }),
					...(thinkingIntent === undefined ? {} : { thinkingIntent }),
					effortExplicit:
						normalizedEffort !== undefined || thinkingIntent === "off",
				};
			}
			if (
				normalizedEffort === undefined &&
				remainingTokens.length === 1 &&
				remainingTokens[0] !== undefined &&
				isEffortWord(remainingTokens[0])
			) {
				const rawToken = remainingTokens[0];
				const inferredOff = isOffWord(rawToken);
				return {
					ok: true,
					provider: connected.id,
					effort: normalizeEffortWord(rawToken),
					...(inferredOff
						? { thinkingIntent: "off" as const }
						: thinkingIntent === undefined
							? {}
							: { thinkingIntent }),
					effortExplicit: true,
				};
			}
			// Do not fall back to another provider when the user explicitly named one.
			return resolveAcrossProviders(
				[connected],
				modelQuery,
				caller,
				normalizedEffort,
				thinkingIntent,
			);
		}
	}

	if (providers.length === 0) {
		return {
			ok: false,
			problem: "No connected agent providers are available.",
		};
	}

	// Check the caller's own provider first when no provider was named.
	if (caller !== undefined) {
		const callerProvider = providers.find(({ id }) => id === caller.provider);
		if (callerProvider !== undefined) {
			const onCaller = resolveAcrossProviders(
				[callerProvider],
				modelQuery,
				caller,
				normalizedEffort,
				thinkingIntent,
			);
			if (onCaller.ok) return onCaller;
		}
	}

	return resolveAcrossProviders(
		providers,
		modelQuery,
		caller,
		normalizedEffort,
		thinkingIntent,
	);
};
