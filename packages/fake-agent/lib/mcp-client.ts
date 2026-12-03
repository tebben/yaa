import { type ChildProcess, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type { McpServer } from "@agentclientprotocol/sdk/unstable";

type Pending = {
	resolve(result: unknown): void;
	reject(error: Error): void;
};

const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

// What a tool call answered: its text, and whether it reports an error.
export type ToolAnswer = { text: string; error: boolean };

const answerOf = (result: unknown): ToolAnswer => {
	const content =
		isObject(result) && "content" in result && Array.isArray(result.content)
			? result.content
			: [];
	const text = content
		.map((part: unknown) =>
			isObject(part) && "text" in part && typeof part.text === "string"
				? part.text
				: "",
		)
		.join("\n");
	return {
		text,
		error: isObject(result) && "isError" in result && result.isError === true,
	};
};

// Just enough of an MCP client to call the tools of a stdio server, as an
// agent calls the yaa tools it was given: newline-delimited JSON-RPC.
export const connectMcp = (server: McpServer) => {
	if (!("command" in server)) {
		throw new Error(
			`The fake agent reaches only stdio servers: ${server.name}`,
		);
	}
	const child: ChildProcess = spawn(server.command, server.args, {
		env: {
			...process.env,
			...Object.fromEntries(server.env.map(({ name, value }) => [name, value])),
		},
		stdio: ["pipe", "pipe", "inherit"],
	});
	const stop = () => child.kill();
	process.once("exit", stop);
	const pending = new Map<number, Pending>();
	let next = 1;
	const { stdin, stdout } = child;
	if (stdin === null || stdout === null) {
		throw new Error(`${server.name} started without pipes`);
	}
	createInterface({ input: stdout }).on("line", (line) => {
		const message: unknown = JSON.parse(line);
		if (!isObject(message) || !("id" in message)) return;
		if (typeof message.id !== "number") return;
		const waiting = pending.get(message.id);
		pending.delete(message.id);
		if ("error" in message && isObject(message.error)) {
			const { error } = message;
			waiting?.reject(
				new Error("message" in error ? String(error.message) : "MCP error"),
			);
		} else waiting?.resolve("result" in message ? message.result : undefined);
	});
	child.on("exit", () => {
		for (const waiting of pending.values()) {
			waiting.reject(new Error(`${server.name} exited`));
		}
		pending.clear();
	});
	const write = (message: Record<string, unknown>) =>
		stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
	const request = (method: string, params: Record<string, unknown>) =>
		new Promise<unknown>((resolve, reject) => {
			const id = next;
			next += 1;
			pending.set(id, { resolve, reject });
			write({ id, method, params });
		});
	const ready = request("initialize", {
		protocolVersion: "2025-06-18",
		capabilities: {},
		clientInfo: { name: "yaa-fake-agent", version: "0.0.0" },
	}).then(() => write({ method: "notifications/initialized" }));

	return {
		async call(
			name: string,
			args: Record<string, unknown>,
		): Promise<ToolAnswer> {
			await ready;
			return answerOf(await request("tools/call", { name, arguments: args }));
		},
		close() {
			process.off("exit", stop);
			stop();
		},
	};
};

export type McpConnection = ReturnType<typeof connectMcp>;
