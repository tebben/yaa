import { describe, expect, it } from "vitest";
import { activeChatOf } from "../active-chat.ts";

const config = (value: string) => ({
	type: "config" as const,
	options: [
		{ id: "mode", name: "Mode", category: "mode", value: "default" },
		{
			id: "model",
			name: "Model",
			category: "model",
			value,
			choices: [
				{ value: "opus", label: "Opus", description: "Most capable" },
				{ value: "haiku", label: "Haiku" },
			],
		},
	],
});

describe("the active chat", () => {
	it("gives its agent and the model it uses last, with the choices", () => {
		const news = [
			{ sessionId: "a", provider: "copilot", events: [] },
			{
				sessionId: "b",
				provider: "claude",
				events: [config("opus"), config("haiku")],
			},
		];
		expect(activeChatOf(news, "b")).toEqual({
			provider: "claude",
			model: {
				configId: "model",
				value: "haiku",
				choices: [
					{ value: "opus", label: "Opus" },
					{ value: "haiku", label: "Haiku" },
				],
			},
		});
		expect(activeChatOf(news, "a")).toEqual({
			provider: "copilot",
			model: undefined,
		});
		expect(activeChatOf(news, undefined)).toBeUndefined();
	});
});
