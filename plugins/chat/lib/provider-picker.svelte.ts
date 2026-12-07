import type { PluginProvider } from "@yaa/contracts/plugin-manifest";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { Providers } from "./providers.svelte.ts";

type ProviderPickerOptions = {
	providers: Providers;
	// The provider whose chat is starting, if one is.
	starting(): string | undefined;
	onstart(provider: string): void;
	onsignin(provider: string): void;
};

// Keyboard and pointer selection for the new-chat provider list. Selection
// wraps around like the app's menus, and opening from a command focuses the
// pre-selected row without stealing focus on passive mounts.
export const createProviderPicker = ({
	providers,
	starting,
	onstart,
	onsignin,
}: ProviderPickerOptions) => {
	let selected = $state(0);
	let list = $state.raw<HTMLElement>();
	// State, so that asking before the list is mounted runs the effect again.
	let wantedFocus = $state(false);

	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-provider]") ??
			[]),
	];

	const current = $derived(
		providers.listed.length === 0
			? 0
			: Math.min(selected, providers.listed.length - 1),
	);

	const focusRow = (index: number, focusVisible = false) => {
		const button = buttons()[index];
		if (button === undefined) return false;
		selected = index;
		button.focus(focusVisible ? { focusVisible: true } : undefined);
		return true;
	};

	// Focuses the chosen row once both the list and its rows are mounted.
	$effect(() => {
		if (!wantedFocus || list === undefined || providers.listed.length === 0) {
			return;
		}
		const target = current;
		wantedFocus = false;
		void tick().then(() => {
			focusRow(target, true);
		});
	});

	return {
		get selected() {
			return current;
		},
		// Highlights `index`, such as under the pointer or on focus.
		select(index: number) {
			selected = index;
		},
		// Pre-selects `preferred` (when listed) and focuses it once mounted.
		open(preferred?: string) {
			selected =
				preferred === undefined
					? 0
					: Math.max(
							providers.listed.findIndex(({ id }) => id === preferred),
							0,
						);
			wantedFocus = true;
		},
		// Moves through the providers, wrapping around like Menu and Palette.
		step(direction: 1 | -1) {
			const count = providers.listed.length;
			if (count === 0) return;
			const rows = buttons();
			const focused = rows.findIndex(
				(button) => button === document.activeElement,
			);
			const next =
				focused < 0
					? direction > 0
						? current
						: count - 1
					: (focused + count + direction) % count;
			focusRow(next, true);
		},
		first() {
			if (providers.listed.length > 0) focusRow(0, true);
		},
		last() {
			const count = providers.listed.length;
			if (count > 0) focusRow(count - 1, true);
		},
		// Runs the row's action: start when ready, sign in when signed out, or
		// check again when missing or still unknown.
		activate(provider: PluginProvider) {
			if (starting() !== undefined) return;
			const status = providers.status(provider.id);
			if (status?.state === "ready") onstart(provider.id);
			else if (status?.state === "signed-out" && provider.login !== undefined) {
				onsignin(provider.id);
			} else providers.check(provider.id);
		},
		attach: ((element: HTMLElement) => {
			list = element;
			return () => {
				if (list === element) list = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
	};
};

export type ProviderPicker = ReturnType<typeof createProviderPicker>;
