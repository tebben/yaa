import { createClient } from "@yaa/contracts/client";
import type { ConnectorCallResult } from "@yaa/contracts/connectors";
import {
	pluginCoreProtocol,
	pluginHostChannels,
	pluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import { createPortPair } from "@yaa/contracts/port-pair";
import { createServer } from "@yaa/contracts/server";
import { startPluginHost } from "@yaa/plugin-host/start";
import { describe, expect, it, vi } from "vitest";

describe("plugin host", () => {
	it("activates again after a failed activation, from a clean start", async () => {
		const [hostEnd, coreEnd] = createPortPair();
		startPluginHost(hostEnd);
		const { host, core } = pluginHostChannels(coreEnd);
		const client = createClient(pluginHostProtocol);
		client.attach(host);
		createServer(
			pluginCoreProtocol,
			{
				"secrets.status": () => ({ available: false, backend: "none" }),
				"secrets.get": () => ({ value: null }),
				"secrets.set": () => ({}),
				"secrets.delete": () => ({}),
				"storage.get": () => ({ value: null }),
				"storage.set": () => ({}),
				"connector.call": (): ConnectorCallResult => ({
					ok: false,
					kind: "error",
					message: "unconfigured",
				}),
			},
			{ onError: vi.fn() },
		).connect(core);

		const activate = () =>
			client.request("plugin.activate", {
				id: "flaky",
				main: new URL("./fixtures/second-time.ts", import.meta.url).pathname,
				commands: ["flaky.run"],
				providers: [],
				connectors: [],
			});

		await expect(activate()).rejects.toThrow("Not yet");
		await expect(activate()).resolves.toEqual({});
		await expect(
			client.request("command.run", { command: "flaky.run" }),
		).resolves.toEqual({});
	});

	it("registers connectors, propagates ConnectorError and forwards secrets/storage to core", async () => {
		const [hostEnd, coreEnd] = createPortPair();
		startPluginHost(hostEnd);
		const { host, core } = pluginHostChannels(coreEnd);
		const client = createClient(pluginHostProtocol);
		client.attach(host);

		const secrets = new Map<string, string>();
		const storage = new Map<string, string>();
		createServer(
			pluginCoreProtocol,
			{
				"secrets.status": () => ({
					available: true,
					backend: "gnome_libsecret",
				}),
				"secrets.get": ({ plugin, key }) => ({
					value: secrets.get(`${plugin}:${key}`) ?? null,
				}),
				"secrets.set": ({ plugin, key, value }) => {
					secrets.set(`${plugin}:${key}`, value);
					return {};
				},
				"secrets.delete": ({ plugin, key }) => {
					secrets.delete(`${plugin}:${key}`);
					return {};
				},
				"storage.get": ({ plugin, key }) => ({
					value: storage.get(`${plugin}:${key}`) ?? null,
				}),
				"storage.set": ({ plugin, key, value }) => {
					if (value === null) storage.delete(`${plugin}:${key}`);
					else storage.set(`${plugin}:${key}`, value);
					return {};
				},
				"connector.call": async ({ connector, method, params }) =>
					client.request("connector.call", { connector, method, params }),
			},
			{ onError: vi.fn() },
		).connect(core);

		await client.request("plugin.activate", {
			id: "conn",
			main: new URL("./fixtures/connector-plugin.ts", import.meta.url).pathname,
			commands: ["conn.read"],
			providers: [],
			connectors: ["conn"],
		});

		expect(
			await client.request("connector.status", { connector: "conn" }),
		).toEqual({
			state: "signed-out",
			version: "1.0.0",
			how: "Enter token",
		});

		expect(
			await client.request("connector.signIn", {
				connector: "conn",
				values: { token: "abc" },
			}),
		).toEqual({
			state: "connected",
			version: "1.0.0",
			account: "alice",
		});

		expect(secrets.get("conn:token")).toBe("abc");
		expect(storage.get("conn:account")).toBe('"alice"');

		await expect(
			client.request("command.run", { command: "conn.read" }),
		).resolves.toEqual({});

		expect(
			await client.request("connector.call", {
				connector: "conn",
				method: "conn.echo",
				params: { text: "limit" },
			}),
		).toEqual({
			ok: false,
			kind: "rate-limit",
			message: "Slow down",
			retryAfterMs: 5000,
		});

		expect(
			await client.request("connector.signOut", { connector: "conn" }),
		).toEqual({
			state: "signed-out",
			version: "1.0.0",
			how: "Enter token",
		});
		expect(secrets.get("conn:token")).toBeUndefined();
	});
});
