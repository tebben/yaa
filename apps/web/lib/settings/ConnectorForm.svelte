<script lang="ts">
import type { ConnectorAuth } from "@yaa/contracts/plugin-manifest";
import { Button, TextField } from "@yaa/ui";
import { SvelteMap } from "svelte/reactivity";

// Inline credential form for form-authenticated connectors (e.g. Jira Cloud).
let {
	auth,
	busy,
	error,
	onsubmit,
	oncancel,
}: {
	auth: Extract<ConnectorAuth, { kind: "form" }>;
	busy: boolean;
	error: string | undefined;
	onsubmit: (values: Record<string, string>) => void;
	oncancel: () => void;
} = $props();

const formId = $props.id();
const values = new SvelteMap<string, string>();
const fieldType = (kind: "text" | "secret" | "url") =>
	kind === "secret" ? "password" : kind;
const inputId = (key: string) => `${formId}-${key}`;

const submit = (event: SubmitEvent) => {
	event.preventDefault();
	const collected: Record<string, string> = {};
	for (const field of auth.fields) {
		collected[field.key] = values.get(field.key) ?? "";
	}
	onsubmit(collected);
};
</script>

<form class="flex flex-col gap-3 border-t border-border pt-3" onsubmit={submit}>
	{#each auth.fields as field (field.key)}
		<div class="flex flex-col gap-1">
			<label for={inputId(field.key)} class="text-sm font-medium text-text">
				{field.label}
			</label>
			<TextField
				id={inputId(field.key)}
				type={fieldType(field.kind)}
				value={values.get(field.key) ?? ""}
				placeholder={field.placeholder}
				required={field.required}
				disabled={busy}
				oninput={(event) => values.set(field.key, event.currentTarget.value)}
			/>
			{#if field.description}
				<span class="text-sm text-text-muted">{field.description}</span>
			{/if}
		</div>
	{/each}
	{#if error}
		<p class="text-sm text-state-attention" role="alert">{error}</p>
	{/if}
	<div class="flex items-center gap-2">
		<Button type="submit" variant="primary" disabled={busy}>
			{auth.submitLabel ?? "Connect"}
		</Button>
		<Button disabled={busy} onclick={oncancel}>Cancel</Button>
	</div>
</form>
