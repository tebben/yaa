import type { WorktreeFiles } from "../files/file-operations.ts";

// The folders GitHub and GitLab take issue templates from, and what a
// template is written in. GitHub's `config.yml` sets up its template chooser
// and is not a template.
const FOLDERS = [".github/ISSUE_TEMPLATE", ".gitlab/issue_templates"];
const TEMPLATE = /\.(md|ya?ml)$/i;
const CHOOSER = /^config\.ya?ml$/i;

export type IssueTemplate = { path: string; text: string };

export type TemplateFiles = Pick<
	WorktreeFiles,
	"exists" | "readFolder" | "readText"
>;

const namesIn = async (files: TemplateFiles, dir: string, folder: string) =>
	(await files.exists(dir, folder))
		? (await files.readFolder(dir, folder))
				.filter(
					({ name, folder: isFolder }) =>
						!isFolder && TEMPLATE.test(name) && !CHOOSER.test(name),
				)
				.map(({ name }) => `${folder}/${name}`)
				.sort()
		: [];

// The repository's issue templates at `dir`, in path order (docs/spec/04-connectors.md,
// Drafting with AI). A file too large or not text is left out.
export const readIssueTemplates = async (
	files: TemplateFiles,
	dir: string,
): Promise<IssueTemplate[]> => {
	const paths = (
		await Promise.all(FOLDERS.map((folder) => namesIn(files, dir, folder)))
	).flat();
	const read = await Promise.all(
		paths.map(async (path) => ({
			path,
			file: await files.readText(dir, path),
		})),
	);
	return read.flatMap(({ path, file }) =>
		file.kind === "text" ? [{ path, text: file.text }] : [],
	);
};
