import { createLogger } from "@yaa/contracts/log";
import type { ProviderStatus } from "@yaa/contracts/providers";
import { describe, expect, it, vi } from "vitest";
import { createProviderStatuses } from "../agents.ts";

const ready: ProviderStatus = { state: "ready", version: "1.0" };
const signedOut: ProviderStatus = { state: "signed-out", version: "1.0" };

// A check that ends when the test says.
const deferred = () => {
	let resolve: (status: ProviderStatus) => void = () => undefined;
	let reject: (error: Error) => void = () => undefined;
	const promise = new Promise<ProviderStatus>((ok, fail) => {
		resolve = ok;
		reject = fail;
	});
	return { promise, resolve, reject };
};

// Statuses over a scripted checker: each check takes the next answer, and
// the checks are counted by provider and machine.
const setup = (providers: string[]) => {
	const checks: string[] = [];
	const pending: ReturnType<typeof deferred>[] = [];
	const changed = vi.fn();
	const statuses = createProviderStatuses({
		providers: () => providers,
		check: (provider, host) => {
			checks.push(`${provider}@${host ?? "local"}`);
			const next = deferred();
			pending.push(next);
			return next.promise;
		},
		changed,
		log: createLogger(() => undefined, "core"),
	});
	return { statuses, checks, pending, changed };
};

describe("provider statuses", () => {
	it("checks a provider once and answers what it found after", async () => {
		const { statuses, checks, pending } = setup(["claude"]);
		const first = statuses.status("claude", undefined);
		const second = statuses.status("claude", undefined);
		pending[0]?.resolve(ready);
		await expect(first).resolves.toEqual(ready);
		await expect(second).resolves.toEqual(ready);
		await expect(statuses.status("claude", undefined)).resolves.toEqual(ready);
		expect(checks).toEqual(["claude@local"]);
	});

	it("keeps each machine apart", async () => {
		const { statuses, checks, pending } = setup(["claude"]);
		const here = statuses.status("claude", undefined);
		const there = statuses.status("claude", "box");
		pending[0]?.resolve(ready);
		pending[1]?.resolve(signedOut);
		await expect(here).resolves.toEqual(ready);
		await expect(there).resolves.toEqual(signedOut);
		expect(checks).toEqual(["claude@local", "claude@box"]);
	});

	it("lists what is known without waiting, checking the rest", async () => {
		const { statuses, checks, pending } = setup(["claude", "copilot"]);
		expect(statuses.list(undefined)).toEqual([
			{ provider: "claude", checking: true },
			{ provider: "copilot", checking: true },
		]);
		pending[0]?.resolve(ready);
		await statuses.status("claude", undefined);
		expect(statuses.list(undefined)).toEqual([
			{ provider: "claude", status: ready, checking: false },
			{ provider: "copilot", checking: true },
		]);
		expect(checks).toEqual(["claude@local", "copilot@local"]);
	});

	it("keeps the last status while a new check runs", async () => {
		const { statuses, pending } = setup(["claude"]);
		const first = statuses.status("claude", undefined);
		pending[0]?.resolve(ready);
		await first;
		const again = statuses.check("claude", undefined);
		expect(statuses.list(undefined)).toEqual([
			{ provider: "claude", status: ready, checking: true },
		]);
		pending[1]?.resolve(signedOut);
		await expect(again).resolves.toEqual(signedOut);
		expect(statuses.list(undefined)).toEqual([
			{ provider: "claude", status: signedOut, checking: false },
		]);
	});

	it("takes the newest check's answer over an older one's", async () => {
		const { statuses, pending } = setup(["claude"]);
		const older = statuses.check("claude", undefined);
		const newer = statuses.check("claude", undefined);
		pending[1]?.resolve(signedOut);
		await newer;
		pending[0]?.resolve(ready);
		await older;
		await expect(statuses.status("claude", undefined)).resolves.toEqual(
			signedOut,
		);
	});

	it("keeps what was known when a check fails, and fails who waits", async () => {
		const { statuses, pending } = setup(["claude"]);
		const first = statuses.status("claude", undefined);
		pending[0]?.resolve(ready);
		await first;
		const again = statuses.check("claude", undefined);
		pending[1]?.reject(new Error("host gone"));
		await expect(again).rejects.toThrow("host gone");
		expect(statuses.list(undefined)).toEqual([
			{ provider: "claude", status: ready, checking: false },
		]);
	});

	it("says which machine changed", async () => {
		const { statuses, pending, changed } = setup(["claude"]);
		const there = statuses.status("claude", "box");
		expect(changed).toHaveBeenLastCalledWith("box");
		changed.mockClear();
		pending[0]?.resolve(ready);
		await there;
		expect(changed).toHaveBeenCalledWith("box");
	});

	it("checks a host anew when it connects, not while it stays so", () => {
		const { statuses, checks } = setup(["claude"]);
		statuses.hostChanged("box", true);
		statuses.hostChanged("box", true);
		statuses.hostChanged("box", false);
		statuses.hostChanged("box", true);
		expect(checks).toEqual(["claude@box", "claude@box"]);
	});

	it("checks every machine asked about when the plugins change", () => {
		const { statuses, checks } = setup(["claude"]);
		void statuses.status("claude", undefined);
		void statuses.status("claude", "box");
		checks.length = 0;
		statuses.refreshAll();
		expect(checks).toEqual(["claude@local", "claude@box"]);
	});
});
