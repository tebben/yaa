import { createJiraClient } from "@yaa/plugin-jira/main";
import { afterEach, describe, expect, it, vi } from "vitest";

const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const setupJira = () => {
	const store = new Map<string, unknown>();
	const secretStore = new Map<string, string>();
	return createJiraClient({
		secrets: {
			status: async () => ({ available: true, backend: "gnome_libsecret" }),
			get: async (key) => secretStore.get(key),
			set: async (key, value) => {
				secretStore.set(key, value);
			},
			delete: async (key) => {
				secretStore.delete(key);
			},
		},
		storage: {
			get: async (key) => store.get(key),
			set: async (key, value) => {
				if (value === undefined) store.delete(key);
				else store.set(key, value);
			},
		},
	});
};

describe("Jira scoped API token gateway fallback", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("falls back to api.atlassian.com/ex/jira/<cloudId> when the site rejects a scoped token", async () => {
		const calls: string[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: string | URL) => {
				const url = String(input);
				calls.push(url);
				if (url === "https://sogelink.atlassian.net/rest/api/3/myself") {
					return jsonResponse(
						{
							message: "Client must be authenticated to access this resource.",
						},
						401,
					);
				}
				if (url === "https://sogelink.atlassian.net/_edge/tenant_info") {
					return jsonResponse({ cloudId: "cloud-123" });
				}
				if (
					url ===
					"https://api.atlassian.com/ex/jira/cloud-123/rest/api/3/myself"
				) {
					return jsonResponse({
						accountId: "acc-1",
						displayName: "Teebs",
						emailAddress: "teebs@example.com",
					});
				}
				if (
					url ===
					"https://api.atlassian.com/ex/jira/cloud-123/rest/api/3/issue/APP-42?expand=transitions"
				) {
					return jsonResponse({
						id: "10042",
						key: "APP-42",
						fields: {
							summary: "Fix keyring",
							status: {
								name: "In Progress",
								statusCategory: { key: "indeterminate" },
							},
						},
					});
				}
				throw new Error(`Unexpected fetch URL: ${url}`);
			}),
		);

		const jira = setupJira();
		const status = await jira.signIn({
			siteUrl: "https://sogelink.atlassian.net",
			email: "teebs@example.com",
			token: "scoped-token",
		});
		expect(status).toEqual({
			state: "connected",
			account: "Teebs (sogelink.atlassian.net)",
			details: {
				Site: "https://sogelink.atlassian.net",
				Email: "teebs@example.com",
			},
		});

		const result = await jira.handlers["issues.get"]({ key: "APP-42" });
		expect(result.issue.key).toBe("APP-42");
		expect(result.issue.url).toBe(
			"https://sogelink.atlassian.net/browse/APP-42",
		);
		expect(calls).toEqual([
			"https://sogelink.atlassian.net/rest/api/3/myself",
			"https://sogelink.atlassian.net/_edge/tenant_info",
			"https://api.atlassian.com/ex/jira/cloud-123/rest/api/3/myself",
			"https://api.atlassian.com/ex/jira/cloud-123/rest/api/3/issue/APP-42?expand=transitions",
		]);
	});

	it("includes the underlying cause when fetch fails", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new TypeError("fetch failed", {
					cause: new Error("getaddrinfo ENOTFOUND sogelink.alassian.net"),
				});
			}),
		);

		const jira = setupJira();
		await expect(
			jira.signIn({
				siteUrl: "https://sogelink.alassian.net",
				email: "teebs@example.com",
				token: "token",
			}),
		).rejects.toThrow(
			"Could not reach https://sogelink.alassian.net: fetch failed (getaddrinfo ENOTFOUND sogelink.alassian.net)",
		);
	});
});
