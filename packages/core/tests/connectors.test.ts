import type { ConnectorCallResult } from "@yaa/contracts/connectors";
import { createLogger } from "@yaa/contracts/log";
import { ProtocolError } from "@yaa/contracts/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type CacheChangedEvent,
	createConnectorCache,
	createRequestSync,
	DEFAULT_RATE_LIMIT_MS,
	FAST_POLL_MS,
	HOT_MS,
	hasRunningChecks,
	listBehind,
	MAX_BACKOFF_MS,
	matchSourceControlConnector,
	NORMAL_POLL_MS,
	nextPollDelay,
	parseRemoteUrl,
	SLOW_POLL_MS,
} from "../connectors.ts";

describe("parseRemoteUrl and matchSourceControlConnector", () => {
	it("parses HTTPS, SSH SCP, ssh:// and nested GitLab groups, and skips local paths", () => {
		expect(parseRemoteUrl("https://github.com/tebben/yaa.git")).toEqual({
			host: "github.com",
			owner: "tebben",
			name: "yaa",
			fullPath: "tebben/yaa",
			remoteUrl: "https://github.com/tebben/yaa.git",
		});
		expect(parseRemoteUrl("git@github.com:tebben/yaa.git")).toEqual({
			host: "github.com",
			owner: "tebben",
			name: "yaa",
			fullPath: "tebben/yaa",
			remoteUrl: "git@github.com:tebben/yaa.git",
		});
		expect(
			parseRemoteUrl("ssh://git@gitlab.example.com:2222/org/team/app.git"),
		).toEqual({
			host: "gitlab.example.com",
			owner: "org/team",
			name: "app",
			fullPath: "org/team/app",
			remoteUrl: "ssh://git@gitlab.example.com:2222/org/team/app.git",
		});
		expect(
			parseRemoteUrl("git@git.corp.local:platform/sub/service.git"),
		).toEqual({
			host: "git.corp.local",
			owner: "platform/sub",
			name: "service",
			fullPath: "platform/sub/service",
			remoteUrl: "git@git.corp.local:platform/sub/service.git",
		});
		expect(parseRemoteUrl("/home/user/demo/origin.git")).toBeUndefined();
		expect(parseRemoteUrl("file:///tmp/origin.git")).toBeUndefined();
	});

	it("matches GitHub, GitLab and custom self-hosted hosts from auth status", () => {
		const gh = parseRemoteUrl("https://github.com/org/repo");
		const selfGitLab = parseRemoteUrl(
			"https://gitlab.internal.net/team/sub/repo.git",
		);
		const unknown = parseRemoteUrl("https://bitbucket.org/team/repo.git");
		const knownHosts = {
			github: ["ghe.internal.net"],
			gitlab: ["gitlab.internal.net"],
		};
		expect(gh && matchSourceControlConnector(gh, knownHosts)).toBe("github");
		expect(
			selfGitLab && matchSourceControlConnector(selfGitLab, knownHosts),
		).toBe("gitlab");
		expect(
			unknown && matchSourceControlConnector(unknown, knownHosts),
		).toBeUndefined();
	});
});

describe("poll policy", () => {
	it("chooses fast, normal and slow cadence, exponential backoff and rate-limit waits", () => {
		const running = {
			request: { checks: [{ status: "running" }, { status: "passed" }] },
		};
		const settled = { request: { checks: [{ status: "passed" }] } };
		expect(hasRunningChecks(running)).toBe(true);
		expect(hasRunningChecks(settled)).toBe(false);

		expect(
			nextPollDelay({
				priority: "active",
				data: running,
				consecutiveErrors: 0,
				now: 1000,
			}),
		).toBe(FAST_POLL_MS);
		expect(
			nextPollDelay({
				priority: "active",
				data: settled,
				consecutiveErrors: 0,
				now: 1000,
			}),
		).toBe(NORMAL_POLL_MS);
		expect(
			nextPollDelay({
				priority: "background",
				data: running,
				consecutiveErrors: 0,
				now: 1000,
			}),
		).toBe(SLOW_POLL_MS);

		expect(
			nextPollDelay({
				priority: "active",
				data: running,
				consecutiveErrors: 1,
				errorKind: "error",
				now: 1000,
			}),
		).toBe(FAST_POLL_MS * 2);
		expect(
			nextPollDelay({
				priority: "active",
				data: running,
				consecutiveErrors: 10,
				errorKind: "error",
				now: 1000,
			}),
		).toBe(MAX_BACKOFF_MS);
		expect(
			nextPollDelay({
				priority: "active",
				data: running,
				consecutiveErrors: 1,
				errorKind: "auth",
				now: 1000,
			}),
		).toBe(MAX_BACKOFF_MS);
		expect(
			nextPollDelay({
				priority: "active",
				data: running,
				consecutiveErrors: 1,
				errorKind: "rate-limit",
				rateLimitedUntil: 121_000,
				now: 1000,
			}),
		).toBe(120_000);
	});

	it("polls fast for a while after a change, whatever the priority", () => {
		const settled = { request: { checks: [{ status: "passed" }] } };
		const at = (now: number) =>
			nextPollDelay({
				priority: "background",
				data: settled,
				consecutiveErrors: 0,
				hotUntil: 1000 + HOT_MS,
				now,
			});
		expect(at(1000)).toBe(FAST_POLL_MS);
		expect(at(1000 + HOT_MS)).toBe(SLOW_POLL_MS);
	});
});

describe("request sync", () => {
	const request = (
		number: number,
		state: "open" | "merged",
		check: "running" | "passed" = "passed",
	) => ({
		number,
		title: `Request ${number}`,
		description: "",
		state,
		url: "",
		author: "a",
		sourceBranch: "feat",
		targetBranch: "main",
		fetchRef: `pull/${number}/head`,
		headSha: "abc",
		reviewState: "none",
		mergeability: "mergeable",
		canMerge: true,
		checks: [{ id: "lint", name: "lint", status: check, hasLog: false }],
		createdAt: number,
		updatedAt: number,
	});
	const list = (...requests: ReturnType<typeof request>[]) => ({ requests });

	it("says when the list lags behind a branch's request", () => {
		expect(
			listBehind(list(request(7, "open")), { request: request(7, "open") }),
		).toBe(false);
		expect(
			listBehind(list(request(7, "open")), { request: request(7, "merged") }),
		).toBe(true);
		expect(
			listBehind(list(request(7, "open", "running")), {
				request: request(7, "open", "passed"),
			}),
		).toBe(true);
		expect(listBehind(list(), { request: request(7, "open") })).toBe(true);
		expect(listBehind(undefined, { request: request(7, "open") })).toBe(false);
		expect(listBehind(list(), { request: null })).toBe(false);
	});

	it("reads the list again once per change of the branch's request", () => {
		const invalidate = vi.fn();
		const sync = createRequestSync({
			snapshot: () => ({ data: list() }),
			invalidate,
		});
		const event = (state: "open" | "merged") => ({
			connector: "github",
			repository: "o/r",
			resource: "request/feat",
			snapshot: { data: { request: request(7, state) } },
		});
		sync(event("open"));
		sync(event("open"));
		sync({ ...event("merged"), resource: "requests" });
		expect(invalidate).toHaveBeenCalledTimes(1);
		sync(event("merged"));
		expect(invalidate).toHaveBeenCalledTimes(2);
		expect(invalidate).toHaveBeenLastCalledWith({
			connector: "github",
			repository: "o/r",
			resource: "requests",
		});
	});
});

describe("createConnectorCache", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("deduplicates concurrent watchers, stops timers on unwatch and adapts cadence to checks", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(100_000);

		let calls = 0;
		let running = true;
		const events: CacheChangedEvent[] = [];
		const cache = createConnectorCache({
			async fetch(): Promise<ConnectorCallResult> {
				calls += 1;
				return {
					ok: true,
					result: {
						request: {
							checks: [{ status: running ? "running" : "passed" }],
						},
					},
				};
			},
			onChange: (event) => events.push(event),
			log: createLogger(() => undefined, "core"),
		});

		const first = cache.watch({
			connector: "github",
			repository: "owner/repo",
			resource: "pr:12",
			method: "sc.getRequest",
			params: { number: 12 },
			priority: "active",
		});
		const second = cache.watch({
			connector: "github",
			repository: "owner/repo",
			resource: "pr:12",
			method: "sc.getRequest",
			params: { number: 12 },
			priority: "active",
		});
		expect(first.snapshot.status).toBe("loading");
		expect(second.snapshot.status).toBe("loading");

		await vi.advanceTimersByTimeAsync(0);
		expect(calls).toBe(1);
		expect(events.at(-1)?.snapshot.status).toBe("ready");

		// Running checks poll on FAST_POLL_MS.
		running = false;
		await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
		expect(calls).toBe(2);

		// Once checks settle, it slows to NORMAL_POLL_MS.
		await vi.advanceTimersByTimeAsync(FAST_POLL_MS);
		expect(calls).toBe(2);
		await vi.advanceTimersByTimeAsync(NORMAL_POLL_MS - FAST_POLL_MS);
		expect(calls).toBe(3);

		// Dropping one watcher keeps polling; dropping the last stops all timers.
		cache.unwatch(first.subscriptionId);
		await vi.advanceTimersByTimeAsync(NORMAL_POLL_MS);
		expect(calls).toBe(4);
		cache.unwatch(second.subscriptionId);
		expect(cache.snapshot("github", "owner/repo", "pr:12").status).toBe(
			"ready",
		);
		await vi.advanceTimersByTimeAsync(NORMAL_POLL_MS * 2);
		expect(calls).toBe(4);
		// What nobody watches is forgotten once it has gone stale.
		expect(cache.snapshot("github", "owner/repo", "pr:12").status).toBe("idle");
	});

	it("backs off on errors, shares rate-limit pauses across repository entries and cleans up on caller close", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(100_000);

		const onCloseListeners: (() => void)[] = [];
		const fetch = vi.fn(
			async (
				_connector: string,
				method: string,
			): Promise<ConnectorCallResult> => {
				if (method === "fail") {
					return { ok: false, kind: "error", message: "boom" };
				}
				return {
					ok: false,
					kind: "rate-limit",
					message: "429",
					retryAfterMs: 45_000,
				};
			},
		);
		const events: CacheChangedEvent[] = [];
		const cache = createConnectorCache({
			fetch,
			onChange: (event) => events.push(event),
			log: createLogger(() => undefined, "core"),
		});

		const failing = cache.watch(
			{
				connector: "github",
				repository: "owner/repo",
				resource: "list",
				method: "fail",
				params: {},
				priority: "active",
			},
			{
				onClose: (listener) => {
					onCloseListeners.push(listener);
					return () => {};
				},
			},
		);
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);

		// Normal error backs off to NORMAL_POLL_MS * 2.
		await vi.advanceTimersByTimeAsync(NORMAL_POLL_MS);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(NORMAL_POLL_MS);
		expect(fetch).toHaveBeenCalledTimes(2);

		// A rate-limit on another resource of the same connector+repo pauses both.
		cache.watch({
			connector: "github",
			repository: "owner/repo",
			resource: "pr:9",
			method: "limit",
			params: {},
			priority: "active",
		});
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(3);
		expect(
			events.filter((e) => e.resource === "list").at(-1)?.snapshot
				.rateLimitedUntil,
		).toBe(100_000 + NORMAL_POLL_MS * 2 + 45_000);

		// While within the rate-limit window, invalidate does not hit the network.
		cache.invalidate({ connector: "github", repository: "owner/repo" });
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(3);

		// Once caller closes, its watcher is removed; closing remaining stops polling.
		for (const listener of onCloseListeners) listener();
		expect(DEFAULT_RATE_LIMIT_MS).toBe(60_000);
		cache.unwatch(failing.subscriptionId);
		cache.shutdown();
	});

	it("asks again when the plugin host goes before it answers", async () => {
		let calls = 0;
		const events: CacheChangedEvent[] = [];
		const cache = createConnectorCache({
			async fetch(): Promise<ConnectorCallResult> {
				calls += 1;
				if (calls === 1) {
					throw new ProtocolError("connection_lost", "The host restarted");
				}
				return { ok: true, result: { requests: [] } };
			},
			onChange: (event) => events.push(event),
			log: createLogger(() => undefined, "core"),
		});
		const watched = cache.watch({
			connector: "github",
			repository: "owner/repo",
			resource: "requests",
			method: "sc.listRequests",
			params: {},
			priority: "active",
		});
		await vi.waitFor(() => expect(events).toHaveLength(1));
		expect(calls).toBe(2);
		expect(events[0]?.snapshot.status).toBe("ready");
		cache.unwatch(watched.subscriptionId);
		cache.shutdown();
	});
});
