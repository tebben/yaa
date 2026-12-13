import { createClient } from "@yaa/contracts/client";
import type { ConnectorCallResult } from "@yaa/contracts/connectors";
import {
	pluginCoreProtocol,
	pluginHostChannels,
	pluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import { createPortPair } from "@yaa/contracts/port-pair";
import { createServer, type Handlers } from "@yaa/contracts/server";
import { startPluginHost } from "@yaa/plugin-host/start";
import { describe, expect, it, vi } from "vitest";

const unavailable = () => {
	throw new Error("No knowledge base here");
};

// A core no plugin is expected to ask anything.
const silent: Handlers<typeof pluginCoreProtocol> = {
	"secrets.status": () => ({ available: false, backend: "none" }),
	"secrets.get": () => ({ value: null }),
	"secrets.set": () => ({}),
	"secrets.delete": () => ({}),
	"storage.get": () => ({ value: null }),
	"storage.set": () => ({}),
	"notifications.post": () => ({}),
	"connector.call": (): ConnectorCallResult => ({
		ok: false,
		kind: "error",
		message: "unconfigured",
	}),
	"host.find": () => ({ path: null }),
	"host.run": () => ({ code: 0, stdout: "", stderr: "" }),
	"host.read": () => ({ base64: null }),
	"host.readDir": () => ({ entries: [] }),
	"kb.spaces": () => ({ spaces: [] }),
	"kb.search": unavailable,
	"kb.document": unavailable,
	"kb.ingest": unavailable,
	"kb.remember": unavailable,
	"kb.forget": unavailable,
	"kb.requestAccess": unavailable,
	"kb.watch": () => ({}),
	"events.publish": () => ({}),
	"workflow.step.log": () => ({}),
};

describe("plugin host", () => {
	it("activates again after a failed activation, from a clean start", async () => {
		const [hostEnd, coreEnd] = createPortPair();
		startPluginHost(hostEnd);
		const { host, core } = pluginHostChannels(coreEnd);
		const client = createClient(pluginHostProtocol);
		client.attach(host);
		createServer(pluginCoreProtocol, silent, { onError: vi.fn() }).connect(
			core,
		);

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
				...silent,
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

	it("asks core for the programs and files of the SSH host a provider's agent runs on", async () => {
		const [hostEnd, coreEnd] = createPortPair();
		startPluginHost(hostEnd);
		const { host, core } = pluginHostChannels(coreEnd);
		const client = createClient(pluginHostProtocol);
		client.attach(host);
		const ran: unknown[] = [];
		createServer(
			pluginCoreProtocol,
			{
				...silent,
				"host.find": ({ host: on, name }) => ({
					path: on === "box" && name === "agent" ? "/opt/agent" : null,
				}),
				"host.run": (run) => {
					ran.push(run);
					return { code: 0, stdout: "1.2.3\n", stderr: "" };
				},
				"host.read": ({ path }) => ({
					base64:
						path === "~/.agent/account"
							? Buffer.from("alice").toString("base64")
							: null,
				}),
				"host.readDir": ({ path }) => ({
					entries:
						path === "~/.agent/skills"
							? [{ name: "review", folder: true }]
							: [],
				}),
			},
			{ onError: vi.fn() },
		).connect(core);
		await client.request("plugin.activate", {
			id: "there",
			main: new URL("./fixtures/provider-plugin.ts", import.meta.url).pathname,
			commands: [],
			providers: ["there"],
			connectors: [],
		});

		expect(
			await client.request("provider.status", {
				provider: "there",
				host: "box",
			}),
		).toEqual({ state: "ready", version: "1.2.3", account: "alice" });
		expect(ran).toEqual([
			{ host: "box", path: "/opt/agent", args: ["--version"] },
		]);
		expect(
			await client.request("provider.spawn", {
				provider: "there",
				cwd: "/repo",
				off: { mcpServers: [], skills: [] },
				host: "box",
			}),
		).toEqual({ run: "command", command: "/opt/agent" });
		expect(
			await client.request("provider.discover", {
				provider: "there",
				cwd: "/repo",
				repository: "/repo",
				host: "box",
			}),
		).toEqual({
			mcpServers: [],
			skills: [
				{
					name: "review",
					level: "user",
					source: "~/.agent/skills",
					active: true,
				},
			],
		});
		// Without a host, the provider is asked about this machine.
		expect(
			await client.request("provider.status", { provider: "there" }),
		).toEqual({ state: "missing", problem: "No agent" });
	});
});
