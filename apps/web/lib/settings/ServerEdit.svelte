<script lang="ts">
import type { ModelServer } from "@yaa/contracts/model-servers";
import { onDestroy } from "svelte";
import ServerFormView from "./ServerFormView.svelte";
import { createServerForm } from "./server-form.svelte.ts";
import type { ServersController } from "./servers.svelte.ts";

// The form of a model server to add, without `server`, or to change.
let {
	servers,
	server,
	ondone,
}: {
	servers: ServersController;
	server?: ModelServer;
	ondone: () => void;
} = $props();

// The form keeps what was typed while it shows, so it reads the props once.
const form = (() => createServerForm(servers, server, ondone))();
onDestroy(form.dispose);
</script>

<ServerFormView
	{form}
	oncancel={ondone}
	{...server === undefined ? {} : { onremove: () => void form.remove() }}
/>
