<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import type { ConnectorAuth } from "@yaa/contracts/plugin-manifest";
import { Button, Icon, TextField } from "@yaa/ui";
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
	// Leaves the form; without it the form stays until signed in.
	oncancel?: () => void;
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

<form class="flex flex-col gap-3" onsubmit={submit}>
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
		{#each auth.fields as field (field.key)}
			<label for={inputId(field.key)} class="text-sm text-text-soft">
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
			{#if field.description || field.link}
				<p class="col-start-2 flex flex-wrap gap-x-3 text-sm text-text-muted">
					{#if field.link}
						<a
							class="inline-flex items-center gap-1 text-accent hover:underline"
							href={field.link.url}
							target="_blank"
							rel="noreferrer"
						>
							{field.link.label}
							<Icon icon={ExternalLink} class="size-3" />
						</a>
					{/if}
					{#if field.description}
						<span>{field.description}</span>
					{/if}
				</p>
			{/if}
		{/each}
	</div>
	{#if error}
		<p class="text-sm text-state-attention" role="alert">{error}</p>
	{/if}
	<div class="flex items-center gap-2">
		<Button type="submit" variant="primary" disabled={busy}>
			{auth.submitLabel ?? "Sign in"}
		</Button>
		{#if oncancel}
			<Button disabled={busy} onclick={oncancel}>Cancel</Button>
		{/if}
	</div>
</form>
