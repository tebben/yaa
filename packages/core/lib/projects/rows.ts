import { join } from "node:path";
import { issueRef } from "@yaa/contracts/issue-tracker";
import { permissionMode } from "@yaa/contracts/permission-modes";
import { type Worktree, worktreeRequest } from "@yaa/contracts/projects";
import * as z from "zod";

// The rows of the projects and worktrees tables (storage/migrations.ts).
export const projectRow = z.object({
	id: z.string(),
	path: z.string(),
	name: z.string(),
	default_branch: z.string(),
	ssh_host: z.string().nullable(),
});

export type ProjectRow = z.infer<typeof projectRow>;

export const worktreeRow = z
	.object({
		id: z.string(),
		project_id: z.string(),
		branch: z.string(),
		path: z.string(),
		idx: z.number(),
		archived_at: z.number().nullable(),
		permission_mode: permissionMode.nullable(),
		issue: z.string().nullable(),
		request: z.string().nullable(),
	})
	.transform(
		({
			project_id,
			idx,
			archived_at,
			permission_mode,
			issue,
			request,
			...rest
		}) => ({
			...rest,
			...(permission_mode === null ? {} : { permissionMode: permission_mode }),
			...(issue === null ? {} : { issue: issueRef.parse(JSON.parse(issue)) }),
			...(request === null
				? {}
				: { request: worktreeRequest.parse(JSON.parse(request)) }),
			projectId: project_id,
			index: idx,
			archived: archived_at !== null,
		}),
	);

export type WorktreeRow = z.infer<typeof worktreeRow>;

export const WORKTREE_COLUMNS =
	"id, project_id, branch, path, idx, archived_at, permission_mode, issue, request";

export const toWorktree = ({ projectId, ...worktree }: WorktreeRow): Worktree =>
	worktree;

// A leading ~ is the home folder.
export const expandHome = (path: string, home: string) =>
	path === "~" || path.startsWith("~/") ? join(home, path.slice(1)) : path;
