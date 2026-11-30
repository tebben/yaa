// The files Go to file searches (docs/spec/07-editor-files-terminal.md).
import type { FileToggles } from "./stored.ts";

// A file is hidden when it, or a folder it is in, has a name starting with a
// dot.
const isHidden = (path: string) => path.startsWith(".") || path.includes("/.");

// The files the toggles let through: git's, then the ignored ones.
export const listedFiles = (
	files: readonly string[],
	ignored: readonly string[],
	toggles: FileToggles,
): readonly string[] => {
	const all = toggles.ignored ? [...files, ...ignored] : files;
	return toggles.hidden ? all : all.filter((path) => !isHidden(path));
};
