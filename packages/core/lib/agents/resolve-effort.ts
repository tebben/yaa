export type ThinkingIntent = "on" | "off";

export type ConfigOptionLike = {
	id: string;
	category?: string | undefined;
	value: string | boolean;
	choices?: readonly { value: string; label: string }[] | undefined;
};

export type EffortResolution =
	| { ok: true; action: "set"; configId: string; value: string }
	| { ok: true; action: "noop" }
	| { ok: false; problem: string };

export const OFF_SYNONYMS = new Set([
	"off",
	"none",
	"no",
	"disabled",
	"false",
	"0",
]);

export const EFFORT_ALIASES: Readonly<Record<string, string>> = {
	default: "default",
	minimal: "minimal",
	low: "low",
	medium: "medium",
	med: "medium",
	high: "high",
	xhigh: "xhigh",
	max: "max",
};

export const THINKING_MODEL_TOKENS = new Set(["thinking", "reasoning"]);

export const clean = (value: string | undefined): string | undefined => {
	const trimmed = value?.trim();
	return trimmed === undefined || trimmed === "" ? undefined : trimmed;
};

export const normalizeSeparators = (text: string): string =>
	text.replace(/(?<=\d)[-_](?=\d)/g, ".");

export const tokenize = (text: string): string[] =>
	normalizeSeparators(text)
		.toLowerCase()
		.match(/[a-z0-9]+(?:\.[a-z0-9]+)*/g) ?? [];

export const normalizeEffortWord = (value: string): string => {
	const lower = value.trim().toLowerCase();
	return EFFORT_ALIASES[lower] ?? lower;
};

export const isOffWord = (value: string | undefined): boolean =>
	value !== undefined && OFF_SYNONYMS.has(value.trim().toLowerCase());

export const isEffortWord = (token: string): boolean =>
	token in EFFORT_ALIASES || OFF_SYNONYMS.has(token);

const NEGATIVE_THINKING_PHRASES = [
	"without thinking",
	"no thinking",
	"non-thinking",
	"non thinking",
	"thinking off",
	"no reasoning",
] as const;

const POSITIVE_THINKING_PHRASE = "with thinking";

// Whether the query asks for thinking on or off, and the query without the
// words that said so.
export const extractThinkingIntent = (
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

// Maps a resolved effort/thinking intent onto the session's `thought_level`
// ACP config option, refusing unsupported explicit requests.
export const resolveEffortOption = (
	options: readonly ConfigOptionLike[],
	request: {
		effort?: string | undefined;
		thinkingIntent?: ThinkingIntent | undefined;
		explicit: boolean;
		modelLabel?: string | undefined;
	},
): EffortResolution => {
	const rawEffort = clean(request.effort);
	const normalized =
		rawEffort === undefined ? undefined : normalizeEffortWord(rawEffort);
	const isOff =
		isOffWord(normalized) ||
		(normalized === undefined && request.thinkingIntent === "off");
	const explicit = request.explicit;

	const option = options.find(({ category }) => category === "thought_level");
	if (option === undefined || option.choices === undefined) {
		if (
			isOff &&
			explicit &&
			request.modelLabel !== undefined &&
			tokenize(request.modelLabel).some((token) =>
				THINKING_MODEL_TOKENS.has(token),
			)
		) {
			return {
				ok: false,
				problem: `Model ${request.modelLabel} does not support turning thinking off.`,
			};
		}
		if (isOff || !explicit) return { ok: true, action: "noop" };
		if (
			normalized !== undefined &&
			request.modelLabel !== undefined &&
			tokenize(request.modelLabel).includes(normalized)
		) {
			return { ok: true, action: "noop" };
		}
		const name = request.modelLabel ?? "selected model";
		return {
			ok: false,
			problem: `Model ${name} does not offer thinking effort levels.`,
		};
	}

	if (isOff) {
		const offChoice = option.choices.find(
			({ value, label }) =>
				OFF_SYNONYMS.has(value.toLowerCase()) ||
				OFF_SYNONYMS.has(label.toLowerCase()),
		);
		if (offChoice === undefined) {
			if (!explicit) return { ok: true, action: "noop" };
			const available = option.choices.map(({ value }) => value).join(", ");
			return {
				ok: false,
				problem: `This model does not support turning thinking off; available effort levels: ${available}.`,
			};
		}
		return option.value === offChoice.value
			? { ok: true, action: "noop" }
			: {
					ok: true,
					action: "set",
					configId: option.id,
					value: offChoice.value,
				};
	}

	if (normalized === undefined) {
		// Explicit "with thinking" with no level: if currently off, switch to a
		// default non-off level.
		if (
			request.thinkingIntent === "on" &&
			typeof option.value === "string" &&
			OFF_SYNONYMS.has(option.value.toLowerCase())
		) {
			const preferred =
				option.choices.find(({ value }) => value === "default") ??
				option.choices.find(({ value }) => value === "medium") ??
				option.choices.find(
					({ value, label }) =>
						!OFF_SYNONYMS.has(value.toLowerCase()) &&
						!OFF_SYNONYMS.has(label.toLowerCase()),
				);
			if (preferred !== undefined) {
				return {
					ok: true,
					action: "set",
					configId: option.id,
					value: preferred.value,
				};
			}
		}
		return { ok: true, action: "noop" };
	}

	const matched = option.choices.find(
		({ value, label }) =>
			value.toLowerCase() === normalized || label.toLowerCase() === normalized,
	);
	if (matched === undefined) {
		if (!explicit) return { ok: true, action: "noop" };
		const available = option.choices.map(({ value }) => value).join(", ");
		return {
			ok: false,
			problem: `Unsupported effort "${rawEffort ?? normalized}"; available levels: ${available}.`,
		};
	}
	return option.value === matched.value
		? { ok: true, action: "noop" }
		: { ok: true, action: "set", configId: option.id, value: matched.value };
};
