// Warns when a .svelte file is large enough to split, and fails when it is
// far past that (docs/rules/svelte.md).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MAX_FILE_LINES = 150;
const MAX_SCRIPT_LINES = 40;
// Past this a file holds several parts that no warning got split off.
const FAIL_FILE_LINES = 300;

const files = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "*.svelte"],
	{ encoding: "utf8" },
)
	.split("\n")
	.filter(
		(file) =>
			file.endsWith(".svelte") &&
			!file.startsWith(".claude/") &&
			!file.startsWith("apps/desktop/demo/"),
	);

const scriptLines = (source: string): number => {
	const match = /<script[^>]*>([\s\S]*?)<\/script>/.exec(source);
	return match?.[1] === undefined ? 0 : match[1].trim().split("\n").length;
};

const warn = (file: string, message: string): void => {
	if (process.env["GITHUB_ACTIONS"] === "true") {
		console.log(`::warning file=${file}::${message}`);
	} else {
		console.warn(`warning ${file}: ${message}`);
	}
};

let failed = false;
for (const file of files) {
	const source = readFileSync(file, "utf8");
	const lines = source.split("\n").length;
	const script = scriptLines(source);
	if (lines > FAIL_FILE_LINES) {
		console.error(
			`${file}: ${lines} lines (over ${FAIL_FILE_LINES}); split it into components`,
		);
		failed = true;
	} else if (lines > MAX_FILE_LINES) {
		warn(file, `${lines} lines (over ${MAX_FILE_LINES}); split it`);
	}
	if (script > MAX_SCRIPT_LINES) {
		warn(
			file,
			`<script> has ${script} lines (over ${MAX_SCRIPT_LINES}); move logic to a .svelte.ts controller or pure .ts`,
		);
	}
}
if (failed) process.exit(1);
