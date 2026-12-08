<script lang="ts">
import Circle from "@lucide/svelte/icons/circle";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleMinus from "@lucide/svelte/icons/circle-minus";
import CircleSlash from "@lucide/svelte/icons/circle-slash";
import CircleX from "@lucide/svelte/icons/circle-x";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import type { CheckStatus } from "@yaa/contracts/source-control";
import Icon from "./Icon.svelte";

// A check's status as an icon, each its own shape so it does not lean on
// colour: a check, a cross, an arc that turns while it runs, a hollow dot
// while it waits, a slash when it was skipped, a minus when it was cancelled.
let {
	status,
	class: className,
}: { status: CheckStatus; class?: string | undefined } = $props();

const looks = {
	passed: { icon: CircleCheck, tone: "text-tone-green" },
	failed: { icon: CircleX, tone: "text-tone-red" },
	running: { icon: LoaderCircle, tone: "text-tone-blue" },
	queued: { icon: Circle, tone: "text-text-muted" },
	cancelled: { icon: CircleMinus, tone: "text-text-muted" },
	skipped: { icon: CircleSlash, tone: "text-text-muted" },
} as const;
const look = $derived(looks[status]);
</script>

<Icon
	icon={look.icon}
	spin={status === "running"}
	class={`${look.tone} ${className ?? ""}`}
/>
