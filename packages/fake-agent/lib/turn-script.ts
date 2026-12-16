import type {
	ElicitationSchema,
	PermissionOption,
	SessionUpdate,
	StopReason,
	ToolCallUpdate,
	Usage,
} from "@agentclientprotocol/sdk/unstable";

// What a turn's tool calls are worked out from: the prompt, and the folder
// the session works in.
export type TurnContext = { prompt: string; cwd: string };

// A call of a tool of the yaa MCP server the session was given.
export type ToolCall = { name: string; args: Record<string, unknown> };

// One step of a scripted turn, played `after` milliseconds after the one
// before it: a session update, a permission request or a question the turn
// waits on, tool calls and a message made from their answers, or a failure
// that ends the turn with an error.
export type TurnStep = { after: number } & (
	| { update: SessionUpdate }
	| { permission: { toolCall: ToolCallUpdate; options: PermissionOption[] } }
	| { question: { message: string; schema: ElicitationSchema } }
	| { fail: string }
	// A message of Claude Code's SDK, as its adapter passes one on.
	| { claude: Record<string, unknown> }
	// Calls of yaa's tools, one after the other, each shown as a tool call.
	| { tools: (context: TurnContext) => ToolCall[] }
	// A message made from what the turn's tool calls and questions answered so
	// far.
	| { reply: (answers: readonly string[]) => string }
);

// A turn the fake agent replays. Its name is the slash command that plays
// it, or a prompt it matches plays it; a prompt that names no script plays
// the default one.
export type TurnScript = {
	name: string;
	description: string;
	// Whether a prompt that is not the slash command plays it.
	matches?: (prompt: string) => boolean;
	steps: TurnStep[];
	// Played at its own pace whatever the agent's delay scale, as its timing is
	// what it shows.
	paced?: boolean;
	stop: { reason: StopReason; usage?: Usage };
	// What the agent does on its own after the turn, which cancelling ends.
	later?: TurnStep[];
};
