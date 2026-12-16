import { fileURLToPath } from "node:url";

// A raw format of the system's clipboard, as Electron names it.
const raw = (format: string) =>
	`electron application/osclipboard;format="${format}"`;

// Where other apps put the files they copy, in the order they are read: the
// standard URI list, which Linux file managers write, VS Code's own list,
// GNOME's, which starts with `copy` or `cut`, and the one file URL macOS's
// Finder writes.
export const COPIED_FILE_FORMATS = [
	"text/uri-list",
	raw("code/file-list"),
	raw("x-special/gnome-copied-files"),
	raw("public.file-url"),
];

// The paths of the files a clipboard format's text lists, one URI a line.
// Comment lines, GNOME's `copy` or `cut`, and URIs of anything but a file on
// this machine are left out.
export const copiedFilePaths = (
	text: string,
	platform: NodeJS.Platform = process.platform,
): string[] => {
	const windows = platform === "win32";
	return text.split(/\r?\n/).flatMap((line) => {
		const uri = line.trim();
		if (!URL.canParse(uri)) return [];
		const url = new URL(uri);
		// A host names another machine, except on Windows, where it is a
		// share this one reaches.
		const here = windows || url.hostname === "" || url.hostname === "localhost";
		return url.protocol === "file:" && here
			? [fileURLToPath(url, { windows })]
			: [];
	});
};
