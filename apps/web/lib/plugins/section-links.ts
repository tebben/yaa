import type { Disposable } from "@yaa/contracts/protocol";
import { SvelteMap } from "svelte/reactivity";

type Listener = (path: string) => void;

// The page a mounted section shows, and whether it takes the place of the
// one before it in navigation history rather than adding one.
export type SectionPage = { path: string; replace: boolean };

// The paths of plugin sections' pages (docs/spec/03-plugins.md, Links): those
// yaa links and navigation history send a section, and the one each mounted
// section says it shows. A section mounts after it is shown, so a path waits
// for it, the latest only; a mounted one hears each path at once.
export const createSectionLinks = () => {
	const waiting = new Map<string, string>();
	const listeners = new Map<string, Listener>();
	// Reactive: navigation history records a section's page as it changes.
	const shown = new SvelteMap<string, SectionPage>();

	return {
		send(section: string, path: string) {
			const listener = listeners.get(section);
			if (listener === undefined) waiting.set(section, path);
			else listener(path);
		},
		// The section's view hears its paths, one waiting first.
		watch(section: string, listener: Listener): Disposable {
			listeners.set(section, listener);
			const path = waiting.get(section);
			waiting.delete(section);
			if (path !== undefined) listener(path);
			return {
				dispose() {
					if (listeners.get(section) === listener) listeners.delete(section);
				},
			};
		},
		// The mounted section shows the page `path` names.
		visit(section: string, path: string, replace = false) {
			if (shown.get(section)?.path !== path) {
				shown.set(section, { path, replace });
			}
		},
		// The page the section shows, while it is mounted and has said.
		shown: (section: string): SectionPage | undefined => shown.get(section),
		// The section unmounted: it shows no page until it says again.
		leave(section: string) {
			shown.delete(section);
		},
	};
};

export type SectionLinks = ReturnType<typeof createSectionLinks>;
