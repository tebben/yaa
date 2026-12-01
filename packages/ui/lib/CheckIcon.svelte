<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDashed from "@lucide/svelte/icons/circle-dashed";
import CircleSlash from "@lucide/svelte/icons/circle-slash";
import CircleX from "@lucide/svelte/icons/circle-x";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import type { CheckStatus } from "@yaa/contracts/source-control";
import Icon from "./Icon.svelte";

// A check's status as an icon: a check, a cross, an arc that turns while it
// runs, a dashed circle while it waits, a slash when it did not run. The shape
// says it as much as the colour does.
let {
	status,
	class: className,
}: { status: CheckStatus; class?: string | undefined } = $props();

const looks = {
	passed: { icon: CircleCheck, tone: "text-tone-green" },
	failed: { icon: CircleX, tone: "text-tone-red" },
	running: { icon: LoaderCircle, tone: "animate-spin text-tone-blue" },
	queued: { icon: CircleDashed, tone: "text-text-muted" },
	cancelled: { icon: CircleSlash, tone: "text-text-muted" },
	skipped: { icon: CircleSlash, tone: "text-text-muted" },
} as const;
const look = $derived(looks[status]);
</script>

<Icon icon={look.icon} class={`${look.tone} ${className ?? ""}`} />
