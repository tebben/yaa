import type { Disposable } from "@yaa/contracts/protocol";

type Listener = (path: string) => void;

// The paths of yaa links to plugin sections (docs/spec/03-plugins.md,
// Links). A section mounts after it is shown, so a path waits for it, the
// latest only; a mounted one hears each path at once.
export const createSectionLinks = () => {
	const waiting = new Map<string, string>();
	const listeners = new Map<string, Listener>();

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
	};
};

export type SectionLinks = ReturnType<typeof createSectionLinks>;
