import { notificationEvent } from "@yaa/contracts/notifications";

// Where a project's config kept a choice that is now a setting of the
// project's own: an event turned on or off, and the branch name's and
// issue's model and prompt (docs/spec/11-platform-services.md).
const MOVED: Readonly<Record<string, string>> = {
	...Object.fromEntries(
		notificationEvent.options.map((event) => [
			`notify.${event}`,
			`notifications.${event}`,
		]),
	),
	"branchName.model": "generate.branchModel",
	"branchName.prompt": "generate.branchPrompt",
	"issue.model": "generate.issueModel",
	"issue.prompt": "generate.issuePrompt",
};

const blank = (value: unknown) =>
	typeof value === "string" && value.trim() === "";

// A project's config split into the settings it moves to the project's
// settings file and the config that stays. A blank prompt was no choice,
// so it goes without becoming a setting.
export const projectConfigSettings = (
	config: Readonly<Record<string, unknown>>,
) => {
	const settings: Record<string, unknown> = {};
	const rest: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(config)) {
		const moved = Object.hasOwn(MOVED, key) ? MOVED[key] : undefined;
		if (moved === undefined) rest[key] = value;
		else if (!blank(value) && value !== null) settings[moved] = value;
	}
	return { settings, rest };
};
