import { describe, expect, it } from "vitest";
import {
	channelThread,
	htmlText,
	mailThread,
	needsAdminConsent,
	parseTeamChannel,
	rootMessage,
	teamChannelId,
	threadsAfter,
} from "../graph.ts";

const post = (
	id: string,
	created: string,
	extra: Record<string, unknown> = {},
) => ({
	id,
	messageType: "message",
	createdDateTime: created,
	lastModifiedDateTime: created,
	from: { user: { displayName: "Ann" } },
	body: { contentType: "html", content: `<p>${id}</p>` },
	...extra,
});

describe("htmlText", () => {
	it("keeps paragraphs and reads entities", () => {
		expect(
			htmlText(
				"<div><p>Deploy on <b>Tuesday</b>&nbsp;&amp; not Friday</p><p>ok&#33;</p></div>",
			),
		).toBe("Deploy on Tuesday & not Friday\nok!");
	});
});

describe("channelThread", () => {
	it("reads a post and its replies, changed at the last edit", () => {
		const thread = channelThread(
			rootMessage.parse(
				post("root", "2026-12-10T09:00:00Z", {
					subject: "Deploys",
					replies: [
						post("r1", "2026-12-10T10:00:00Z", {
							lastModifiedDateTime: "2026-12-11T08:00:00Z",
						}),
						post("gone", "2026-12-10T11:00:00Z", {
							deletedDateTime: "2026-12-10T12:00:00Z",
						}),
					],
				}),
			),
		);
		expect(thread?.subject).toBe("Deploys");
		expect(thread?.messages.map(({ id }) => id)).toEqual(["root", "r1"]);
		expect(thread?.messages[0]?.text).toBe("root");
		expect(thread?.changedAt).toBe(Date.parse("2026-12-11T08:00:00Z"));
	});

	it("leaves out system events", () => {
		expect(
			channelThread(
				rootMessage.parse(
					post("e", "2026-12-10T09:00:00Z", {
						messageType: "systemEventMessage",
					}),
				),
			),
		).toBeNull();
	});
});

describe("threadsAfter", () => {
	const thread = (id: string, changedAt: number) => ({
		id,
		subject: null,
		messages: [{ id, author: "Ann", text: id, sentAt: changedAt }],
		changedAt,
	});
	it("gives the oldest changes after the cursor first", () => {
		const page = threadsAfter(
			[thread("c", 30), thread("b", 20), thread("a", 10)],
			"10",
			1,
		);
		expect(page.threads.map(({ id }) => id)).toEqual(["b"]);
		expect(page.cursor).toBe("20");
		expect(page.more).toBe(true);
	});
});

describe("mailThread", () => {
	it("reads a mail as a thread of one", () => {
		const thread = mailThread({
			id: "m1",
			subject: "Quota",
			receivedDateTime: "2026-12-10T09:00:00Z",
			from: { emailAddress: { name: "Cloud team" } },
			body: { contentType: "text", content: " Clean up please " },
		});
		expect(thread.messages[0]).toMatchObject({
			author: "Cloud team",
			text: "Clean up please",
		});
	});
});

describe("needsAdminConsent", () => {
	it("knows Microsoft's consent errors", () => {
		expect(
			needsAdminConsent(
				"AADSTS65001: The user or administrator has not consented",
			),
		).toBe(true);
		expect(needsAdminConsent("AADSTS70000: something else")).toBe(false);
	});
});

describe("team channel ids", () => {
	it("round-trips a channel id with colons", () => {
		const id = teamChannelId("t1", "19:abc@thread.tacv2");
		expect(parseTeamChannel(id)).toEqual({
			team: "t1",
			channel: "19:abc@thread.tacv2",
		});
	});
});
