import { SvelteMap } from "svelte/reactivity";

// Dragging a sash changes a layout on every frame; save once it settles.
const SAVE_DELAY_MS = 500;

type StoredPerProjectOptions<T> = {
	read(project: string): Promise<T>;
	write(project: string, value: T): Promise<unknown>;
	fail(reason: unknown): void;
};

// A value core keeps for each project, such as its views or its overview
// layout: read once, then changed here and written a moment after the last
// change.
export const createStoredPerProject = <T>({
	read,
	write,
	fail,
}: StoredPerProjectOptions<T>) => {
	const values = new SvelteMap<string, T>();
	const loading = new Map<string, Promise<void>>();
	const timers = new Map<string, ReturnType<typeof setTimeout>>();

	const save = (project: string) => {
		clearTimeout(timers.get(project));
		timers.delete(project);
		const value = values.get(project);
		if (value !== undefined) write(project, value).catch(fail);
	};

	return {
		// The project's value; undefined until core has answered.
		get: (project: string) => values.get(project),
		has: (project: string) => values.has(project),
		// Reads the project's value once; a read that failed is tried again.
		load(project: string) {
			let request = loading.get(project);
			if (request === undefined) {
				request = read(project).then(
					(value) => {
						values.set(project, value);
					},
					(reason: unknown) => {
						loading.delete(project);
						throw reason;
					},
				);
				loading.set(project, request);
			}
			return request;
		},
		// Changes the value here only, for what core is told some other way.
		set(project: string, value: T) {
			values.set(project, value);
		},
		// Changes the value and writes it once changes settle, or at once.
		change(project: string, value: T, now = false) {
			values.set(project, value);
			clearTimeout(timers.get(project));
			if (now) save(project);
			else
				timers.set(
					project,
					setTimeout(() => save(project), SAVE_DELAY_MS),
				);
		},
		// The projects read or being read.
		projects: () => [...loading.keys()],
		// Drops the project's value with any write still to come: core dropped
		// it too.
		forget(project: string) {
			loading.delete(project);
			values.delete(project);
			clearTimeout(timers.get(project));
			timers.delete(project);
		},
	};
};
