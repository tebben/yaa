<script lang="ts">
let { class: className = "size-4.5" }: { class?: string } = $props();
</script>

<svg class={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
	<path
		d="M5 5L12 13L8.5 21M17.29 6.96L12 13"
		class="stroke-current"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
	<circle cx="5" cy="5" r="2.4" class="fill-current" />
	<circle cx="19" cy="5" r="2.4" class="stroke-accent" stroke-width="1.8" />
</svg>
