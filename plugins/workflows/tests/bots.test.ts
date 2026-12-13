import type { BotView } from "@yaa/contracts/bots";
import { describe, expect, it } from "vitest";
import {
	blankBot,
	botChanged,
	botInputOf,
	botProblem,
	botStatus,
	channelGroups,
} from "../bots.ts";

const bot = (over: Partial<BotView> = {}): BotView => ({
	...blankBot("p1"),
	id: "b1",
	name: "Deploy bot",
	space: "bot:b1",
	granted: [],
	repliesAsk: false,
	listening: [],
	...over,
});

describe("botStatus", () => {
	it("says how a bot listens", () => {
		expect(botStatus(bot()).label).toBe("Off");
		expect(botStatus(bot({ enabled: true })).tone).toBe("error");
		expect(
			botStatus(
				bot({
					enabled: true,
					channels: [{ connector: "c", channel: "a", name: "A" }],
				}),
			).label,
		).toBe("Listening on 1 channel");
	});
});

describe("botProblem", () => {
	it("asks for what is missing", () => {
		expect(botProblem(blankBot("p1"))).toBe("Give it a name");
		expect(
			botProblem({
				...blankBot("p1"),
				name: "Bot",
				workflow: { scope: "project", id: "w" },
				model: { provider: "claude", model: "sonnet" },
			}),
		).toBeNull();
	});
});

describe("channelGroups", () => {
	it("keeps a chosen channel the connector no longer lists", () => {
		const [group] = channelGroups(
			[{ connector: "c", title: "C", channels: [], problem: "Signed out" }],
			[{ connector: "c", channel: "a", name: "Team › A" }],
		);
		expect(group?.channels.map(({ name, listed }) => [name, listed])).toEqual([
			["Team › A", false],
		]);
	});
});

describe("botChanged", () => {
	it("tells an edited draft from the saved bot", () => {
		const saved = bot();
		expect(botChanged(botInputOf(saved), saved)).toBe(false);
		expect(botChanged({ ...botInputOf(saved), enabled: true }, saved)).toBe(
			true,
		);
		const reordered = {
			...botInputOf(saved),
			model: { model: "", provider: "" },
		};
		expect(botChanged(reordered, saved)).toBe(false);
	});
});
