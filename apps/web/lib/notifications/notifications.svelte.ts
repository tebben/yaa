import { errorMessage } from "@yaa/contracts/errors";
import type { NotificationsState } from "@yaa/contracts/notifications";
import type { CoreConnection } from "../core-connection.ts";
import type { SoundPlayer } from "./sounds.ts";

type NotificationsOptions = {
	core: CoreConnection;
	player: SoundPlayer;
	// Opens a yaa link: a clicked notification's, or one the OS handed yaa.
	openLink(link: string): void;
	report(message: string): void;
};

// The window's part in OS notifications (docs/spec/11-platform-services.md):
// it plays the sound of each one core showed, opens the link of one clicked,
// and snoozes them.
export const createNotifications = ({
	core: { client, onRestart },
	player,
	openLink,
	report,
}: NotificationsOptions) => {
	let state = $state<NotificationsState>({ snoozed: null });

	const failed = (reason: unknown) =>
		report(`Notifications: ${errorMessage(reason)}`);
	client.subscribe("notifications.shown", ({ sound, volume }) =>
		player.play(sound, volume),
	);
	client.subscribe("links.opened", ({ link }) => openLink(link));
	client.subscribe("notifications.changed", (next) => {
		state = next;
	});
	// Read at start and again from a restarted core, which forgot the snooze.
	const read = () => {
		client.request("notifications.get", {}).then((result) => {
			state = result;
		}, failed);
	};
	read();
	onRestart(read);

	return {
		get snoozed() {
			return state.snoozed !== null;
		},
		// For so many minutes, or without them until resumed.
		snooze(minutes: number | undefined) {
			client
				.request(
					"notifications.snooze",
					minutes === undefined ? {} : { minutes },
				)
				.catch(failed);
		},
		resume() {
			client.request("notifications.resume", {}).catch(failed);
		},
	};
};

export type NotificationsController = ReturnType<typeof createNotifications>;
