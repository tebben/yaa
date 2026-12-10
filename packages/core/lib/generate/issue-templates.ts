import { readFolder, readText } from "../files/file-operations.ts";

// The folders GitHub and GitLab take issue templates from, and what a
// template is written in. GitHub's `config.yml` sets up its template chooser
// and is not a template.
const FOLDERS = [".github/ISSUE_TEMPLATE", ".gitlab/issue_templates"];
const TEMPLATE = /\.(md|ya?ml)$/i;
const CHOOSER = /^config\.ya?ml$/i;

export type IssueTemplate = { path: string; text: string };

const isMissing = (error: unknown) =>
	error instanceof Error && "code" in error && error.code === "ENOENT";

const namesIn = (dir: string, folder: string) =>
	readFolder(dir, folder).then(
		(entries) =>
			entries
				.filter(
					({ name, folder: isFolder }) =>
						!isFolder && TEMPLATE.test(name) && !CHOOSER.test(name),
				)
				.map(({ name }) => `${folder}/${name}`)
				.sort(),
		(error: unknown) => {
			if (isMissing(error)) return [];
			throw error;
		},
	);

// The repository's issue templates at `dir`, in path order (docs/spec/04-connectors.md,
// Drafting with AI). A file too large or not text is left out.
export const readIssueTemplates = async (
	dir: string,
): Promise<IssueTemplate[]> => {
	const paths = (
		await Promise.all(FOLDERS.map((folder) => namesIn(dir, folder)))
	).flat();
	const read = await Promise.all(
		paths.map(async (path) => ({ path, file: await readText(dir, path) })),
	);
	return read.flatMap(({ path, file }) =>
		file.kind === "text" ? [{ path, text: file.text }] : [],
	);
};
