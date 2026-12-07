import {
	ended,
	type Failure,
	failed,
	RECENT_FAILURES,
	shown,
} from "@yaa/web/failure-list";
import { describe, expect, it } from "vitest";

const fail = (
	list: readonly Failure[],
	key: string,
	at: number,
	message = `${key} failed`,
) => failed(list, { key, message, lasting: false }, at);

describe("failure list", () => {
	it("counts up a failure that fails again while it shows, with the latest message", () => {
		let list = fail([], "finish", 1);
		list = fail(list, "open", 2);
		list = fail(list, "finish", 3, "still cannot finish");
		expect(
			list.map(({ key, count, message }) => [key, count, message]),
		).toEqual([
			["finish", 2, "still cannot finish"],
			["open", 1, "open failed"],
		]);
		expect(shown(list)).toEqual({ failure: list[0], others: 1 });
	});

	it("starts over once the failure stopped showing, and keeps the old one", () => {
		let list = fail([], "finish", 1);
		list = ended(list, "finish", "expired");
		list = fail(list, "finish", 2);
		expect(list.map(({ count, state }) => [count, state])).toEqual([
			[1, "showing"],
			[1, "expired"],
		]);
	});

	it("puts away only the showing failure with the key", () => {
		let list = fail([], "finish", 1);
		list = ended(list, "finish", "dismissed");
		list = fail(list, "open", 2);
		const cleared = ended(list, "finish", "cleared");
		expect(cleared).toBe(list);
		expect(shown(ended(list, "open", "cleared"))).toBeUndefined();
	});

	it("shows the newest failure still showing", () => {
		let list = fail([], "a", 1);
		list = fail(list, "b", 2);
		list = ended(list, "b", "dismissed");
		expect(shown(list)?.failure.key).toBe("a");
		expect(shown(list)?.others).toBe(0);
	});

	it("keeps the most recent ones", () => {
		let list: readonly Failure[] = [];
		for (let at = 0; at < RECENT_FAILURES + 5; at += 1) {
			list = fail(list, `k${at}`, at);
		}
		expect(list).toHaveLength(RECENT_FAILURES);
		expect(list[0]?.key).toBe(`k${RECENT_FAILURES + 4}`);
	});
});
