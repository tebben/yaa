import { join } from "node:path";
import {
	type WorktreeSteps,
	worktreeSteps,
	worktreeStepsPath,
} from "@yaa/contracts/worktree-steps";
import type { MachineFiles } from "../machine/machine.ts";
import { issueProblems } from "../settings/issue-problems.ts";
import { parseJson } from "../settings/parse-json.ts";

export type ReadSteps = (checkout: string) => Promise<WorktreeSteps>;

// The project's steps; none without the file. A file with any mistake throws
// what is wrong, so that no command of a half-understood file runs.
export const readStepsOn =
	(filesAt: (dir: string) => MachineFiles): ReadSteps =>
	async (checkout) => {
		const text = await filesAt(checkout).read(
			join(checkout, worktreeStepsPath),
		);
		const parsed = parseJson(text?.toString());
		if (parsed.kind === "invalid") throw new Error(parsed.problem.message);
		const result = worktreeSteps.safeParse(
			parsed.kind === "json" ? parsed.data : {},
		);
		if (result.success) return result.data;
		throw new Error(
			issueProblems([], result.error)
				.map(({ path, message }) =>
					path.length === 0 ? message : `${path.join(".")}: ${message}`,
				)
				.join("; "),
		);
	};
