// What starts yaa's core at login, without a window
// (docs/decisions/0018-core-transport-messageport.md). Electron's login items
// pass arguments only on Windows, so Linux gets an XDG autostart entry and
// macOS a launch agent, each starting the app with the background flag.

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

// The label of yaa's launch agent, and the name of its file.
export const LAUNCH_AGENT = "io.github.tebben.yaa.background";

const xmlText = (text: string) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The launch agent that starts the app at login without a window. launchd
// starts it once, and leaves it stopped when it quits.
export const launchAgent = (program: string): string =>
	[
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
		'<plist version="1.0">',
		"<dict>",
		"\t<key>Label</key>",
		`\t<string>${LAUNCH_AGENT}</string>`,
		"\t<key>ProgramArguments</key>",
		"\t<array>",
		`\t\t<string>${xmlText(program)}</string>`,
		`\t\t<string>${BACKGROUND_FLAG}</string>`,
		"\t</array>",
		"\t<key>RunAtLoad</key>",
		"\t<true/>",
		"</dict>",
		"</plist>",
		"",
	].join("\n");
