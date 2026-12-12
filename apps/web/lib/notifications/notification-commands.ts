import type { Command } from "../commands/index.ts";
import type { PaletteSource } from "../palette/index.ts";
import type { NotificationsController } from "./notifications.svelte.ts";

// How long a snooze can last; none lasts until notifications are resumed.
const SNOOZES: readonly { id: string; label: string; minutes?: number }[] = [
	{ id: "30", label: "30 minutes", minutes: 30 },
	{ id: "60", label: "1 hour", minutes: 60 },
	{ id: "240", label: "4 hours", minutes: 240 },
	{ id: "resume", label: "Until I resume them" },
];

const snoozeSource = (
	notifications: NotificationsController,
): PaletteSource => ({
	label: "Snooze notifications",
	placeholder: "Snooze notifications for…",
	items: (query) =>
		SNOOZES.filter(({ label }) =>
			label.toLowerCase().includes(query.toLowerCase()),
		).map(({ id, label }) => ({ id, label })),
	empty: () => "No such length",
	accept: (item) => {
		const found = SNOOZES.find(({ id }) => id === item.id);
		if (found !== undefined) notifications.snooze(found.minutes);
	},
});

export const notificationCommands = (
	notifications: NotificationsController,
	pick: (source: PaletteSource) => void,
): Command[] => [
	{
		id: "notifications.snooze",
		title: "Snooze notifications",
		category: "Notifications",
		run: () => pick(snoozeSource(notifications)),
	},
	{
		id: "notifications.resume",
		title: "Resume notifications",
		category: "Notifications",
		enabled: () => notifications.snoozed,
		run: notifications.resume,
	},
];
