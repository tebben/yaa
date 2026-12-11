import { createLogger } from "@yaa/contracts/log";
import type { Quota } from "@yaa/contracts/providers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQuotas, QUOTA_FRESH_MS } from "../usage.ts";

const quota = (used: number, resetsAt?: number): Quota => ({
	windows: [
		{ name: "5-hour", used, ...(resetsAt === undefined ? {} : { resetsAt }) },
	],
});

// Quotas over a scripted reader: each provider answers what `answers` holds
// for it when asked, counting the reads.
const setup = (answers: Record<string, () => Promise<Quota | null>>) => {
	const reads: string[] = [];
	const changed = vi.fn();
	const quotas = createQuotas({
		providers: () => Object.keys(answers),
		read: (provider, host) => {
			reads.push(`${provider}@${host ?? "here"}`);
			const answer = answers[provider];
			if (answer === undefined) throw new Error(`no ${provider}`);
			return answer();
		},
		changed,
		log: createLogger(() => undefined, "core"),
		now: () => Date.now(),
	});
	return { quotas, reads, changed };
};

describe("quotas", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(0);
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("reads each machine's limits once, and leaves out agents not on a subscription", async () => {
		const { quotas, reads } = setup({
			claude: async () => quota(0.4),
			copilot: async () => null,
		});
		const read = await quotas.read(undefined, false);
		expect(read).toEqual([
			{ state: "read", provider: "claude", quota: quota(0.4), at: 0 },
		]);
		await quotas.read(undefined, false);
		await quotas.read("devbox", false);
		expect(reads).toEqual([
			"claude@here",
			"copilot@here",
			"claude@devbox",
			"copilot@devbox",
		]);
	});

	it("says why it could not read", async () => {
		const { quotas } = setup({
			claude: async () => {
				throw new Error("claude timed out");
			},
		});
		expect(await quotas.read(undefined, false)).toEqual([
			{ state: "failed", provider: "claude", problem: "claude timed out" },
		]);
	});

	it("answers stale limits at once and reads them again after, and refresh waits", async () => {
		const later = Promise.withResolvers<Quota>();
		const answers = [Promise.resolve(quota(0.1)), later.promise];
		const { quotas, reads, changed } = setup({
			claude: () => answers.shift() ?? Promise.resolve(quota(0.3)),
		});
		await quotas.read(undefined, false);
		vi.setSystemTime(QUOTA_FRESH_MS);
		const stale = await quotas.read(undefined, false);
		expect(stale[0]).toMatchObject({ quota: quota(0.1) });
		later.resolve(quota(0.2));
		await vi.runAllTimersAsync();
		expect(changed).toHaveBeenCalledTimes(2);
		const fresh = await quotas.read(undefined, true);
		expect(fresh[0]).toMatchObject({ quota: quota(0.3) });
		expect(reads).toHaveLength(3);
	});

	it("reads again as a window starts over, but not for one that already had", async () => {
		const answers = [quota(1, 1_000), quota(0, -5)];
		const { quotas, reads } = setup({
			claude: async () => answers.shift() ?? quota(0),
		});
		await quotas.read(undefined, false);
		await vi.advanceTimersByTimeAsync(1_000);
		expect(reads).toHaveLength(2);
		await quotas.read(undefined, false);
		await vi.advanceTimersByTimeAsync(10_000);
		expect(reads).toHaveLength(2);
	});

	it("reads after a turn at most once a minute, and not limits no one asked for", async () => {
		const { quotas, reads } = setup({ claude: async () => quota(0.5) });
		quotas.turnEnded("claude", undefined);
		expect(reads).toEqual([]);
		await quotas.read(undefined, false);
		vi.setSystemTime(10_000);
		quotas.turnEnded("claude", undefined);
		quotas.turnEnded("claude", undefined);
		await vi.advanceTimersByTimeAsync(QUOTA_FRESH_MS - 10_001);
		expect(reads).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(reads).toHaveLength(2);
	});
});
