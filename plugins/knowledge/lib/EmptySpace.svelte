<script lang="ts">
import {
	ClipboardPaste,
	Cloud,
	FileUp,
	FolderSync,
	GitPullRequest,
	Upload,
} from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Kbd } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A space with nothing in it: the ways to add to it, last a folder of each
// files connector. Files dropped on it upload; text pasted becomes a
// document, a pasted link its web page.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();

const paste = (event: ClipboardEvent) => {
	if (keys.sheet !== undefined) return;
	const target = event.target;
	if (
		target instanceof HTMLInputElement ||
		target instanceof HTMLTextAreaElement
	)
		return;
	const text = event.clipboardData?.getData("text/plain").trim() ?? "";
	if (text === "") return;
	event.preventDefault();
	if (/^https?:\/\/\S+$/.test(text)) void knowledge.addUrl(space.id, text);
	else keys.sheet = { kind: "paste", text };
};
</script>

<svelte:window onpaste={paste} />

<div class="empty">
	<div class="drop">
		<span class="big"><FileUp size={24} /></span>
		<h2>Add documents</h2>
		<p>Drop files here, or:</p>
		<div class="ways">
			<button
				type="button"
				class="way main"
				onclick={() => void knowledge.uploadFiles(space.id)}
			>
				<span class="head"
					><Upload size={14} />Upload files<Kbd
						keys={keys.keys("knowledge.upload")}
					/></span
				>
				<span class="note">PDF, Markdown, images, text, code</span>
			</button>
			<button
				type="button"
				class="way"
				onclick={() =>
					(keys.sheet = { kind: "folder", of: { kind: "folder" } })}
			>
				<span class="head"><FolderSync size={14} />Add folder</span>
				<span class="note">Sync or one-time import</span>
			</button>
			<button
				type="button"
				class="way"
				onclick={() => keys.chooseSource(false)}
			>
				<span class="head"
					><GitPullRequest size={14} />Follow issues or PRs</span
				>
				<span class="note">GitHub, GitLab, Jira</span>
			</button>
			{#each knowledge.drives as drive (drive.id)}
				<button
					type="button"
					class="way"
					onclick={() => keys.addDriveFolder(drive)}
				>
					<span class="head"><Cloud size={14} />{drive.title} folder</span>
					<span class="note">Sync, then move or trash</span>
				</button>
			{/each}
		</div>
		<p class="paste">
			<ClipboardPaste size={12} />Paste text or a link with
			<Kbd keys={["Ctrl", "V"]} />
		</p>
	</div>
</div>

<style>
.empty {
	display: flex;
	flex: 1;
	align-items: center;
	justify-content: center;
	padding: var(--spacing-4);
	border-radius: var(--radius-panel);
	background: var(--color-surface);
}
.drop {
	width: 100%;
	max-width: var(--spacing-add-card);
	padding: var(--spacing-4_5) var(--spacing-4_5) var(--spacing-4);
	border: 1px dashed var(--color-border-strong);
	border-radius: var(--radius-composer);
	text-align: center;
}
.big {
	display: grid;
	place-items: center;
	width: calc(var(--spacing-control) * 1.7);
	height: calc(var(--spacing-control) * 1.7);
	margin: var(--spacing-2) auto var(--spacing-3);
	border-radius: var(--radius-overlay);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
h2 {
	margin: 0 0 var(--spacing-1);
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
p {
	margin: 0 0 var(--spacing-4_5);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.ways {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: var(--spacing-2);
	text-align: left;
}
.way {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	color: var(--color-text);
	font: inherit;
	text-align: left;
	cursor: pointer;
}
.way:hover {
	background: var(--color-hover);
}
.main {
	border-color: var(--color-focus);
	background: var(--color-accent-soft);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	font-weight: var(--font-weight-medium);
}
.head :global(kbd:first-of-type) {
	margin-left: auto;
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.paste {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-1_5);
	margin: var(--spacing-3_5) 0 var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
