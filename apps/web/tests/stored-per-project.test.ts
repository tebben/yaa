import { createStoredPerProject } from "@yaa/web/stored-per-project";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stored = (read: (project: string) => Promise<string>) => {
	const writes: [string, string][] = [];
	const failures: unknown[] = [];
	const store = createStoredPerProject<string>({
		read,
		write: async (project, value) => {
			writes.push([project, value]);
		},
		fail: (reason) => failures.push(reason),
	});
	return { store, writes, failures };
};

describe("a value stored per project", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("is read once, and again after a read that failed", async () => {
		const read = vi
			.fn<(project: string) => Promise<string>>()
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValue("saved");
		const { store } = stored(read);
		await expect(store.load("p")).rejects.toThrow("offline");
		expect(store.has("p")).toBe(false);
		await store.load("p");
		await store.load("p");
		expect(store.get("p")).toBe("saved");
		expect(read).toHaveBeenCalledTimes(2);
	});

	it("writes the latest change once changes settle", async () => {
		const { store, writes } = stored(async () => "first");
		await store.load("p");
		store.change("p", "a");
		store.change("p", "b");
		expect(store.get("p")).toBe("b");
		expect(writes).toEqual([]);
		await vi.runAllTimersAsync();
		expect(writes).toEqual([["p", "b"]]);
	});

	it("writes at once when asked, dropping the one to come", async () => {
		const { store, writes } = stored(async () => "first");
		await store.load("p");
		store.change("p", "a");
		store.change("p", "b", true);
		await vi.runAllTimersAsync();
		expect(writes).toEqual([["p", "b"]]);
	});

	it("does not write a value set here only", async () => {
		const { store, writes } = stored(async () => "first");
		await store.load("p");
		store.set("p", "shown");
		await vi.runAllTimersAsync();
		expect(store.get("p")).toBe("shown");
		expect(writes).toEqual([]);
	});

	it("forgets a project with the write still to come", async () => {
		const { store, writes } = stored(async () => "first");
		await store.load("p");
		store.change("p", "a");
		store.forget("p");
		await vi.runAllTimersAsync();
		expect(writes).toEqual([]);
		expect(store.projects()).toEqual([]);
		expect(store.has("p")).toBe(false);
	});
});
