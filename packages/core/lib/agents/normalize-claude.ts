import type { AgentEvent } from "@yaa/contracts/agent-events";
import * as z from "zod";

// The messages of Claude Code's SDK that say what the agent is doing, as its
// adapter passes them on. Both give the whole of it, not a change, so one
// missed leaves nothing stuck.
const activity = z.object({
	message: z.discriminatedUnion("subtype", [
		z.object({
			subtype: z.literal("session_state_changed"),
			state: z.enum(["idle", "running", "requires_action"]),
		}),
		z.object({
			subtype: z.literal("background_tasks_changed"),
			tasks: z.array(
				z.object({
					task_id: z.string(),
					description: z.string(),
					// Not activity, such as a watcher.
					ambient: z.boolean().optional(),
				}),
			),
		}),
	]),
});

// The event for a `_claude/sdkMessage` notification, or undefined for a
// message the app does not use.
export const claudeActivity = (params: unknown): AgentEvent | undefined => {
	const parsed = activity.safeParse(params);
	if (!parsed.success) return undefined;
	const { message } = parsed.data;
	if (message.subtype === "session_state_changed") {
		return { type: "agent.working", working: message.state !== "idle" };
	}
	return {
		type: "agent.waiting",
		tasks: message.tasks
			.filter(({ ambient }) => ambient !== true)
			.map(({ task_id, description }) => ({ id: task_id, description })),
	};
};
