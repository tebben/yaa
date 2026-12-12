<script lang="ts">
import Play from "@lucide/svelte/icons/play";
import {
	type NotificationSound,
	notificationSound,
	SOUND_LABELS,
} from "@yaa/contracts/notifications";
import { IconButton, Select } from "@yaa/ui";

// A sound setting: the sounds in a list, and a button that plays the one
// chosen.
let {
	value,
	label,
	disabled,
	onchange,
	play,
}: {
	value: string;
	label: string;
	disabled: boolean;
	onchange: (value: NotificationSound) => void;
	play: (sound: NotificationSound) => void;
} = $props();

const options = notificationSound.options.map((sound) => ({
	value: sound,
	label: SOUND_LABELS[sound],
}));
const chosen = $derived(notificationSound.safeParse(value));
</script>

<div class="flex items-center gap-1">
	<IconButton
		icon={Play}
		label="Play"
		disabled={disabled || !chosen.success || chosen.data === "none"}
		onclick={() => {
			if (chosen.success) play(chosen.data);
		}}
	/>
	<div class="w-field">
		<Select
			{value}
			{options}
			{label}
			{disabled}
			onchange={(next) => {
				const sound = notificationSound.safeParse(next);
				if (sound.success) {
					onchange(sound.data);
					play(sound.data);
				}
			}}
		/>
	</div>
</div>
