import type { Transcript } from "./transcript.ts";

// From how full on the meter says its percentage without being pointed at.
const NEARLY_FULL = 80;

const counted = (count: number, one: string) =>
	count === 0 ? [] : [`${count} ${one}${count === 1 ? "" : "s"} loaded`];

// What the context meter says about what the agent holds: how full the ring
// is, the percentage to show beside it, and the lines of its tooltip.
// Undefined when there is nothing to tell.
export const contextSummary = ({
	context,
	usage,
}: Pick<Transcript, "context" | "usage">) => {
	const percent =
		usage === undefined ? 0 : Math.round((usage.used / usage.size) * 100);
	const lines = [
		...(usage === undefined
			? []
			: [
					`${percent}% of the context used`,
					`${usage.used.toLocaleString("en-US")} of ${usage.size.toLocaleString("en-US")} tokens`,
				]),
		...(usage?.cost
			? [`${usage.cost.amount.toFixed(3)} ${usage.cost.currency}`]
			: []),
		...counted(context?.mcpServers.length ?? 0, "MCP server"),
		...counted(context?.skills.length ?? 0, "skill"),
	];
	return lines.length === 0
		? undefined
		: {
				percent,
				shown: percent >= NEARLY_FULL ? `${percent}%` : undefined,
				detail: lines.join("\n"),
			};
};
