<script lang="ts">
import { FileIcon } from "@yaa/ui";
import { compactFolder } from "./change-rows.ts";

// A file in a list row: its icon, its name, and a muted note after it, which
// gives way first.
let { path, note }: { path: string; note?: string } = $props();
const name = $derived(path.slice(path.lastIndexOf("/") + 1));
const folder = $derived(path.slice(0, Math.max(path.lastIndexOf("/"), 0)));
</script>

<FileIcon {path} class="size-3.5 shrink-0" />
<span class="name">{name}</span>
<span class="note">{note ?? compactFolder(folder)}</span>

<style>
.name,
.note {
	overflow: hidden;
	text-overflow: ellipsis;
}

.name {
	flex: 0 1 auto;
	min-width: 0;
	color: var(--color-text);
}

.note {
	flex: 1 1000 0;
	min-width: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
