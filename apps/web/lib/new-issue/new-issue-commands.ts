import CirclePlus from "@lucide/svelte/icons/circle-plus";
import type { Command } from "../commands/index.ts";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The open form's own keys.
const inForm = () => "newIssue" as const;

// New issue from the palette, for the project you are in, and the keys of
// the open form (docs/spec/04-connectors.md, New issue).
export const newIssueCommands = (
	form: NewIssueController,
	currentProject: () => string | undefined,
	// A menu open in the form takes Esc for itself.
	inPopupMenu: () => boolean,
): Command[] => [
	{
		id: "issue.new",
		title: "New issue",
		category: "Project",
		icon: CirclePlus,
		enabled: () => currentProject() !== undefined,
		run: () => {
			const project = currentProject();
			if (project !== undefined) form.open(project);
		},
	},
	{
		id: "newIssue.back",
		layer: inForm,
		enabled: () => !inPopupMenu(),
		run: form.back,
	},
	{ id: "newIssue.draft", layer: inForm, run: () => void form.draft() },
	{ id: "newIssue.create", layer: inForm, run: () => void form.create(false) },
	{
		id: "newIssue.createAndStart",
		layer: inForm,
		run: () => void form.create(true),
	},
];
