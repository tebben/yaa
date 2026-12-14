import { join } from "node:path";
import type { Logger } from "@yaa/contracts/log";
import {
	type CoreSettings,
	coreSettings,
	type SettingChange,
	type SettingDefinitions,
	type SettingLayer,
	type SettingsAt,
	type SettingsState,
	valuesAt,
} from "@yaa/contracts/settings";
import * as z from "zod";
import { editSettingsText, migrateSettingsText } from "./edit-settings-text.ts";
import { createLayerFiles } from "./layer-files.ts";
import { isLayered, resolveSettings } from "./resolve-settings.ts";
import { watchSettingsFile } from "./watch-settings-file.ts";

export type Settings<D extends SettingDefinitions = SettingDefinitions> = {
	current(): SettingsState;
	// Called after a save changes what any of the files resolves to.
	onChange(listener: (state: SettingsState) => void): void;
	// Every setting's value, defaults filled in, for the app or, more
	// specific, for a project or a worktree of it.
	values(at?: SettingsAt): Readonly<Record<string, unknown>>;
	// One of core's settings, as `values` has it.
	get<K extends keyof typeof coreSettings>(
		key: K,
		at?: SettingsAt,
	): CoreSettings[K];
	// Writes a change from the settings page to its file.
	set(change: SettingChange): void;
	// Takes away a project's or worktree's file, once it is gone.
	forget(layer: SettingLayer): void;
	// Replaces the setting definitions (for example after a plugin reloads)
	// and re-resolves the files against them.
	setDefinitions(definitions: D): void;
};

type SettingsOptions<D extends SettingDefinitions> = {
	dir: string;
	// Core's settings and the ones plugins contribute.
	definitions: D;
	// The project a worktree is in, for reading values at a worktree alone.
	projectOf(worktree: string): string | undefined;
	log: Logger;
};

const coreValues = z.object(coreSettings);

// settings.json, and the files of the projects and worktrees that set
// their own values in `projects/` and `worktrees/` beside it: read and
// watched, and written by the settings page
// (docs/spec/11-platform-services.md).
export const createSettings = <D extends SettingDefinitions>({
	dir,
	definitions,
	projectOf,
	log,
}: SettingsOptions<D>): Settings<D> => {
	let currentDefinitions: D = definitions;
	const file = watchSettingsFile({
		dir,
		name: "settings.json",
		resolve: (text) => resolveSettings(currentDefinitions, text),
		log,
	});
	const previous = file.text();
	const migrated = migrateSettingsText(previous);
	if (migrated !== undefined && migrated !== previous) file.write(migrated);
	const layerOptions = (kind: SettingLayer["kind"], folder: string) => ({
		kind,
		dir: join(dir, folder),
		definitions: () => currentDefinitions,
		log,
	});
	const layers = {
		project: createLayerFiles(layerOptions("project", "projects")),
		worktree: createLayerFiles(layerOptions("worktree", "worktrees")),
	};

	const current = (): SettingsState => ({
		dir,
		...file.current(),
		projects: layers.project.current(),
		worktrees: layers.worktree.current(),
	});
	const listeners = new Set<(state: SettingsState) => void>();
	const changed = () => {
		const state = current();
		for (const listener of listeners) listener(state);
	};
	file.onChange(changed);
	layers.project.onChange(changed);
	layers.worktree.onChange(changed);

	const schemaOf = (key: string) => {
		const schema = Object.hasOwn(currentDefinitions, key)
			? currentDefinitions[key]
			: undefined;
		if (schema === undefined) throw new Error(`No setting ${key}`);
		return schema;
	};

	const values = (at: SettingsAt = {}) => {
		const project =
			at.project ??
			(at.worktree === undefined ? undefined : projectOf(at.worktree));
		return valuesAt(current(), {
			...(project === undefined ? {} : { project }),
			...(at.worktree === undefined ? {} : { worktree: at.worktree }),
		});
	};

	return {
		current,
		onChange: (listener) => {
			listeners.add(listener);
		},
		values,
		get: (key, at) => coreValues.parse(values(at))[key],
		setDefinitions(next: D) {
			currentDefinitions = next;
			file.reload();
			layers.project.reload();
			layers.worktree.reload();
		},
		set({ key, value, layer }: SettingChange) {
			const schema = schemaOf(key);
			if (layer !== undefined && !isLayered(schema, layer.kind)) {
				throw new Error(`${key} cannot be set for a ${layer.kind}`);
			}
			const checked = value === undefined ? undefined : schema.safeParse(value);
			if (checked !== undefined && !checked.success) {
				throw new Error(`${key}: ${checked.error.issues[0]?.message}`);
			}
			if (layer !== undefined) {
				layers[layer.kind].set(layer.id, key, checked?.data);
				return;
			}
			// settings.json keeps only what differs from the defaults.
			const isDefault =
				checked === undefined ||
				JSON.stringify(checked.data) ===
					JSON.stringify(schema.parse(undefined));
			file.write(
				editSettingsText(
					"settings.json",
					file.text(),
					key,
					isDefault ? undefined : checked.data,
				),
			);
		},
		forget({ kind, id }) {
			layers[kind].remove(id);
		},
	};
};
