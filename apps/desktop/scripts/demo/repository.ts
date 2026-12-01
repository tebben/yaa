// The demo repository: apps/desktop/demo's files with a history, a remote on
// disk and a teammate's commits there.
import { appendFile, cp, mkdir, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { author, commit, edit, git } from "./git.ts";
import { greeting } from "./greeting.ts";

const FILES = resolve(import.meta.dirname, "../../demo");

// Stored with `_` for the dot, which would apply them to yaa's own checkout.
const DOTTED = ["gitignore", "yaa"];

// Two images of one pixel, for a binary file that can conflict.
const PIXELS = {
	red: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
	green:
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNg+M/wHwAEAQH/IjyzxwAAAABJRU5ErkJggg==",
	blue: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYPj/HwADAgH/p7Qk6AAAAABJRU5ErkJggg==",
};
export const pixel = (dir: string, colour: keyof typeof PIXELS) =>
	writeFile(
		join(dir, "assets", "pixel.png"),
		Buffer.from(PIXELS[colour], "base64"),
	);

const longFile = () =>
	Array.from(
		{ length: 60 },
		(_, at) =>
			`// Step ${at + 1} of the pipeline.\nexport const step${at + 1} = (input: string): string => {\n\tconst trimmed = input.trim();\n\treturn \`\${trimmed}.${at + 1}\`;\n};\n`,
	).join("\n");

// Makes `origin.git` and the checkout `project` under `root`, with main two
// commits behind the remote's.
export const createRepository = async (root: string) => {
	const origin = join(root, "origin.git");
	const project = join(root, "parser-playground");
	const teammate = join(root, "teammate");
	await mkdir(project, { recursive: true });
	git(root, ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
	git(project, ["init", "--quiet", "--initial-branch=main"]);
	author(project, "Demo User", "demo@example.com");

	await cp(FILES, project, { recursive: true });
	for (const name of DOTTED) {
		await rename(join(project, `_${name}`), join(project, `.${name}`));
	}
	await pixel(project, "red");
	commit(project, "feat: a parser playground", 12);

	await writeFile(join(project, "src", "lib", "long.ts"), longFile());
	commit(project, "feat: the pipeline", 10);

	git(project, ["switch", "--quiet", "--create", "perf"]);
	await writeFile(
		join(project, "src", "lib", "cache.ts"),
		"export const cache = new Map<string, string>();\n",
	);
	commit(project, "perf: cache the tokens", 9);
	git(project, ["switch", "--quiet", "main"]);
	await appendFile(join(project, "docs", "guide.md"), "\nMore to come.\n");
	commit(project, "docs: say there is more to come", 8);
	git(
		project,
		["merge", "--quiet", "--no-ff", "perf", "-m", "Merge branch 'perf'"],
		7,
	);
	git(project, ["tag", "v0.1.0"]);
	git(project, ["remote", "add", "origin", origin]);
	git(project, ["push", "--quiet", "-u", "origin", "main", "--tags"]);
	git(project, ["remote", "set-head", "origin", "main"]);

	// Left out of git, and copied into new worktrees by the project file.
	await writeFile(join(project, ".env"), "GREETING=hello\n");
	await mkdir(join(project, "dist"));
	await writeFile(join(project, "dist", "bundle.js"), "// built\n");

	return { origin, project, teammate };
};

// Someone else's commits on the remote, which the checkout then fetches: they
// clash with what the worktrees change.
export const pushTeammate = async ({
	origin,
	project,
	teammate,
}: Awaited<ReturnType<typeof createRepository>>) => {
	git(project, ["clone", "--quiet", origin, teammate]);
	author(teammate, "Ann Example", "ann@example.com");
	await edit(
		teammate,
		"src/lib/greet.ts",
		greeting("Hello"),
		greeting("Good day", "."),
	);
	commit(
		teammate,
		"feat: greet more formally\n\nThe old greeting read as shouting in the logs.",
		2,
	);
	await edit(teammate, "notes.txt", "- a formatter", "- a formatter, soon");
	await pixel(teammate, "green");
	commit(teammate, "docs: plan the formatter, and a green pixel", 1);
	git(teammate, ["push", "--quiet"]);

	git(teammate, ["switch", "--quiet", "--create", "feature/ideas"]);
	await appendFile(join(teammate, "notes.txt"), "- a language server\n");
	commit(teammate, "docs: more ideas", 1);
	git(teammate, ["push", "--quiet", "-u", "origin", "feature/ideas"]);
	// Where a host keeps the head of a request, which the fake connector's
	// request 11 names, so "New worktree" on it has something to fetch.
	git(teammate, [
		"push",
		"--quiet",
		"origin",
		"feature/ideas:refs/pull/11/head",
	]);
	git(project, ["fetch", "--quiet"]);
};
