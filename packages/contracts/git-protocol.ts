// What a view asks core about its worktree's git. Part of the core protocol.
import * as z from "zod";
import {
	fileContent,
	gitAction,
	gitChange,
	gitFiles,
	gitSection,
	gitSource,
} from "./worktree-files.ts";

const inWorktree = { worktree: z.string() };
const done = z.object({});

export const gitRequests = {
	"git.files": { params: z.object(inWorktree), result: gitFiles },
	"git.ignored": {
		params: z.object(inWorktree),
		result: z.object({ paths: z.array(z.string()) }),
	},
	"git.changes": {
		params: z.object(inWorktree),
		result: z.object({ changes: z.array(gitChange) }),
	},
	"git.read": {
		params: z.object({ ...inWorktree, path: z.string(), source: gitSource }),
		result: fileContent,
	},
	"git.change": {
		params: z.object({
			...inWorktree,
			action: gitAction,
			section: gitSection,
			paths: z.array(z.string()).min(1),
		}),
		result: done,
	},
	"git.commit": {
		params: z.object({ ...inWorktree, message: z.string().min(1) }),
		result: done,
	},
	// A commit message from the staged changes, or from all of them when
	// nothing is staged, by the model in settings; takes seconds. `hint` is
	// what the user typed already.
	"git.generateMessage": {
		params: z.object({ ...inWorktree, hint: z.string() }),
		result: z.object({ message: z.string() }),
	},
};
