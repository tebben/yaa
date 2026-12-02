<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDot from "@lucide/svelte/icons/circle-dot";
import { Icon } from "@yaa/ui";

// An issue's state as an icon in its colour: a dot in green while it is open,
// a check in purple once it is closed.
let {
	closed,
	class: className,
}: { closed: boolean; class?: string | undefined } = $props();
</script>

<Icon
	icon={closed ? CircleCheck : CircleDot}
	class={`${closed ? "text-tone-purple" : "text-tone-green"} ${className ?? ""}`}
/>
