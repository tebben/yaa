import { join } from "node:path";
import type { WorkflowCatalog, WorkflowScope } from "@yaa/contracts/workflow";
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import type { MachineFiles } from "../machine/machine.ts";
import { parseJson } from "../settings/parse-json.ts";
import { checkDefinition } from "./validate.ts";

// Where a project keeps its workflows, read from its main checkout as
// `.yaa/worktree.json` is (docs/spec/10-workflows.md, Definition).
export const PROJECT_WORKFLOWS = join(".yaa", "workflows");

const DRAFT = ".draft.json";

export type WorkflowFolder = {
	scope: WorkflowScope;
	// The project of a project folder.
	project: string | null;
	dir: string;
	files: MachineFiles;
};

const entry = (
	folder: WorkflowFolder,
	catalog: WorkflowCatalog,
	name: string,
	text: string | undefined,
): Omit<WorkflowEntry, "offIn"> => {
	const draft = name.endsWith(DRAFT);
	const id = name.slice(0, -(draft ? DRAFT.length : ".json".length));
	const file = join(folder.dir, name);
	const base = {
		scope: folder.scope,
		project: folder.project,
		file,
		draft,
	};
	const parsed = parseJson(text);
	if (parsed.kind !== "json") {
		return {
			...base,
			id,
			name: id,
			description: "",
			inputs: {},
			stages: [],
			errors: [
				{
					step: null,
					message:
						parsed.kind === "empty"
							? "The file is empty"
							: parsed.problem.message,
				},
			],
			definition: null,
		};
	}
	const { definition, problems } = checkDefinition(parsed.data, catalog);
	const errors = [
		...problems,
		...(definition !== null && definition.id !== id
			? [
					{
						step: null,
						message: `Its id is ${definition.id}, but its file is named ${name}`,
					},
				]
			: []),
	];
	return {
		...base,
		id,
		name: definition?.name ?? id,
		description: definition?.description ?? "",
		inputs: definition?.inputs ?? {},
		stages: definition?.stages ?? [],
		errors,
		definition,
	};
};

// The workflows in a folder, by file name; none when there is no folder.
export const readWorkflows = async (
	folder: WorkflowFolder,
	catalog: WorkflowCatalog,
): Promise<Omit<WorkflowEntry, "offIn">[]> => {
	const listed = (await folder.files.list(folder.dir)) ?? [];
	const names = listed
		.filter(({ name, kind }) => kind === "file" && name.endsWith(".json"))
		.map(({ name }) => name)
		.sort();
	return Promise.all(
		names.map(async (name) =>
			entry(
				folder,
				catalog,
				name,
				(await folder.files.read(join(folder.dir, name)))?.toString(),
			),
		),
	);
};

// Writes a workflow file. Only a draft, or a file the editor saves, may
// replace the one there.
export const writeWorkflow = async (
	folder: WorkflowFolder,
	id: string,
	data: unknown,
	{ draft, replace }: { draft: boolean; replace: boolean },
): Promise<string> => {
	const file = join(folder.dir, `${id}${draft ? DRAFT : ".json"}`);
	await folder.files.makeFolder(folder.dir);
	await folder.files.write(
		file,
		new TextEncoder().encode(`${JSON.stringify(data, null, "\t")}\n`),
		draft || replace ? {} : { exclusive: true },
	);
	return file;
};

// Keeps an agent's draft as the workflow itself.
export const keepDraft = async (folder: WorkflowFolder, id: string) => {
	await folder.files.rename(
		join(folder.dir, `${id}${DRAFT}`),
		join(folder.dir, `${id}.json`),
	);
};
