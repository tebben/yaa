import type { AvailableProvider } from "./match-model.ts";
import { tokenize } from "./resolve-effort.ts";

const PROVIDER_ALIASES: Readonly<Record<string, string>> = {
	agy: "antigravity",
};

const VENDOR_FAMILY_TOKENS = new Set([
	"gemini",
	"google",
	"anthropic",
	"openai",
]);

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

// The provider the query names by its id, title, an alias, or tokens only
// one provider has.
export const matchProviderDirect = <
	T extends Pick<AvailableProvider, "id" | "title">,
>(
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
export const matchProvidersByModelFamily = (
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

// Strips tokens belonging to the provider itself (or a vendor family present
// in its model list, such as "gemini" for Antigravity) when they are absent
// from a candidate model's label.
export const stripProviderAndFamilyTokens = (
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

const matchProviderToken = <T extends Pick<AvailableProvider, "id">>(
	token: string,
	providers: readonly T[],
): T | undefined => {
	const aliased = PROVIDER_ALIASES[token] ?? token;
	return providers.find(({ id }) => id.toLowerCase() === aliased);
};

// Detects when an un-prefixed query starts with or uniquely names a provider
// (e.g. "claude sonnet medium"), or names a provider alone ("claude").
export const inferProviderFromModel = <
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
