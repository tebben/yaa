<script lang="ts">
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import Stethoscope from "@lucide/svelte/icons/stethoscope";
import X from "@lucide/svelte/icons/x";
import { Icon, IconButton, Kbd, Modal } from "@yaa/ui";
import DoctorRow from "./DoctorRow.svelte";
import type { DoctorController } from "./doctor.svelte.ts";
import { groupTitles } from "./doctor-groups.ts";

// The environment check (docs/spec/11-platform-services.md, First run and
// environment check). R checks again wherever focus is in the dialog.
let { doctor }: { doctor: DoctorController } = $props();

const title = $derived(
	doctor.firstRun ? "Welcome to yaa" : "Environment check",
);
</script>

{#if doctor.open}
	<Modal
		label={title}
		size="medium"
		onclose={doctor.close}
		onkeydown={(event) => {
			if (event.key !== "r" || event.ctrlKey || event.altKey || event.metaKey) {
				return;
			}
			event.preventDefault();
			void doctor.check();
		}}
	>
		<div class="flex items-start gap-3 px-3 pt-3 pb-3">
			<span
				class="flex size-control shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent"
			>
				<Icon icon={Stethoscope} class="size-4" />
			</span>
			<div class="min-w-0 flex-1">
				<h2 class="text-lg font-semibold">{title}</h2>
				<p class="text-sm text-text-soft" role="status">
					{#if doctor.checking}
						Checking git, each agent and each connector's CLI…
					{:else if doctor.problem}
						The check failed: {doctor.problem}
					{:else}
						{doctor.summary}
					{/if}
				</p>
				{#if doctor.firstRun}
					<p class="pt-2 text-sm text-text-soft">
						yaa runs your coding agents with git and your host's CLI. Here is
						what it found on this computer. Open this again any time with Check
						environment in the palette.
					</p>
				{/if}
			</div>
			<IconButton
				icon={RefreshCw}
				label="Check again"
				shortcut={["R"]}
				spinning={doctor.checking}
				disabled={doctor.checking}
				onclick={() => void doctor.check()}
			/>
			<IconButton icon={X} label="Close" onclick={doctor.close} />
		</div>
		<div
			class={[
				"min-h-0 flex-1 overflow-y-auto border-t border-border px-3 pt-1 pb-3",
				doctor.checking && "opacity-60",
			]}
		>
			{#each doctor.groups as { group, rows } (group)}
				<h3
					class="px-3 pt-3 pb-1.5 text-2xs font-medium tracking-wide text-text-muted uppercase"
				>
					{groupTitles[group]}
				</h3>
				<ul class="divide-y divide-border rounded-panel bg-menu">
					{#each rows as row (row.item.id)}
						<DoctorRow
							{row}
							copied={doctor.copied === row.item.id}
							canSignIn={doctor.canSignIn}
							oncopy={() => doctor.copy(row.item)}
							onsignin={() => void doctor.signIn(row.item)}
						/>
					{/each}
				</ul>
			{/each}
		</div>
		<div
			class="flex items-center gap-3 border-t border-border bg-surface px-3 py-2 text-xs text-text-muted"
		>
			<span class="flex items-center gap-1"
				><Kbd keys={["R"]} /> check again</span
			>
			<span class="flex items-center gap-1"><Kbd keys={["Esc"]} /> close</span>
		</div>
	</Modal>
{/if}
