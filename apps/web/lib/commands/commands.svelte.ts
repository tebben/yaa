import {
	createEscapeChord,
	type EscapeChordSetting,
} from "@yaa/commands/escape-chord";
import { keyFromEvent, keyParts, normalizeKey } from "@yaa/commands/key-chord";
import { createKeymap } from "@yaa/commands/keymap";
import { type Context, parseWhen } from "@yaa/commands/when";
import type { Keybinding } from "@yaa/contracts/keybindings";
import type { KeyTone, MenuItem } from "@yaa/contracts/plugin-manifest";
import type { Disposable } from "@yaa/contracts/protocol";
import { coreSettings, type SettingsState } from "@yaa/contracts/settings";
import type { CapturingWidget } from "@yaa/plugin-api/ui";
import type { ContextMenuItem, IconSource } from "@yaa/ui";
import type { CoreConnection } from "../core-connection.ts";
import { capturedBy } from "./capture-keys.ts";
import { eraseTyped } from "./erase-typed.ts";

type AppKeysSetting =
	| "keyboard.terminalAppKeys"
	| "keyboard.editorAppKeys"
	| "keyboard.editorNormalKeys"
	| "keyboard.frameAppKeys"
	| "keyboard.gameAppKeys";

// An action with an id (docs/spec/01-ui-layout-theming.md). Keys reach it
// through keybindings; the palette lists the ones with a title.
export type Command = {
	id: string;
	title?: string;
	// The title as it reads now, for a command whose name follows what it
	// acts on; `title` stands in when it says nothing.
	label?(): string | undefined;
	category?: string;
	// Its row's icon in the leader menu, in place of its group's.
	icon?: IconSource;
	// Dynamic icon for commands whose target shifts, such as numbered sections.
	iconOf?(): IconSource | undefined;
	// When the command can run, and so whether the palette lists it.
	when?: string;
	// What `when` cannot say, such as whether the panel that runs the command
	// is open.
	enabled?(): boolean;
	// The layer the command's keys are in now: undefined, the default, for the
	// window under every layer. While a layer is open only its commands have
	// keys, and every other key types in it.
	layer?(): Layer | undefined;
	// The panel the command runs in, whose focus its keys wait for.
	panel?: string;
	// The overlay the command runs in, which has to be open for its keys.
	overlay?: string;
	// The section the command runs in, which has to be active for its keys.
	section?: string;
	run(): void;
};

// A command as the palette lists it.
export type PaletteEntry = { id: string; title: string; category?: string };

// Something open over the window that owns the keyboard while it is there.
// A `modal` is a view's modal dialog, such as an issue's details: no command
// runs while it is open, and its keys are its own.
export type Layer =
	| "palette"
	| "leader"
	| "flash"
	| "modal"
	| "switcher"
	| "newIssue"
	| `overlay:${string}`;

export const overlayLayer = (overlay: string): Layer => `overlay:${overlay}`;

// A named group of the leader menu, such as `leader g`.
export type KeyGroup = {
	key: string;
	title: string;
	icon: IconSource;
	tone: KeyTone;
};

// What one contributor, the app or a plugin, registers: its commands, their
// default keys, the leader menu's groups it names and the items it puts in
// context menus.
export type Contribution = {
	commands: readonly Command[];
	keybindings: readonly Keybinding[];
	keyGroups?: readonly KeyGroup[];
	menus?: readonly MenuItem[];
};

type RegisteredMenuItem = MenuItem & { holds(context: Context): boolean };

// What the leader menu lists after a sequence: a command, or a group with the
// number of commands in it.
export type LeaderEntry =
	| { key: string; command: { id: string; title: string; icon?: IconSource } }
	| { key: string; sequence: string; count: number };

type Registered = Command & { holds(context: Context): boolean };

type CommandsOptions = {
	core: CoreConnection;
	// The context keys as they are now.
	context(): Context;
	// The layer open over the window, if one is.
	topLayer(): Layer | undefined;
	// A key typed in a layer that takes every key, the leader menu or flash,
	// that none of its commands takes, with the character it types.
	typedInLayer(layer: KeyLayer, key: string, text: string): void;
	// The command that stops editing a text field, which the escape chord
	// runs where its keys can reach it.
	leaveField: string;
};

// The layers that take every key, wherever focus is.
type KeyLayer = "leader" | "flash";
const takesEveryKey = (layer: Layer | undefined): layer is KeyLayer =>
	layer === "leader" || layer === "flash";

const always = () => true;

const condition = ({ id, when }: Command) => {
	if (when === undefined) return always;
	const parsed = parseWhen(when);
	if (!parsed.ok) {
		throw new Error(`Command ${id}: bad when: ${parsed.message}`);
	}
	return parsed.test;
};

const compileItem = (item: MenuItem): RegisteredMenuItem => {
	if (item.when === undefined) return { ...item, holds: always };
	const parsed = parseWhen(item.when);
	if (!parsed.ok) {
		throw new Error(
			`Menu item ${item.command} in ${item.menu}: bad when: ${parsed.message}`,
		);
	}
	return { ...item, holds: parsed.test };
};

const compile = (command: Command): Registered => {
	const when = condition(command);
	return {
		...command,
		holds: (context) => when(context) && (command.enabled?.() ?? true),
	};
};

// The command registry and the keymap: the user's keybindings.json from
// core, which applies again on every save, then the default keys in the
// order they were registered, the app's first.
export const createCommands = ({
	core: { client, onRestart },
	context,
	topLayer,
	typedInLayer,
	leaveField,
}: CommandsOptions) => {
	// Read when a key is pressed or the palette opens, never by markup, so it
	// need not be reactive.
	const registry = new Map<string, Registered>();
	const contributions: {
		commands: readonly Registered[];
		keybindings: readonly Keybinding[];
		keyGroups: readonly KeyGroup[];
		menus: readonly RegisteredMenuItem[];
	}[] = [];
	let defaults = $state.raw<readonly Keybinding[]>([]);
	let user = $state.raw<readonly Keybinding[]>([]);
	let leader = $state(coreSettings["keyboard.leader"].parse(undefined));
	const keymap = $derived(createKeymap(defaults, user, leader));
	const groups = new Map<string, KeyGroup>();

	const rebuildBindings = () => {
		defaults = contributions.flatMap((entry) => entry.keybindings);
		groups.clear();
		// The first to name a group keeps it.
		for (const entry of contributions) {
			for (const group of entry.keyGroups) {
				if (!groups.has(group.key)) groups.set(group.key, group);
			}
		}
	};

	client.subscribe("keybindings.changed", (state) => {
		user = state.bindings;
	});

	// For each widget that captures the keyboard, the keys that stay the app's
	// there.
	let appKeys: Record<CapturingWidget, ReadonlySet<string>> = {
		terminal: new Set(),
		editor: new Set(),
		game: new Set(),
	};
	// And the ones that are too while the editor's keys are not text, the
	// leader aside. A terminal then does not have the keyboard at all.
	let editorNormalKeys: ReadonlySet<string> = new Set();
	// The keys a focused frame gives up, which main takes from it; the
	// frame's keys are never text to the app, so the leader too.
	let frameAppKeys = $state.raw<ReadonlySet<string>>(new Set());
	// The keys that leave a text field like Escape, none while vim keys are
	// off (`keyboard.vim`).
	let escapeSetting: EscapeChordSetting = { chord: "none", timeout: 0 };
	const escapeChord = createEscapeChord();
	const takeSettings = ({ values }: SettingsState) => {
		const keys = (setting: AppKeysSetting) =>
			new Set(coreSettings[setting].parse(values[setting]).map(normalizeKey));
		leader = coreSettings["keyboard.leader"].parse(values["keyboard.leader"]);
		appKeys = {
			terminal: keys("keyboard.terminalAppKeys"),
			editor: keys("keyboard.editorAppKeys"),
			game: keys("keyboard.gameAppKeys"),
		};
		editorNormalKeys = keys("keyboard.editorNormalKeys");
		frameAppKeys = keys("keyboard.frameAppKeys");
		escapeSetting = {
			chord: coreSettings["keyboard.vim"].parse(values["keyboard.vim"])
				? coreSettings["keyboard.vimEscape"].parse(values["keyboard.vimEscape"])
				: "none",
			timeout: coreSettings["keyboard.vimEscapeTimeout"].parse(
				values["keyboard.vimEscapeTimeout"],
			),
		};
	};
	client.subscribe("settings.changed", takeSettings);
	// Read at start and again from a restarted core, whose changes while it
	// was down sent no events.
	const read = () => {
		client.request("keybindings.get", {}).then((state) => {
			user = state.bindings;
		});
		client.request("settings.get", {}).then(takeSettings);
	};
	read();
	onRestart(read);

	// The context a key in a captured widget runs in, or undefined where the
	// widget keeps it. Where the widget's keys are not text, the leader and
	// the editor's normal keys reach commands as outside a text input.
	const capturedContext = (
		{ widget, takesText }: NonNullable<ReturnType<typeof capturedBy>>,
		key: string,
	): Context | undefined => {
		if (appKeys[widget].has(key)) return context();
		const given =
			key === normalizeKey(leader) ||
			(widget === "editor" && editorNormalKeys.has(key));
		if (!given || topLayer() !== undefined || takesText()) return undefined;
		return { ...context(), inputFocus: false };
	};

	const run = (id: string) => {
		const command = registry.get(id);
		if (command?.holds(context())) command.run();
	};

	// The command, if it can run now under the layer, the window's by default.
	const runnable = (now: Context, layer?: Layer) => (id: string) => {
		const command = registry.get(id);
		return command !== undefined &&
			command.layer?.() === layer &&
			command.holds(now)
			? command
			: undefined;
	};

	// Whether the key completes the escape chord: its first key, typed in the
	// field, is then taken back. `inField` says the key is about to type in a
	// text field that can be left.
	const escapes = (event: KeyboardEvent, key: string, inField: boolean) => {
		const field = event.target;
		if (!(field instanceof Element) || event.repeat || !inField) {
			escapeChord.reset();
			return false;
		}
		return (
			escapeChord.typed(escapeSetting, key, field, event.timeStamp) &&
			eraseTyped(field, escapeSetting.chord.charAt(0))
		);
	};

	const CHORD_TIMEOUT_MS = 1000;
	let pending: string | undefined;
	let pendingTimer: ReturnType<typeof setTimeout> | undefined;

	const cancelChord = () => {
		pending = undefined;
		clearTimeout(pendingTimer);
		pendingTimer = undefined;
	};

	return {
		// All or nothing: a clash or a bad `when` registers none of them.
		// Disposing undoes the commands, keybindings and groups this
		// contributor added, used when hot-reloading a plugin.
		register({
			commands,
			keybindings,
			keyGroups = [],
			menus = [],
		}: Contribution): Disposable {
			const compiled = commands.map(compile);
			const items = menus.map(compileItem);
			const ids = new Set<string>();
			for (const { id } of compiled) {
				if (registry.has(id) || ids.has(id)) {
					throw new Error(`Command ${id} is registered twice`);
				}
				ids.add(id);
			}
			for (const command of compiled) registry.set(command.id, command);
			const entry = {
				commands: compiled,
				keybindings,
				keyGroups,
				menus: items,
			};
			contributions.push(entry);
			rebuildBindings();
			let disposed = false;
			return {
				dispose() {
					if (disposed) return;
					disposed = true;
					for (const command of entry.commands) {
						if (registry.get(command.id) === command) {
							registry.delete(command.id);
						}
					}
					const index = contributions.indexOf(entry);
					if (index >= 0) contributions.splice(index, 1);
					rebuildBindings();
				},
			};
		},
		run,
		cancelChord,
		// The commands the palette lists in this context, in registration order.
		listed(now: Context): PaletteEntry[] {
			return [...registry.values()].flatMap((command) => {
				const { id, category, holds } = command;
				if (command.title === undefined || !holds(now)) return [];
				const title = command.label?.() ?? command.title;
				return [
					category === undefined ? { id, title } : { id, title, category },
				];
			});
		},
		keysFor(id: string): readonly string[] {
			return keymap.keysFor(id);
		},
		// The items of the context menu at `location`, opened where `at` adds
		// to the context keys or overrides them, such as the row it opened on:
		// those whose command can run there, the app's first. Each shows its
		// command's first key that is not a leader sequence.
		menu(location: string, at: Context = {}): ContextMenuItem[] {
			const now = { ...context(), ...at };
			return contributions.flatMap((entry) =>
				entry.menus.flatMap((item) => {
					const command = registry.get(item.command);
					if (
						item.menu !== location ||
						command === undefined ||
						!item.holds(now) ||
						!command.holds(now)
					) {
						return [];
					}
					// A key pressed from where the menu is; a leader sequence is the
					// leader menu's to show.
					const key = keymap
						.keysFor(command.id)
						.find((one) => !one.startsWith(`${leader} `));
					return [
						{
							label:
								item.title ?? command.label?.() ?? command.title ?? command.id,
							...(key === undefined ? {} : { keys: keyParts(key) }),
							group: item.group,
							danger: item.danger,
							run: command.run,
						},
					];
				}),
			);
		},
		// The key `leader` stands for.
		get leader() {
			return leader;
		},
		// The keys a focused frame gives up to the app now: every key while
		// the leader menu or flash is open, which take every key.
		frameKeys(): { keys: readonly string[]; all: boolean } {
			return {
				keys: [...frameAppKeys, normalizeKey(leader)],
				all: takesEveryKey(topLayer()),
			};
		},
		group: (sequence: string) => groups.get(sequence),
		// What the leader menu lists after `sequence`: what can run from the
		// window as it is now.
		following(sequence: string): LeaderEntry[] {
			const now = context();
			return keymap
				.following(sequence, now, runnable(now))
				.map((next): LeaderEntry => {
					const { key } = next;
					if ("count" in next) {
						const { count } = next;
						return { key, count, sequence: `${sequence} ${key}` };
					}
					const found = registry.get(next.command);
					const icon = found?.iconOf?.() ?? found?.icon;
					const title = found?.label?.() ?? found?.title ?? next.command;
					return {
						key,
						command: {
							id: next.command,
							title,
							...(icon === undefined ? {} : { icon }),
						},
					};
				});
		},
		// The app's one key listener: a bound key runs its command and goes no
		// further; every other key reaches the focused element. An element that
		// captures the keyboard gets all but the keys the app keeps, and a few
		// more while its keys are not text. The open leader menu and flash take
		// every key, wherever focus is.
		handleKey(event: KeyboardEvent) {
			const key = keyFromEvent(event);
			if (key === undefined || event.isComposing) return;
			const top = topLayer();
			const inMenu = takesEveryKey(top);
			if (inMenu) cancelChord();
			const captured = inMenu ? undefined : capturedBy(event.target);
			const now =
				captured === undefined ? context() : capturedContext(captured, key);
			if (now === undefined) {
				cancelChord();
				escapeChord.reset();
				return;
			}
			const runCheck = runnable(now, top);
			// Not in a layer such as the palette, where the field cannot be left.
			const inField =
				captured === undefined &&
				pending === undefined &&
				now["textField"] === true &&
				runCheck(leaveField) !== undefined;
			if (escapes(event, key, inField)) {
				event.preventDefault();
				event.stopPropagation();
				run(leaveField);
				return;
			}
			if (pending !== undefined) {
				if (event.repeat) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
				const combined = `${pending} ${key}`;
				const match = keymap.resolve(combined, now, runCheck);
				if (match !== undefined) {
					cancelChord();
					event.preventDefault();
					event.stopPropagation();
					run(match);
					return;
				}
				if (keymap.isPrefix(combined, now, runCheck)) {
					pending = combined;
					clearTimeout(pendingTimer);
					pendingTimer = setTimeout(cancelChord, CHORD_TIMEOUT_MS);
					event.preventDefault();
					event.stopPropagation();
					return;
				}
				cancelChord();
				if (key === "escape") {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
			}
			const id = keymap.resolve(key, now, runCheck);
			if (id === undefined && !inMenu) {
				if (!event.repeat && keymap.isPrefix(key, now, runCheck)) {
					pending = key;
					clearTimeout(pendingTimer);
					pendingTimer = setTimeout(cancelChord, CHORD_TIMEOUT_MS);
					event.preventDefault();
					event.stopPropagation();
				}
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			if (id !== undefined) run(id);
			// A held key, the leader's own too, types in the layer once.
			else if (takesEveryKey(top) && !event.repeat) {
				const plain = !(event.ctrlKey || event.altKey || event.metaKey);
				typedInLayer(top, key, plain ? event.key : "");
			}
		},
	};
};

export type CommandsController = ReturnType<typeof createCommands>;
