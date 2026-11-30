<script lang="ts">
import Counter from "./lib/Counter.svelte";
import { greet } from "./lib/greet.ts";
import { todos } from "./lib/store.svelte.ts";

let name = $state("world");
const greeting = $derived(greet(name));
</script>

<main>
	<h1>{greeting}</h1>
	<input bind:value={name} aria-label="Name" />
	<Counter start={1} />
	<ul>
		{#each todos.all as todo (todo.id)}
			<li class={{ done: todo.done }}>
				<button type="button" onclick={() => todos.toggle(todo.id)}>
					{todo.title}
				</button>
			</li>
		{:else}
			<li>Nothing to do.</li>
		{/each}
	</ul>
</main>

<style>
main {
	max-width: 40rem;
	margin: 2rem auto;
}

.done {
	text-decoration: line-through;
}
</style>
