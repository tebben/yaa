<script lang="ts">
// An image, whole within the view, on a dark ground.
let { url, name }: { url: string; name: string } = $props();
</script>

<div class="ground">
	<img src={url} alt={name}>
</div>

<style>
.ground {
	display: flex;
	flex: 1;
	align-items: center;
	justify-content: center;
	min-height: 0;
	padding: var(--spacing-4_5);
	overflow: auto;
	background: var(--color-chrome);
}
img {
	max-width: 100%;
	max-height: 100%;
	object-fit: contain;
	box-shadow: var(--shadow-overlay);
}
</style>
