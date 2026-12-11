import type { WorktreeQuota } from "@yaa/contracts/usage-protocol";
import { describe, expect, it } from "vitest";
import { limitCards, limitChip } from "../limits.ts";

const now = 0;
const hour = 3_600_000;
const titles: Record<string, string> = {
	claude: "Claude Code",
	antigravity: "Antigravity",
	copilot: "Copilot CLI",
};
const title = (provider: string) => titles[provider] ?? provider;

const providers: WorktreeQuota["providers"] = [
	{
		state: "read",
		provider: "claude",
		at: 0,
		quota: {
			plan: "Max",
			windows: [
				{ name: "5-hour", used: 0.385, resetsAt: 2 * hour + 14 * 60_000 },
				{ name: "Weekly", used: 0.2 },
			],
			extra: 0.08,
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
					used: 0.28,
					models: ["Gemini 4 Neon"],
				},
				{
					name: "5-hour",
					group: "Claude and GPT models",
					used: 1,
					resetsAt: 40 * 60_000,
					models: ["Claude Sonnet 5.5"],
				},
			],
		},
	},
];

const chip = (chat: WorktreeQuota["chat"]) =>
	limitChip({ host: null, providers, chat }, title, now);

describe("limitChip", () => {
	it("follows the active chat's agent and model, not the tightest limit", () => {
		expect(chip({ provider: "claude", model: "Opus 5.5" })).toEqual({
			text: "Claude Code 38% · in 2h 14m",
			level: "normal",
		});
		expect(chip({ provider: "antigravity", model: "Gemini 4 Neon" })).toEqual({
			text: "Gemini Models 28%",
			level: "normal",
		});
		expect(
			chip({ provider: "antigravity", model: "Claude Sonnet 5.5" }),
		).toEqual({
			text: "Claude and GPT models limit · in 40m",
			level: "reached",
		});
	});

	it("has no figure without a chat, or for an agent with no limits", () => {
		expect(chip(null)).toBeUndefined();
		expect(chip({ provider: "copilot" })).toBeUndefined();
		expect(chip({ provider: "antigravity" })).toBeUndefined();
	});
});

describe("limitCards", () => {
	it("lists the agents with limits by group, marking the chat's", () => {
		const cards = limitCards(
			{ host: null, providers, chat: { provider: "antigravity" } },
			title,
			now,
		);
		expect(cards.map(({ title, chat }) => [title, chat])).toEqual([
			["Claude Code", false],
			["Antigravity", true],
		]);
		expect(cards[0]).toMatchObject({
			plan: "Max",
			extra: "Extra usage 8%",
			groups: [
				{
					name: undefined,
					rows: [
						{ name: "5-hour", percent: "38%", reset: "in 2h 14m" },
						{ name: "Weekly", percent: "20%", reset: "" },
					],
				},
			],
		});
		expect(cards[1]).toMatchObject({
			groups: [
				{ name: "Gemini Models", rows: [{ level: "normal" }] },
				{ name: "Claude and GPT models", rows: [{ level: "reached" }] },
			],
		});
	});

	it("puts the chat's agent first when it has no limits, and no other", () => {
		const cards = limitCards(
			{ host: null, providers, chat: { provider: "copilot" } },
			title,
			now,
		);
		expect(cards.map(({ title, state }) => [title, state])).toEqual([
			["Copilot CLI", "none"],
			["Claude Code", "read"],
			["Antigravity", "read"],
		]);
	});
});
