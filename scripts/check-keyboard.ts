// Checks apps/web and plugins for legacy local keyboard handling that bypasses
// parked fields (`document.activeElement instanceof HTMLInputElement /
// HTMLTextAreaElement`) or handles navigation keys in plugin `keydown`
// handlers instead of `panel.list` and container navigation.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["apps/web", "plugins"] as const;
const SKIP_DIRS = new Set(["node_modules", "dist"]);
const EXTENSIONS = new Set([".ts", ".svelte"]);

const ACTIVE_INSTANCEOF =
	/\bdocument\.activeElement\s+instanceof\s+HTML(?:Input|TextArea)Element\b/;
const NAV_KEY_COMPARE =
	/\.key\s*[!=]==?\s*["'](?:j|k|h|l|ArrowDown|ArrowUp|ArrowLeft|ArrowRight|PageDown|PageUp|Home|End)["']|["'](?:j|k|h|l|ArrowDown|ArrowUp|ArrowLeft|ArrowRight|PageDown|PageUp|Home|End)["']\s*[!=]==?\s*[^;\n]*\.key\b/;
const KEYDOWN_LISTENER =
	/\bonkeydown(?:capture)?\s*=|addEventListener\(\s*["']keydown["']/;

const walk = (dir: string, out: string[]): void => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			walk(full, out);
		} else if (
			entry.isFile() &&
			EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf(".")))
		) {
			out.push(full);
		}
	}
};

const files: string[] = [];
for (const root of ROOTS) walk(root, files);

const errors: string[] = [];

for (const file of files.sort()) {
	const source = readFileSync(file, "utf8");
	const lines = source.split("\n");
	const isPlugin = file.startsWith("plugins/");
	const hasKeydown = isPlugin && KEYDOWN_LISTENER.test(source);

	for (const [index, line] of lines.entries()) {
		if (ACTIVE_INSTANCEOF.test(line)) {
			errors.push(
				`${file}:${index + 1}: use isTextEntry/isTextField from @yaa/ui/focus instead of document.activeElement instanceof`,
			);
		}
		if (hasKeydown && NAV_KEY_COMPARE.test(line)) {
			errors.push(
				`${file}:${index + 1}: plugins must use panel.list or generic container navigation instead of handling navigation keys in keydown`,
			);
		}
	}
}

if (errors.length > 0) {
	for (const error of errors) console.error(error);
	process.exitCode = 1;
}
