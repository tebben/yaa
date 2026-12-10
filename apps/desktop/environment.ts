// The environment the app's processes run in. An app started from a desktop
// launcher gets the session's environment, which often lacks what the user's
// shell adds to PATH, so a packaged app asks the login shell
// (docs/spec/12-stack-packaging.md).

import { z } from "zod";

const storedLogin = z.object({
	shell: z.string(),
	variables: z.record(z.string(), z.string()),
});

// The login shell's variables as a launch keeps them for the next one.
export const storeLoginEnvironment = (
	shell: string,
	variables: Record<string, string>,
): string => JSON.stringify({ shell, variables });

// The variables the last launch kept, when it asked the same shell; undefined
// for none, another shell or what does not parse.
export const storedLoginEnvironment = (
	text: string,
	shell: string,
): Record<string, string> | undefined => {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return undefined;
	}
	const parsed = storedLogin.safeParse(json);
	return parsed.success && parsed.data.shell === shell
		? parsed.data.variables
		: undefined;
};

// Prints the environment between two marks, apart from whatever the shell's
// startup files print. Read by POSIX shells and fish alike.
export const environmentCommand = (mark: string): string =>
	`printf '%s' '${mark}'; command env -0; printf '%s' '${mark}'`;

// The variables printed between the marks; undefined when they are not there.
export const parseEnvironment = (
	output: string,
	mark: string,
): Record<string, string> | undefined => {
	const [, printed, after] = output.split(mark);
	if (printed === undefined || after === undefined) return undefined;
	return Object.fromEntries(
		printed.split("\0").flatMap((entry) => {
			const at = entry.indexOf("=");
			return at > 0 ? [[entry.slice(0, at), entry.slice(at + 1)]] : [];
		}),
	);
};

// What the shell that answered knows only about itself.
const SHELL_OWN = new Set(["_", "OLDPWD", "PWD", "SHLVL", "TERM"]);

// The login shell's variables over the app's own.
export const withLoginEnvironment = (
	own: NodeJS.ProcessEnv,
	login: Record<string, string>,
): NodeJS.ProcessEnv => ({
	...own,
	...Object.fromEntries(
		Object.entries(login).filter(([name]) => !SHELL_OWN.has(name)),
	),
});

// Set by the AppImage's launcher and its runtime for the app alone.
const APPIMAGE_OWN = new Set(["APPDIR", "APPIMAGE", "ARGV0", "OWD"]);

// The lists the launcher puts folders of the mounted image into.
const APPIMAGE_LISTS = new Set([
	"GSETTINGS_SCHEMA_DIR",
	"LD_LIBRARY_PATH",
	"PATH",
	"XDG_DATA_DIRS",
]);

// The environment without what running from an AppImage added, so that what
// terminals and agents start does not load the app's own libraries.
export const withoutAppImage = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => {
	const folder = env["APPDIR"];
	if (folder === undefined) return env;
	return Object.fromEntries(
		Object.entries(env).flatMap(([name, value]) => {
			if (APPIMAGE_OWN.has(name)) return [];
			if (value === undefined || !APPIMAGE_LISTS.has(name)) {
				return [[name, value]];
			}
			const kept = value
				.split(":")
				.filter((entry) => entry !== folder && !entry.startsWith(`${folder}/`))
				.join(":");
			return kept === "" ? [] : [[name, kept]];
		}),
	);
};
