<script lang="ts">
import type { Attachment } from "svelte/attachments";
import type { SpeechBubble } from "./mascot.svelte.ts";

// What Yap says, in a bubble with a tail pointing at Yap; `speech` measures
// it to keep it inside the window.
let {
	bubble,
	speech,
}: { bubble: SpeechBubble; speech: Attachment<HTMLElement> } = $props();
</script>

<p
	class={["bubble", { below: bubble.below }]}
	style:left="{bubble.left}px"
	style:top="{bubble.top}px"
	style:--tail="{bubble.tail}px"
	{@attach speech}
>
	{bubble.text}
</p>

<style>
.bubble {
	position: fixed;
	max-width: calc(var(--spacing-4) * 14);
	margin: 0;
	padding: var(--spacing-1) var(--spacing-2);
	border: var(--spacing-0_5) solid var(--color-tone-blue);
	background: var(--color-chrome);
	color: var(--color-text);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	white-space: pre-wrap;
	pointer-events: none;
}

/* The tail: a square turned on its corner, half over the border. */
.bubble::after {
	content: "";
	position: absolute;
	left: calc(var(--tail) - var(--spacing-1));
	bottom: calc(var(--spacing-1) * -1 - var(--spacing-0_5));
	width: var(--spacing-2);
	height: var(--spacing-2);
	border-right: var(--spacing-0_5) solid var(--color-tone-blue);
	border-bottom: var(--spacing-0_5) solid var(--color-tone-blue);
	background: var(--color-chrome);
	rotate: 45deg;
}

.bubble.below::after {
	top: calc(var(--spacing-1) * -1 - var(--spacing-0_5));
	bottom: auto;
	rotate: 225deg;
}
</style>
