// What starts yaa's core at login, without a window
// (docs/decisions/0018-core-transport-messageport.md). Linux has no login item API in
// Electron, so yaa writes an XDG autostart entry; macOS and Windows use
// Electron's login items.

// The flag a start at login passes: the app starts the core, if none runs,
// and opens no window.
export const BACKGROUND_FLAG = "--background";

// The program a login starts: an AppImage's own file, which the program
// inside it is mounted from anew at each start, else the program itself.
export const loginProgram = (
	execPath: string,
	env: Readonly<Record<string, string | undefined>>,
): string => env["APPIMAGE"] ?? execPath;

// A desktop entry's Exec value quotes an argument with a space or a quote
// in it, escaping what the specification reserves inside quotes.
const execArgument = (argument: string) =>
	/[\s"'\\`$]/.test(argument)
		? `"${argument.replace(/(["`$\\])/g, "\\$1")}"`
		: argument;

// The XDG autostart entry that starts the app at login without a window.
export const autostartEntry = (name: string, program: string): string =>
	[
		"[Desktop Entry]",
		"Type=Application",
		`Name=${name}`,
		"Comment=Runs yaa's bots, schedules and syncs without the window",
		`Exec=${execArgument(program)} ${BACKGROUND_FLAG}`,
		"Terminal=false",
		"X-GNOME-Autostart-enabled=true",
		"",
	].join("\n");
