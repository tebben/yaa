import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
	completeChat,
	createComplete,
	createModelServers,
	isLocalUrl,
	listModels,
	serverUrl,
} from "../models.ts";
import { createModelServerStore, openDatabase } from "../storage.ts";

describe("serverUrl", () => {
	it("adds http:// and /v1 where the address leaves them out", () => {
		expect(serverUrl("localhost:11434")).toBe("http://localhost:11434/v1");
		expect(serverUrl(" https://llm.example.com/api/v1/ ")).toBe(
			"https://llm.example.com/api/v1",
		);
		expect(() => serverUrl("ftp://host")).toThrow("http://");
	});

	it("tells servers on this computer apart", () => {
		expect(isLocalUrl("http://localhost:1234/v1")).toBe(true);
		expect(isLocalUrl("http://127.0.0.1:8080/v1")).toBe(true);
		expect(isLocalUrl("http://[::1]:8080/v1")).toBe(true);
		expect(isLocalUrl("http://192.168.1.4:11434/v1")).toBe(false);
	});
});

// A server that answers like an OpenAI one, and keeps what it was sent.
const fakeServer = async (key?: string) => {
	const bodies: unknown[] = [];
	const read = async (request: IncomingMessage) => {
		let text = "";
		for await (const chunk of request) text += String(chunk);
		return text;
	};
	const server: Server = createServer((request, response) => {
		if (
			key !== undefined &&
			request.headers.authorization !== `Bearer ${key}`
		) {
			response.writeHead(401).end("no key");
			return;
		}
		if (request.url === "/v1/models") {
			response.end(JSON.stringify({ data: [{ id: "qwen" }, { id: "llava" }] }));
			return;
		}
		void read(request).then((text) => {
			bodies.push(JSON.parse(text));
			response.end(
				JSON.stringify({ choices: [{ message: { content: "Fix the bug" } }] }),
			);
		});
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as AddressInfo;
	return { url: `http://127.0.0.1:${port}/v1`, bodies, server };
};

describe("the OpenAI client", () => {
	let open: Server | undefined;
	afterEach(() => open?.close());

	it("lists models, and says when a key is wanted or nothing answers", async () => {
		const fake = await fakeServer("secret");
		open = fake.server;
		expect(await listModels({ url: fake.url, key: "secret" })).toEqual({
			state: "online",
			models: [
				{ value: "llava", label: "llava" },
				{ value: "qwen", label: "qwen" },
			],
		});
		expect(await listModels({ url: fake.url, key: undefined })).toMatchObject({
			state: "offline",
			signIn: true,
		});
		expect(
			await listModels({ url: "http://127.0.0.1:9/v1", key: undefined }),
		).toMatchObject({ state: "offline", signIn: false });
	});

	it("sends the prompt with images as content parts", async () => {
		const fake = await fakeServer();
		open = fake.server;
		const access = { url: fake.url, key: undefined };
		expect(await completeChat(access, "llava", "Read", ["AAAA"])).toBe(
			"Fix the bug",
		);
		expect(fake.bodies[0]).toEqual({
			model: "llava",
			messages: [
				{
					role: "user",
					content: [
						{ type: "text", text: "Read" },
						{
							type: "image_url",
							image_url: { url: "data:image/png;base64,AAAA" },
						},
					],
				},
			],
			stream: false,
		});
	});
});

describe("createModelServers", () => {
	const keyring = () => {
		const kept = new Map<string, string>();
		return {
			kept,
			get: async (account: string) => kept.get(account) ?? null,
			set: async (account: string, value: string) => {
				kept.set(account, value);
			},
			delete: async (account: string) => {
				kept.delete(account);
			},
		};
	};

	it("keeps the key in the keyring, and lets only local or allowed servers read private spaces", async () => {
		const ring = keyring();
		let changes = 0;
		const servers = createModelServers({
			store: createModelServerStore(openDatabase(":memory:")),
			keyring: ring,
			onChange: () => (changes += 1),
		});
		const home = await servers.save(undefined, {
			name: "Ollama",
			url: "localhost:11434",
			private: false,
		});
		const work = await servers.save(undefined, {
			name: "Gateway",
			url: "https://llm.example.com",
			key: "secret",
			private: false,
		});
		expect(servers.list()).toEqual([
			{ ...home, url: "http://localhost:11434/v1", local: true, hasKey: false },
			{
				...work,
				url: "https://llm.example.com/v1",
				local: false,
				hasKey: true,
			},
		]);
		expect(ring.kept.get(`model-server/${work.id}`)).toBe("secret");
		expect(servers.mayReadPrivate(home.id)).toBe(true);
		expect(servers.mayReadPrivate(work.id)).toBe(false);

		await servers.save(work.id, { ...work, private: true });
		expect(servers.mayReadPrivate(work.id)).toBe(true);
		expect(ring.kept.get(`model-server/${work.id}`)).toBe("secret");

		await servers.remove(work.id);
		expect(ring.kept.size).toBe(0);
		expect(changes).toBe(4);
	});

	it("runs a server's model on the server and an agent's through its agent", async () => {
		const calls: string[] = [];
		const complete = createComplete({
			oneShot: async (choice) => {
				calls.push(`agent ${choice.provider}`);
				return "agent";
			},
			servers: {
				complete: async (id, model, _prompt, images) => {
					calls.push(`server ${id} ${model} ${images.length}`);
					return "server";
				},
			},
		});
		await complete({ server: "home", model: "llava" }, "Read", [
			{ type: "image", name: "p.png", mimeType: "image/png", data: "AAAA" },
			{ type: "file", path: "/tmp/x" },
		]);
		await complete({ provider: "claude", model: "haiku" }, "Write", []);
		expect(calls).toEqual(["server home llava 1", "agent claude"]);
	});
});
