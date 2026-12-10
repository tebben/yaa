import { createPortPair } from "@yaa/contracts/port-pair";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { createClient } from "../client.ts";
import { defineProtocol, ProtocolError, splitPort } from "../protocol.ts";
import { createServer, type Handlers } from "../server.ts";

const testProtocol = defineProtocol({
	requests: {
		add: {
			params: z.object({ a: z.number(), b: z.number() }),
			result: z.object({ sum: z.number() }),
		},
		fail: { params: z.object({}), result: z.object({}) },
		lie: { params: z.object({}), result: z.object({ name: z.string() }) },
	},
	events: {
		tick: z.object({ n: z.number() }),
	},
});

const handlers: Handlers<typeof testProtocol> = {
	add: ({ a, b }) => ({ sum: a + b }),
	fail: () => {
		throw new Error("disk full");
	},
	// A handler that breaks its own contract, typed as the server sees it.
	lie: () => JSON.parse('{"name": 1}'),
};

const setup = () => {
	const onError = vi.fn();
	const server = createServer(testProtocol, handlers, { onError });
	const connect = () => {
		const client = createClient(testProtocol);
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		client.attach(clientEnd);
		return { client, clientEnd };
	};
	return { server, onError, connect };
};

const errorCode = (promise: Promise<unknown>) =>
	promise.then(
		() => "resolved",
		(error: unknown) => (error instanceof ProtocolError ? error.code : error),
	);

describe("protocol", () => {
	it("tells a handler when its caller's connection goes", async () => {
		const gone = vi.fn();
		const server = createServer(
			testProtocol,
			{
				...handlers,
				add: ({ a, b }, caller) => {
					caller.onClose(gone);
					return { sum: a + b };
				},
			},
			{ onError: vi.fn() },
		);
		const client = createClient(testProtocol);
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		client.attach(clientEnd);
		await client.request("add", { a: 1, b: 1 });
		expect(gone).not.toHaveBeenCalled();
		clientEnd.close();
		await vi.waitFor(() => expect(gone).toHaveBeenCalledOnce());
	});

	it("does not tell a handler that stopped waiting for its caller to go", async () => {
		const gone = vi.fn();
		const kept = vi.fn();
		const server = createServer(
			testProtocol,
			{
				...handlers,
				add: ({ a, b }, caller) => {
					caller.onClose(gone)();
					caller.onClose(kept);
					return { sum: a + b };
				},
			},
			{ onError: vi.fn() },
		);
		const client = createClient(testProtocol);
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		client.attach(clientEnd);
		await client.request("add", { a: 1, b: 1 });
		clientEnd.close();
		await vi.waitFor(() => expect(kept).toHaveBeenCalledOnce());
		expect(gone).not.toHaveBeenCalled();
	});

	it("answers a request with the parsed result", async () => {
		const { client } = setup().connect();
		await expect(client.request("add", { a: 2, b: 3 })).resolves.toEqual({
			sum: 5,
		});
	});

	it("answers a request while an earlier one is still under way", async () => {
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const server = createServer(
			testProtocol,
			{
				...handlers,
				add: async ({ a, b }) => {
					if (a === 0) await held;
					return { sum: a + b };
				},
			},
			{ onError: vi.fn() },
		);
		const client = createClient(testProtocol);
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		client.attach(clientEnd);
		const slow = client.request("add", { a: 0, b: 1 });
		await expect(client.request("add", { a: 1, b: 1 })).resolves.toEqual({
			sum: 2,
		});
		release();
		await expect(slow).resolves.toEqual({ sum: 1 });
	});

	it("rejects params the schema refuses and reports it on the server", async () => {
		const { onError, connect } = setup();
		const { client } = connect();
		const bad = JSON.parse('{"a": "2", "b": 3}');
		expect(await errorCode(client.request("add", bad))).toBe("invalid_params");
		expect(onError).toHaveBeenCalledOnce();
	});

	it("turns a throwing handler into a handler_failed error", async () => {
		const { client } = setup().connect();
		const error = await client.request("fail", {}).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(ProtocolError);
		expect(error).toMatchObject({
			code: "handler_failed",
			message: "disk full",
		});
	});

	it("rejects a result the schema refuses", async () => {
		const { client } = setup().connect();
		expect(await errorCode(client.request("lie", {}))).toBe("invalid_result");
	});

	it("answers an unknown method with an error", async () => {
		const { onError, server } = setup();
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		const reply = new Promise((resolve) => clientEnd.onMessage(resolve));
		clientEnd.postMessage({
			kind: "request",
			id: 7,
			method: "nope",
			params: {},
		});
		expect(await reply).toMatchObject({
			kind: "error",
			id: 7,
			code: "unknown_method",
		});
		expect(onError).toHaveBeenCalledOnce();
	});

	it("sends events only to subscribed clients, until they unsubscribe", async () => {
		const { server, connect } = setup();
		const subscribed = connect().client;
		const other = connect().client;
		const ticks: number[] = [];
		const otherTicks: number[] = [];
		const subscription = subscribed.subscribe("tick", ({ n }) => ticks.push(n));
		other.subscribe("tick", ({ n }) => otherTicks.push(n));
		await subscribed.request("add", { a: 0, b: 0 });
		await other.request("add", { a: 0, b: 0 });

		server.emit("tick", { n: 1 });
		await subscribed.request("add", { a: 0, b: 0 });
		subscription.dispose();
		await subscribed.request("add", { a: 0, b: 0 });
		server.emit("tick", { n: 2 });
		await subscribed.request("add", { a: 0, b: 0 });
		await other.request("add", { a: 0, b: 0 });

		expect(ticks).toEqual([1]);
		expect(otherTicks).toEqual([1, 2]);
	});

	it("parses an event once for all its listeners, a listener subscribed twice included", async () => {
		let parses = 0;
		const counted = defineProtocol({
			requests: { ping: { params: z.object({}), result: z.object({}) } },
			events: {
				tick: z.object({ n: z.number() }).transform((payload) => {
					parses += 1;
					return payload;
				}),
			},
		});
		const server = createServer(
			counted,
			{ ping: () => ({}) },
			{
				onError: vi.fn(),
			},
		);
		const client = createClient(counted);
		const [clientEnd, serverEnd] = createPortPair();
		server.connect(serverEnd);
		client.attach(clientEnd);
		const ticks: number[] = [];
		const listener = ({ n }: { n: number }) => ticks.push(n);
		client.subscribe("tick", listener);
		const second = client.subscribe("tick", listener);
		client.subscribe("tick", ({ n }) => ticks.push(n * 10));
		await client.request("ping", {});
		server.emit("tick", { n: 1 });
		await client.request("ping", {});
		second.dispose();
		server.emit("tick", { n: 2 });
		await client.request("ping", {});
		expect(ticks).toEqual([1, 1, 10, 2, 20]);
		expect(parses).toBe(2);
	});

	it("rejects pending requests when the port closes, then resumes on a new port", async () => {
		const { server, connect } = setup();
		const { client, clientEnd } = connect();
		const ticks: number[] = [];
		client.subscribe("tick", ({ n }) => ticks.push(n));
		const inFlight = client.request("add", { a: 1, b: 1 });
		clientEnd.close();
		expect(await errorCode(inFlight)).toBe("connection_lost");

		const queued = client.request("add", { a: 2, b: 2 });
		const [nextClientEnd, nextServerEnd] = createPortPair();
		server.connect(nextServerEnd);
		client.attach(nextClientEnd);
		await expect(queued).resolves.toEqual({ sum: 4 });

		server.emit("tick", { n: 3 });
		await client.request("add", { a: 0, b: 0 });
		expect(ticks).toEqual([3]);
	});

	it("rejects requests sent and still queued when closed", async () => {
		const sent = setup().connect().client;
		const inFlight = sent.request("add", { a: 1, b: 1 });
		sent.close();
		expect(await errorCode(inFlight)).toBe("connection_lost");

		const waiting = createClient(testProtocol);
		const queued = waiting.request("add", { a: 2, b: 2 });
		waiting.close();
		expect(await errorCode(queued)).toBe("connection_lost");
	});

	it("multiplexes independent bidirectional channels over one port pair", async () => {
		const [leftEnd, rightEnd] = createPortPair();
		const [leftA, leftB] = splitPort(leftEnd, "a", "b");
		const [rightA, rightB] = splitPort(rightEnd, "a", "b");

		const serverA = createServer(testProtocol, handlers, { onError: vi.fn() });
		const serverB = createServer(testProtocol, handlers, { onError: vi.fn() });
		serverA.connect(rightA);
		serverB.connect(leftB);

		const clientA = createClient(testProtocol);
		const clientB = createClient(testProtocol);
		clientA.attach(leftA);
		clientB.attach(rightB);

		const ticksA: number[] = [];
		clientA.subscribe("tick", ({ n }) => ticksA.push(n));

		const [sumA, sumB] = await Promise.all([
			clientA.request("add", { a: 3, b: 4 }),
			clientB.request("add", { a: 10, b: 20 }),
		]);
		expect(sumA).toEqual({ sum: 7 });
		expect(sumB).toEqual({ sum: 30 });

		serverA.emit("tick", { n: 9 });
		await clientA.request("add", { a: 0, b: 0 });
		expect(ticksA).toEqual([9]);
	});
});
