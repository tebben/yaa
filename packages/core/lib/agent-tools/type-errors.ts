import { join, relative, resolve } from "node:path";
import * as z from "zod";
import { parseJson } from "../settings/parse-json.ts";

const position = z.object({ line: z.number(), character: z.number() });
const diagnostic = z.object({
	type: z.literal("ERROR"),
	filename: z.string(),
	start: position,
	message: z.string(),
});

// The errors in svelte-check's `machine-verbose` output, each as
// `file:line:column: message` with the file in the plugin's own folder rather
// than the copy that was checked. Output that did not run to its end throws.
export const typeErrors = (
	output: string,
	copy: string,
	dir: string,
): string[] => {
	const lines = output.split("\n").map((line) => line.replace(/^\d+ /, ""));
	if (!lines.some((line) => line.startsWith("COMPLETED "))) {
		throw new Error(`The type check did not finish:\n${output}`);
	}
	const workspace = resolve(copy, "..");
	return lines.flatMap((line) => {
		if (!line.startsWith("{")) return [];
		const json = parseJson(line);
		const found = diagnostic.safeParse(
			json.kind === "json" ? json.data : undefined,
		);
		if (!found.success) return [];
		const { filename, start, message } = found.data;
		const file = join(dir, relative(copy, resolve(workspace, filename)));
		return [`${file}:${start.line + 1}:${start.character + 1}: ${message}`];
	});
};
