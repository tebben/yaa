import { McpServer } from "@modelcontextprotocol/server";
import { YAA_SERVER } from "@yaa/contracts/agent-context";

// A group of tools on yaa's MCP server, with what the agent is told about
// them. `register` adds those one worktree's agent gets, maybe none.
export type ToolPart = {
	instructions: string;
	register(server: McpServer, worktree: string): void;
};

export const text = (value: string) => ({
	content: [{ type: "text" as const, text: value }],
});

// The server one worktree's agent reaches
// (docs/decisions/0079-agent-tools-over-mcp.md).
export const createYaaTools =
	(parts: readonly ToolPart[]) =>
	(worktree: string): McpServer => {
		const server = new McpServer(
			{ name: YAA_SERVER, version: "1.0.0" },
			{ instructions: parts.map((part) => part.instructions).join("\n\n") },
		);
		for (const part of parts) part.register(server, worktree);
		return server;
	};
