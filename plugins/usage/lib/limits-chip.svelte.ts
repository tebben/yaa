import { errorMessage } from "@yaa/contracts/errors";
import type { WorktreeQuota } from "@yaa/contracts/usage-protocol";
import type { FooterItemContext } from "@yaa/plugin-api/ui";
import { ago, createClock } from "@yaa/ui";
import { limitCards, limitChip } from "./limits.ts";
import { createProviderTitles } from "./provider-titles.svelte.ts";

// What the footer chip and its card show of the subscription limits on the
// worktree's machine.
export const createLimitsChip = ({ quota, providers }: FooterItemContext) => {
	let read = $state.raw<WorktreeQuota>();
	let problem = $state<string>();
	let refreshing = $state(false);
	const titles = createProviderTitles(providers);
	const clock = createClock();

	quota.watch(
		(next) => {
			read = next;
			problem = undefined;
		},
		(reason) => {
			problem = errorMessage(reason);
		},
	);

	// When the limits shown were read: the oldest of them.
	const at = $derived(
		read?.providers.flatMap((entry) =>
			entry.state === "read" ? [entry.at] : [],
		) ?? [],
	);

	return {
		// Shown while some agent on the machine reports limits.
		get shown() {
			return read !== undefined && read.providers.length > 0;
		},
		get machine() {
			return read?.host ?? "this machine";
		},
		get chip() {
			return read && limitChip(read, titles.title, clock.now);
		},
		get cards() {
			return read ? limitCards(read, titles.title, clock.now) : [];
		},
		get updated() {
			return at.length === 0
				? undefined
				: `Updated ${ago(Math.min(...at), clock.now)}`;
		},
		get problem() {
			return problem;
		},
		get refreshing() {
			return refreshing;
		},
		async refresh() {
			refreshing = true;
			try {
				await quota.refresh();
				problem = undefined;
			} catch (reason) {
				problem = errorMessage(reason);
			} finally {
				refreshing = false;
			}
		},
	};
};
