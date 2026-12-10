import {
	type AvailableProvider,
	isThinkingModel,
	type ModelOption,
	matchModelTokens,
} from "./match-model.ts";
import {
	inferProviderFromModel,
	matchProviderDirect,
	matchProvidersByModelFamily,
	stripProviderAndFamilyTokens,
} from "./match-provider.ts";
import {
	clean,
	extractThinkingIntent,
	isEffortWord,
	isOffWord,
	normalizeEffortWord,
	THINKING_MODEL_TOKENS,
	type ThinkingIntent,
	tokenize,
} from "./resolve-effort.ts";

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
