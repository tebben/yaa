<script lang="ts">
// A ticket's status in the colour of its category: muted while it is to do,
// blue in progress, green once done. The words say it too.
let {
	name,
	category,
}: { name: string; category: "todo" | "in-progress" | "done" | undefined } =
	$props();
</script>

<span class={["pill", category ?? "todo"]}>{name}</span>

<style>
.pill {
	flex: none;
	max-width: 10rem;
	padding: 0 var(--spacing-2);
	overflow: hidden;
	border-radius: 9px;
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-3xs);
	font-weight: var(--font-weight-medium);
	line-height: 18px;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.in-progress {
	background: color-mix(in srgb, var(--color-tone-blue) 14%, transparent);
	color: var(--color-tone-blue);
}
.done {
	background: color-mix(in srgb, var(--color-tone-green) 14%, transparent);
	color: var(--color-tone-green);
}
</style>
