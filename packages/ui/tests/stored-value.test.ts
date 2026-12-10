import { describe, expect, it } from "vitest";
import { createStoredValue } from "../index.ts";

const storage = (held: Record<string, unknown>) => {
	const writes: [string, unknown][] = [];
	let release = () => {};
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	return {
		writes,
		release,
		get: async (key: string) => {
			await gate;
			return held[key];
		},
		set: async (key: string, value: unknown) => {
			writes.push([key, value]);
		},
	};
};

const tree = (held: ReturnType<typeof storage>, failed = () => {}) =>
	createStoredValue(held, "tree", {
		initial: false,
		parse: (stored) => (typeof stored === "boolean" ? stored : undefined),
		failed,
	});

describe("a stored value", () => {
	it("takes what is stored once read, when it fits", async () => {
		const held = storage({ tree: true });
		const value = tree(held);
		expect(value.value).toBe(false);
		held.release();
		await value.read;
		expect(value.value).toBe(true);
	});

	it("keeps its initial value for a stored one that does not fit", async () => {
		const held = storage({ tree: "yes" });
		const value = tree(held);
		held.release();
		await value.read;
		expect(value.value).toBe(false);
	});

	it("keeps the user's choice over a late read, and writes each one", async () => {
		const held = storage({ tree: false });
		const value = tree(held);
		value.value = true;
		held.release();
		await value.read;
		expect(value.value).toBe(true);
		expect(held.writes).toEqual([["tree", true]]);
	});

	it("is stored as format gives it", async () => {
		const held = storage({ open: ["a", "b"] });
		const open = createStoredValue(held, "open", {
			initial: new Set<string>(),
			parse: (stored) =>
				Array.isArray(stored) ? new Set(stored.map(String)) : undefined,
			format: (value) => (value.size === 0 ? undefined : [...value]),
			failed: () => {},
		});
		held.release();
		await open.read;
		expect([...open.value]).toEqual(["a", "b"]);
		open.value = new Set();
		expect(held.writes).toEqual([["open", undefined]]);
	});

	it("reports a failed read", async () => {
		const failures: unknown[] = [];
		const value = createStoredValue(
			{
				get: () => Promise.reject(new Error("gone")),
				set: async () => {},
			},
			"tree",
			{
				initial: false,
				parse: () => true,
				failed: (error) => failures.push(error),
			},
		);
		await value.read;
		expect(failures).toHaveLength(1);
		expect(value.value).toBe(false);
	});
});
