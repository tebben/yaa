import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServerStdio } from "@agentclientprotocol/sdk/unstable";
import type { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { YAA_SERVER } from "@yaa/contracts/agent-context";
import { errorData, type Logger } from "@yaa/contracts/log";
import { localSocketPath } from "../local-socket.ts";
import type { ToolContext } from "./yaa-tools.ts";

export type ToolSessionOptions = {
	// How an agent in a worktree starts the program that reaches the tools,
	// and the path of this machine's `socket` where that agent runs. Rejects
	// where the tools cannot be reached.
	bridge(
		worktree: string,
		socket: string,
	): Promise<{
		command: string;
		args: string[];
		env: Record<string, string>;
		socket: string;
	}>;
	// The tools as one session's agent gets them.
	tools(context: ToolContext): McpServer;
	log: Logger;
};

// What one agent session is given: the MCP server to pass it, and the end of
// its access.
export type ToolSession = { server: McpServerStdio; close(): void };

// Serves yaa's tools to agents over MCP, on a socket only this user can open
// (docs/decisions/0079-agent-tools-over-mcp.md). Each session has a token of
// its own, which says whose worktree a connection works for.
export const createToolServer = ({
	bridge,
	tools,
	log,
}: ToolSessionOptions) => {
	// A folder of its own, which only this user can enter. A socket's path has
	// room for about 100 characters, which a data folder can exceed.
	const dir = mkdtempSync(join(tmpdir(), "yaa-mcp-"));
	const path = localSocketPath(dir, "socket");
	type Session = { context: ToolContext; sockets: Set<Socket> };
	const sessions = new Map<string, Session>();

	const serve = async (socket: Socket, context: ToolContext) => {
		await tools(context).connect(new StdioServerTransport(socket, socket));
		socket.resume();
	};

	// The first line is the token; what follows is MCP.
	const accept = (socket: Socket) => {
		let received = Buffer.alloc(0);
		const greet = (chunk: Buffer) => {
			received = Buffer.concat([received, chunk]);
			const end = received.indexOf("\n");
			if (end === -1) {
				// No token is this long.
				if (received.length > 200) socket.destroy();
				return;
			}
			socket.off("data", greet);
			socket.pause();
			const session = sessions.get(received.subarray(0, end).toString());
			if (session === undefined) {
				socket.destroy();
				return;
			}
			session.sockets.add(socket);
			socket.on("close", () => session.sockets.delete(socket));
			socket.unshift(received.subarray(end + 1));
			serve(socket, session.context).catch((error: unknown) => {
				log.error("serving agent tools failed", errorData(error));
				socket.destroy();
			});
		};
		socket.on("data", greet);
		socket.on("error", (error) =>
			log.debug("an agent tools connection failed", errorData(error)),
		);
	};

	const listener = createServer(accept);
	listener.on("error", (error) =>
		log.error("agent tools are not served", errorData(error)),
	);
	listener.listen(path);

	return {
		async open(context: ToolContext): Promise<ToolSession> {
			const { command, args, env, socket } = await bridge(
				context.worktree,
				path,
			);
			const token = randomBytes(24).toString("hex");
			const session: Session = { context, sockets: new Set() };
			sessions.set(token, session);
			return {
				server: {
					name: YAA_SERVER,
					command,
					args,
					env: Object.entries({
						...env,
						YAA_MCP_SOCKET: socket,
						YAA_MCP_TOKEN: token,
					}).map(([name, value]) => ({ name, value })),
				},
				close() {
					sessions.delete(token);
					for (const socket of session.sockets) socket.destroy();
				},
			};
		},
		shutdown() {
			listener.close();
			rmSync(dir, { recursive: true, force: true });
		},
	};
};

export type ToolServer = ReturnType<typeof createToolServer>;
