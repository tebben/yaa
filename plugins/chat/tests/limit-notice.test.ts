import type { ProviderQuota } from "@yaa/contracts/providers";
import { describe, expect, it } from "vitest";
import { limitNotice } from "../composing.ts";

const providers: ProviderQuota[] = [
	{
		state: "read",
		provider: "claude",
		at: 0,
		quota: {
			windows: [
				{ name: "5-hour", used: 0.86, resetsAt: 42 * 60_000 },
				{ name: "Weekly", used: 0.5 },
				{ name: "Fable weekly", used: 1, models: ["Fable"] },
			],
		},
	},
	{
		state: "read",
		provider: "antigravity",
		at: 0,
		quota: {
			windows: [
				{
					name: "5-hour",
					group: "Gemini Models",
					used: 0.3,
					models: ["Gemini 4 Neon"],
				},
			],
		},
	},
	{ state: "failed", provider: "copilot", problem: "timed out" },
];

const notice = (provider: string, model?: string) =>
	limitNotice(providers, { provider, model }, 0);

describe("limitNotice", () => {
	it("warns of the tightest window of the chat's model from 80%", () => {
		expect(notice("claude", "Opus 5.5")).toMatchObject({
			level: "warning",
			text: "5-hour limit 86% used · resets in 42m",
		});
		expect(notice("claude", "Fable 5.2")).toMatchObject({
			level: "reached",
			text: "Fable weekly limit reached",
		});
	});

	it("says nothing below 80%, or for an agent it read no limits of", () => {
		expect(notice("antigravity", "Gemini 4 Neon")).toBeUndefined();
		expect(notice("copilot")).toBeUndefined();
		expect(notice("cursor")).toBeUndefined();
	});

	it("tells each window apart from its next turn", () => {
		const first = notice("claude", "Opus 5.5")?.key;
		const next = limitNotice(
			[
				{
					state: "read",
					provider: "claude",
					at: 0,
					quota: { windows: [{ name: "5-hour", used: 0.9, resetsAt: 1 }] },
				},
			],
			{ provider: "claude", model: undefined },
			0,
		)?.key;
		expect(first).toBeDefined();
		expect(next).not.toBe(first);
	});
});
