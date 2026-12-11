import type { ProviderQuota } from "@yaa/contracts/providers";
import type { SubscriptionLimits } from "@yaa/plugin-api/ui";
import { createClock } from "@yaa/ui";
import { SvelteSet } from "svelte/reactivity";
import { limitNotice } from "./limit-notice.ts";

// The notice above the composer of a limit the shown chat is close to. A
// warning the user hid stays hidden until its window starts over; a limit
// reached cannot be hidden.
export const createLimitStrip = (
	quota: SubscriptionLimits,
	chat: () => { provider: string; model: string | undefined } | undefined,
) => {
	let providers = $state.raw<readonly ProviderQuota[]>([]);
	const hidden = new SvelteSet<string>();
	const clock = createClock();

	// Limits that cannot be read leave the composer as it is: the footer's
	// card says why.
	quota.watch(
		(read) => {
			providers = read.providers;
		},
		() => {
			providers = [];
		},
	);

	const notice = $derived.by(() => {
		const shown = chat();
		return shown && limitNotice(providers, shown, clock.now);
	});

	return {
		get notice() {
			return notice?.level === "warning" && hidden.has(notice.key)
				? undefined
				: notice;
		},
		hide() {
			if (notice?.level === "warning") hidden.add(notice.key);
		},
	};
};
