<script lang="ts">
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import GraphPanel from "./GraphPanel.svelte";

// The commit graph on a project's overview starts on all branches
// (docs/spec/06-git-review-pr.md).
let { panel }: ProjectPanelProps = $props();
</script>

<GraphPanel {panel} defaultScope="all" />
