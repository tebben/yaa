// The file names a program is found by in a folder of the PATH: its own name,
// and on Windows, as the system's own search does, that name with each
// extension PATHEXT lists, or the name as it is when it has one of them.
export const programNames = (
	name: string,
	platform: string,
	pathext: string | undefined,
): string[] => {
	if (platform !== "win32") return [name];
	const extensions = (pathext || ".COM;.EXE;.BAT;.CMD")
		.split(";")
		.filter((extension) => extension.startsWith("."))
		.map((extension) => extension.toLowerCase());
	return extensions.some((extension) => name.toLowerCase().endsWith(extension))
		? [name]
		: extensions.map((extension) => `${name}${extension}`);
};
