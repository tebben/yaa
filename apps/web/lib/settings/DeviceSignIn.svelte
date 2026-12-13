<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import type { DeviceSignIn } from "@yaa/contracts/connectors";
import { Button, Icon } from "@yaa/ui";

// A sign-in that waits on the user at the service's page: the code to enter
// there, the page, and how long the code holds; once it expired, a way to
// get a new one.
let {
	device,
	oncopy,
	onrenew,
}: {
	device: DeviceSignIn;
	oncopy(code: string): void;
	onrenew(): void;
} = $props();

const SECOND_MS = 1000;
const COPIED_MS = 2000;
let now = $state(Date.now());
let copied = $state(false);
$effect(() => {
	const timer = setInterval(() => {
		now = Date.now();
	}, SECOND_MS);
	return () => clearInterval(timer);
});
const expired = $derived(device.expiresAt <= now);
const until = $derived(
	new Date(device.expiresAt).toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
	}),
);
const copy = () => {
	oncopy(device.code);
	copied = true;
	setTimeout(() => {
		copied = false;
	}, COPIED_MS);
};
</script>

<div class="flex flex-col gap-2 rounded-panel bg-surface p-3">
	{#if expired}
		<div class="flex items-center gap-3">
			<p class="flex-1 text-sm text-text-soft">
				The code expired before you signed in.
			</p>
			<Button onclick={onrenew}>Get a new code</Button>
		</div>
	{:else}
		<p class="text-sm text-text-soft">
			Open the sign-in page, enter this code and sign in there. The code holds
			until {until}.
		</p>
		<div class="flex items-center gap-3">
			<span class="font-mono text-lg tracking-widest text-text select-text"
				>{device.code}</span
			>
			<Button onclick={copy}>{copied ? "Copied" : "Copy code"}</Button>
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
		<p class="flex items-center gap-1.5 text-sm text-text-muted">
			<Icon icon={LoaderCircle} spin class="size-3.5" />
			Waiting for you to sign in. yaa checks every 3 seconds.
		</p>
	{/if}
</div>
