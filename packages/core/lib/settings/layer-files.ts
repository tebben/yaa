import { mkdirSync, readdirSync, readFileSync, rmSync, watch } from "node:fs";
import { join } from "node:path";
import type { Logger } from "@yaa/contracts/log";
import type {
	LayerState,
	SettingDefinitions,
	SettingLayer,
} from "@yaa/contracts/settings";
import { editSettingsText } from "./edit-settings-text.ts";
import { replaceFile } from "./replace-file.ts";
import { checkSettings } from "./resolve-settings.ts";

export type LayerFiles = {
	// Each file's settings, by the id it is named for.
	current(): Readonly<Record<string, LayerState>>;
	// Called after a file changed what it sets, or was taken away.
	onChange(listener: () => void): void;
	// Sets one setting in the id's file, or takes it out without a value;
	// the file goes once it sets nothing.
	set(id: string, key: string, value: unknown): void;
	// Takes away the id's file, such as when its worktree is deleted.
	remove(id: string): void;
	reload(): void;
};

type LayerFilesOptions = {
	// Which layer the files are, which decides the settings they may set.
	kind: SettingLayer["kind"];
	// The folder of the files, one `<id>.json` for each project or worktree.
	dir: string;
	definitions(): SettingDefinitions;
	log: Logger;
};

const NAME = /^(.+)\.json$/;
// As watchSettingsFile waits for a save to end.
const settleMs = 50;

const isMissing = (error: unknown) =>
	error instanceof Error && "code" in error && error.code === "ENOENT";

const readText = (path: string): string | undefined => {
	try {
		return readFileSync(path, "utf8");
	} catch (error) {
		if (isMissing(error)) return undefined;
		throw error;
	}
};

// The settings files of a kind of layer, projects' or worktrees', read and
// watched as settings.json is, and written by the settings page
// (docs/spec/11-platform-services.md).
export const createLayerFiles = ({
	kind,
	dir,
	definitions,
	log,
}: LayerFilesOptions): LayerFiles => {
	mkdirSync(dir, { recursive: true });
	const listeners = new Set<() => void>();
	let layers: Record<string, LayerState> = {};
	let serialized = "";
	const pathOf = (id: string) => join(dir, `${id}.json`);

	const load = () => {
		const next: Record<string, LayerState> = {};
		for (const name of readdirSync(dir).sort()) {
			const id = NAME.exec(name)?.[1];
			if (id === undefined) continue;
			const text = readText(pathOf(id));
			if (text === undefined) continue;
			const layer = checkSettings(definitions(), text, kind);
			if (layer.problems.length > 0) {
				log.warn(`${name} has problems`, {
					path: pathOf(id),
					problems: layer.problems,
				});
			}
			next[id] = layer;
		}
		const nextSerialized = JSON.stringify(next);
		if (nextSerialized === serialized) return false;
		layers = next;
		serialized = nextSerialized;
		return true;
	};
	const reload = () => {
		if (load()) for (const listener of listeners) listener();
	};
	load();

	let timer: NodeJS.Timeout | undefined;
	// The watch lasts as long as the core.
	watch(dir, (_event, filename) => {
		if (filename !== null && !NAME.test(filename)) return;
		clearTimeout(timer);
		timer = setTimeout(reload, settleMs);
	});

	return {
		current: () => layers,
		onChange: (listener) => {
			listeners.add(listener);
		},
		set(id, key, value) {
			const path = pathOf(id);
			const text = editSettingsText(`${id}.json`, readText(path), key, value);
			if (text.trim() === "{}") {
				rmSync(path, { force: true });
			} else {
				replaceFile(path, text);
			}
			clearTimeout(timer);
			reload();
		},
		remove(id) {
			rmSync(pathOf(id), { force: true });
			clearTimeout(timer);
			reload();
		},
		reload() {
			clearTimeout(timer);
			reload();
		},
	};
};
