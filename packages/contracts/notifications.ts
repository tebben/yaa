// OS notifications for worktrees that need you
// (docs/spec/11-platform-services.md,
// docs/decisions/0126-os-notifications.md). Core decides what to notify,
// Electron main shows it, and the window plays its sound.
import * as z from "zod";
import { STATE_LABELS, worktreeState } from "./worktree-state.ts";

// What notifies: a worktree entering one of four states, or its request's
// checks finishing.
export const notificationEvent = z.enum([
	"attention",
	"error",
	"unread",
	"done",
	"checks",
]);

export type NotificationEvent = z.infer<typeof notificationEvent>;

// What each event is called on the settings pages.
export const EVENT_LABELS: Record<NotificationEvent, string> = {
	attention: STATE_LABELS.attention,
	error: STATE_LABELS.error,
	unread: STATE_LABELS.unread,
	done: STATE_LABELS.done,
	checks: "Checks finished",
};

// The sounds the window makes in code, and none.
export const notificationSound = z.enum([
	"chime",
	"pop",
	"blip",
	"yap",
	"none",
]);

export type NotificationSound = z.infer<typeof notificationSound>;

export const SOUND_LABELS: Record<NotificationSound, string> = {
	chime: "Chime",
	pop: "Pop",
	blip: "Blip",
	yap: "Yap",
	none: "None",
};

// Where a project's config turns an event on or off for itself; without
// the key the app's setting applies.
export const notifyKey = (event: NotificationEvent) => `notify.${event}`;

// What a project's config says of each event, where it says anything.
export const readNotifyOverrides = (
	config: Readonly<Record<string, unknown>>,
): Partial<Record<NotificationEvent, boolean>> =>
	Object.fromEntries(
		notificationEvent.options.flatMap((event) => {
			const value = config[notifyKey(event)];
			return typeof value === "boolean" ? [[event, value]] : [];
		}),
	);

// A notification core asks main to show, one per worktree. `state` colours
// the icon's ring.
export const notification = z.object({
	worktree: z.string(),
	title: z.string(),
	body: z.string(),
	state: worktreeState,
});

export type Notification = z.infer<typeof notification>;

// Whether notifications are snoozed: `null` when not, and with no `until`
// until they are resumed.
export const notificationsState = z.object({
	snoozed: z.object({ until: z.number().optional() }).nullable(),
});

export type NotificationsState = z.infer<typeof notificationsState>;

export const notificationRequests = {
	"notifications.get": { params: z.object({}), result: notificationsState },
	// Snoozes for so many minutes, or without them until resumed.
	"notifications.snooze": {
		params: z.object({ minutes: z.number().int().positive().optional() }),
		result: z.object({}),
	},
	"notifications.resume": { params: z.object({}), result: z.object({}) },
};

export const notificationEvents = {
	"notifications.changed": notificationsState,
	// A notification showed: the window plays the sound.
	"notifications.shown": z.object({
		sound: notificationSound,
		// From 0 to 100.
		volume: z.number(),
	}),
	// A notification was clicked: the window opens its worktree.
	"notifications.opened": z.object({ worktree: z.string() }),
};
