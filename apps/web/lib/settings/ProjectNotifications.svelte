<script lang="ts">
import {
	EVENT_LABELS,
	type NotificationEvent,
	notificationEvent,
} from "@yaa/contracts/notifications";
import { coreSettings } from "@yaa/contracts/settings";
import { Select } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { SettingsValues } from "./settings.svelte.ts";

// The project's Notifications section: each event on or off for the
// project, or as the app's setting has it (docs/spec/11-platform-services.md).
let {
	project,
	connectors,
	chosen,
	values,
}: {
	project: string;
	connectors: ProjectConnectors;
	chosen: Partial<Record<NotificationEvent, boolean>>;
	// The app's settings.
	values: SettingsValues | undefined;
} = $props();

// With notifications off in the app, no project's choice notifies.
const on = $derived(
	coreSettings["notifications.enabled"].parse(
		values?.["notifications.enabled"],
	),
);
const appSetting = (event: NotificationEvent) => {
	const key = `notifications.${event}` as const;
	return coreSettings[key].parse(values?.[key]) ? "On" : "Off";
};
const optionsOf = (event: NotificationEvent) => [
	{ value: "", label: `App setting (${appSetting(event)})` },
	{ value: "on", label: "On" },
	{ value: "off", label: "Off" },
];
const choiceOf = (event: NotificationEvent) => {
	const choice = chosen[event];
	if (choice === undefined) return "";
	return choice ? "on" : "off";
};
</script>

<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">Notifications</h2>
	<div class="divide-y divide-border rounded-panel bg-menu">
		{#each notificationEvent.options as event (event)}
			<div class="yaa-row flex items-center gap-3 px-3 py-2.5">
				<p class={["min-w-0 flex-1", on ? "text-text" : "text-text-muted"]}>
					{EVENT_LABELS[event]}
				</p>
				<div class="w-field shrink-0" data-nav-primary>
					<Select
						label={EVENT_LABELS[event]}
						disabled={!on}
						value={choiceOf(event)}
						options={optionsOf(event)}
						onchange={(value) =>
							connectors.setNotify(
								project,
								event,
								value === "" ? undefined : value === "on",
							)}
					/>
				</div>
			</div>
		{/each}
	</div>
</section>
