import { describe, expect, it } from "vitest";
import {
	type AvailableProvider,
	type CallerAgent,
	type ConfigOptionLike,
	type DisconnectedProvider,
	mentionsProvider,
	resolveAgentTarget,
	resolveEffortOption,
} from "../agents.ts";

const providers: readonly AvailableProvider[] = [
	{
		id: "claude",
		title: "Claude Code",
		defaultModel: "default",
		models: [
			{ value: "default", label: "Default (recommended)" },
			{ value: "claude-sonnet-4-5-20250929", label: "Claude Sonnet 4.5" },
			{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
			{
				value: "claude-sonnet-4-6[1m]",
				label: "Claude Sonnet 4.6 (1M context)",
			},
			{ value: "claude-opus-4-6", label: "Claude Opus 4.6" },
			{ value: "claude-haiku-4-5", label: "Claude Haiku 4.5" },
		],
	},
	{
		id: "copilot",
		title: "GitHub Copilot",
		defaultModel: "gpt-5",
		models: [
			{ value: "gpt-5", label: "GPT-5" },
			{ value: "claude-sonnet-4.6", label: "Claude Sonnet 4.6" },
		],
	},
	{
		id: "antigravity",
		title: "Antigravity",
		defaultModel: "orchestrator-neon",
		models: [
			{ value: "orchestrator-neon", label: "Orchestrator (Neon)" },
			{ value: "gemini-3-pro-high", label: "Gemini 3 Pro (High)" },
			{ value: "gemini-3-pro-low", label: "Gemini 3 Pro (Low)" },
			{ value: "gemini-3-flash", label: "Gemini 3 Flash" },
			{ value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
			{
				value: "claude-sonnet-4-6-thinking",
				label: "Claude Sonnet 4.6 (Thinking)",
			},
		],
	},
];

const claudeCaller: CallerAgent = {
	provider: "claude",
	model: "claude-opus-4-6",
	modelLabel: "Claude Opus 4.6",
	effort: "high",
};

const copilotCaller: CallerAgent = {
	provider: "copilot",
	model: "gpt-5",
	modelLabel: "GPT-5",
	effort: "medium",
};

const antigravityCaller: CallerAgent = {
	provider: "antigravity",
	model: "orchestrator-neon",
	modelLabel: "Orchestrator (Neon)",
};

describe("resolveAgentTarget", () => {
	it("inherits the calling chat when no overrides are given", () => {
		expect(resolveAgentTarget({}, claudeCaller, providers)).toEqual({
			ok: true,
			provider: "claude",
			model: "claude-opus-4-6",
			modelLabel: "Claude Opus 4.6",
			effort: "high",
			effortExplicit: false,
		});
		expect(resolveAgentTarget({}, undefined, providers)).toEqual({
			ok: false,
			problem: expect.stringContaining("No calling chat"),
		});
	});

	it("keeps the caller provider when overriding model on the same provider", () => {
		expect(
			resolveAgentTarget({ model: "sonnet" }, claudeCaller, providers),
		).toEqual({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6",
			modelLabel: "Claude Sonnet 4.6",
			effort: "high",
			thinkingIntent: undefined,
			effortExplicit: false,
		});
		expect(
			resolveAgentTarget({ model: "sonnet" }, copilotCaller, providers),
		).toMatchObject({
			ok: true,
			provider: "copilot",
			model: "claude-sonnet-4.6",
		});
	});

	it("resolves natural combined requests for provider, model, version and thinking", () => {
		expect(
			resolveAgentTarget(
				{ model: "claude sonnet medium" },
				antigravityCaller,
				providers,
			),
		).toEqual({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6",
			modelLabel: "Claude Sonnet 4.6",
			effort: "medium",
			thinkingIntent: undefined,
			effortExplicit: true,
		});
		expect(
			resolveAgentTarget(
				{ model: "claude sonnet 4.6 high" },
				copilotCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6",
			effort: "high",
			effortExplicit: true,
		});
		expect(
			resolveAgentTarget(
				{ model: "sonnet 4.6 without thinking" },
				antigravityCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "claude-sonnet-4-6",
			thinkingIntent: "off",
			effortExplicit: true,
		});
		expect(
			resolveAgentTarget(
				{ model: "sonnet 4.6 with thinking" },
				antigravityCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "claude-sonnet-4-6-thinking",
			thinkingIntent: "on",
		});
		expect(
			resolveAgentTarget(
				{ model: "sonnet 4.6 with thinking" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6",
			thinkingIntent: "on",
		});
	});

	it("matches any word order and vendor-family provider hints", () => {
		expect(
			resolveAgentTarget(
				{ model: "neon orchestrator" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "orchestrator-neon",
			modelLabel: "Orchestrator (Neon)",
		});
		expect(
			resolveAgentTarget(
				{ provider: "gemini", model: "neon orchestrator" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "orchestrator-neon",
		});
		expect(
			resolveAgentTarget(
				{ model: "gemini neon orchestrator" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "orchestrator-neon",
		});
	});

	it("handles model-encoded effort, explicit versions and latest-version preference", () => {
		expect(
			resolveAgentTarget(
				{ model: "gemini 3 pro high" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "gemini-3-pro-high",
			effortExplicit: false,
		});
		expect(
			resolveAgentTarget(
				{ model: "gemini 3 pro", effort: "low" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "gemini-3-pro-low",
		});
		expect(
			resolveAgentTarget({ model: "sonnet 4.5" }, claudeCaller, providers),
		).toMatchObject({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-5-20250929",
		});
		expect(
			resolveAgentTarget({ model: "sonnet 4-6 1m" }, claudeCaller, providers),
		).toMatchObject({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6[1m]",
		});
	});

	it("reports ambiguity across providers and unknown targets", () => {
		const withoutAntigravitySonnet = providers.map((provider) =>
			provider.id === "antigravity"
				? {
						...provider,
						models: provider.models.filter(
							({ value }) => !value.includes("sonnet"),
						),
					}
				: provider,
		);
		expect(
			resolveAgentTarget(
				{ model: "sonnet" },
				antigravityCaller,
				withoutAntigravitySonnet,
			),
		).toEqual({
			ok: false,
			problem: expect.stringMatching(/claude.*copilot/i),
		});
		expect(
			resolveAgentTarget({ provider: "unknown" }, claudeCaller, providers),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("Available providers"),
		});
		expect(
			resolveAgentTarget({ model: "nonexistent" }, claudeCaller, providers),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("No model matched"),
		});
	});

	it("detects explicit provider mentions without tripping on generic words", () => {
		const defs = providers.map(({ id, title }) => ({ id, title }));
		expect(mentionsProvider("claude sonnet medium", defs)).toBe(true);
		expect(mentionsProvider("agy neon orchestrator", defs)).toBe(true);
		expect(mentionsProvider("sonnet code", defs)).toBe(false);
	});

	it("reports disconnected named providers without silently redirecting to another provider", () => {
		const disconnected: DisconnectedProvider[] = [
			{
				id: "claude",
				title: "Claude Code",
				state: "signed-out",
				reason: "Run `claude auth login`",
			},
		];
		const connectedWithoutClaude = providers.filter(
			({ id }) => id !== "claude",
		);
		expect(
			resolveAgentTarget(
				{ provider: "claude", model: "sonnet" },
				antigravityCaller,
				connectedWithoutClaude,
				disconnected,
			),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("signed-out"),
		});
		expect(
			resolveAgentTarget(
				{ model: "claude sonnet medium" },
				antigravityCaller,
				connectedWithoutClaude,
				disconnected,
			),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("signed-out"),
		});
		// When connected provider is explicitly named in model and fails, do not
		// fall back to callerProvider.
		expect(
			resolveAgentTarget(
				{ model: "claude nonexistent" },
				antigravityCaller,
				providers,
			),
		).toEqual({
			ok: false,
			problem: expect.stringContaining('No model matched "claude nonexistent"'),
		});
	});

	it("handles thinking-only queries and composes with-thinking plus effort", () => {
		const thinkingCaller: CallerAgent = {
			provider: "antigravity",
			model: "claude-sonnet-4-6-thinking",
			modelLabel: "Claude Sonnet 4.6 (Thinking)",
		};
		expect(
			resolveAgentTarget(
				{ model: "without thinking" },
				thinkingCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "antigravity",
			model: "claude-sonnet-4-6",
			thinkingIntent: "off",
			effortExplicit: true,
		});
		expect(
			resolveAgentTarget(
				{ model: "sonnet 4.6 with thinking high" },
				claudeCaller,
				providers,
			),
		).toMatchObject({
			ok: true,
			provider: "claude",
			model: "claude-sonnet-4-6",
			effort: "high",
			thinkingIntent: "on",
			effortExplicit: true,
		});
	});
});

describe("resolveEffortOption", () => {
	const withNone: ConfigOptionLike[] = [
		{
			id: "reasoning_effort",
			category: "thought_level",
			value: "medium",
			choices: [
				{ value: "none", label: "None" },
				{ value: "low", label: "Low" },
				{ value: "medium", label: "Medium" },
				{ value: "high", label: "High" },
			],
		},
	];
	const withoutNone: ConfigOptionLike[] = [
		{
			id: "effort",
			category: "thought_level",
			value: "high",
			choices: [
				{ value: "low", label: "Low" },
				{ value: "medium", label: "Medium" },
				{ value: "high", label: "High" },
			],
		},
	];
	const noOption: ConfigOptionLike[] = [
		{ id: "model", category: "model", value: "haiku" },
	];

	it("matches exact levels and abbreviations", () => {
		expect(
			resolveEffortOption(withNone, { effort: "med", explicit: true }),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(withNone, { effort: "high", explicit: true }),
		).toEqual({
			ok: true,
			action: "set",
			configId: "reasoning_effort",
			value: "high",
		});
	});

	it("handles off synonyms and thinking-off intent", () => {
		expect(
			resolveEffortOption(withNone, { effort: "off", explicit: true }),
		).toEqual({
			ok: true,
			action: "set",
			configId: "reasoning_effort",
			value: "none",
		});
		expect(
			resolveEffortOption(withNone, {
				thinkingIntent: "off",
				explicit: true,
			}),
		).toEqual({
			ok: true,
			action: "set",
			configId: "reasoning_effort",
			value: "none",
		});
		expect(
			resolveEffortOption(noOption, {
				effort: "none",
				thinkingIntent: "off",
				explicit: true,
			}),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(withoutNone, {
				thinkingIntent: "off",
				explicit: true,
			}),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("does not support turning thinking off"),
		});
	});

	it("validates explicit effort when model has no thought_level, and skips inherited effort", () => {
		expect(
			resolveEffortOption(noOption, {
				effort: "high",
				explicit: true,
				modelLabel: "Claude Haiku 4.5",
			}),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("does not offer thinking effort"),
		});
		expect(
			resolveEffortOption(noOption, {
				effort: "high",
				explicit: true,
				modelLabel: "Gemini 3 Pro (High)",
			}),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(noOption, {
				effort: "high",
				explicit: false,
				modelLabel: "Claude Haiku 4.5",
			}),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(withoutNone, {
				effort: "max",
				explicit: false,
			}),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(withoutNone, {
				effort: "none",
				explicit: false,
			}),
		).toEqual({ ok: true, action: "noop" });
		expect(
			resolveEffortOption(noOption, {
				thinkingIntent: "off",
				explicit: true,
				modelLabel: "Claude Opus 4.6 (Thinking)",
			}),
		).toEqual({
			ok: false,
			problem: expect.stringContaining("does not support turning thinking off"),
		});
	});
});
