<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import type { DeviceSignIn } from "@yaa/contracts/connectors";
import { Button, Icon } from "@yaa/ui";

// A sign-in that waits on the user at the service's page: the code to enter
// there, the page, and how long the code holds.
let { device, oncopy }: { device: DeviceSignIn; oncopy(code: string): void } =
	$props();

const until = $derived(
	new Date(device.expiresAt).toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
	}),
);
</script>

<div class="flex flex-col gap-2 rounded-panel bg-surface p-3">
	<p class="text-sm text-text-soft">
		Open the sign-in page, enter this code and sign in there. yaa checks every
		few seconds and connects once you are done. The code holds until {until}.
	</p>
	<div class="flex items-center gap-3">
		<span class="font-mono text-lg tracking-widest text-text select-text"
			>{device.code}</span
		>
		<Button onclick={() => oncopy(device.code)}>Copy code</Button>
		<a
			class="flex items-center gap-1 text-sm text-accent hover:underline"
			href={device.url}
			target="_blank"
			rel="noreferrer"
		>
			<Icon icon={ExternalLink} class="size-3.5" />
			{device.url}
		</a>
	</div>
</div>
