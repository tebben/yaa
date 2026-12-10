import { onDestroy, untrack } from "svelte";

// Where a view keeps what it stores, as a plugin's view storage does.
type DraftStorage = {
	get(key: string): Promise<unknown>;
	set(key: string, value: unknown): Promise<void>;
};

// How long after the last keystroke the text is written.
const SAVE_AFTER_MS = 200;

// Text the user types that a reload of the view keeps: read from `storage`
// under `key`, unless the user typed first, and written a moment after each
// change and when the view closes. Empty text is stored as none. When `key`
// changes, the text for the old one is written and the new one's read; while
// it is undefined, nothing is stored. Call while the component sets up.
export const createStoredDraft = (
	storage: DraftStorage,
	key: () => string | undefined,
	failed: (error: unknown) => void,
) => {
	let text = $state("");
	let typed = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stored: string | undefined;
	const save = () => {
		clearTimeout(timer);
		timer = undefined;
		if (stored === undefined) return;
		storage.set(stored, text === "" ? undefined : text).catch(failed);
	};
	$effect.pre(() => {
		const next = key();
		untrack(() => {
			if (next === stored) return;
			if (timer !== undefined) save();
			stored = next;
			text = "";
			typed = false;
			if (next === undefined) return;
			void storage.get(next).then((value) => {
				if (stored === next && !typed && typeof value === "string") {
					text = value;
				}
			}, failed);
		});
	});
	onDestroy(() => {
		if (timer !== undefined) save();
	});
	return {
		get text() {
			return text;
		},
		// `now` writes at once, as for text set by a command rather than typed.
		set(next: string, now = false) {
			text = next;
			typed = true;
			if (now) save();
			else {
				clearTimeout(timer);
				timer = setTimeout(save, SAVE_AFTER_MS);
			}
		},
	};
};
