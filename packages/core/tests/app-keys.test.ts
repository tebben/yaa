// Every key a built-in plugin binds still reaches its command beside the
// app's keys and the other plugins', in the order the app registers them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appKeyGroups } from "@yaa/commands/app-key-groups";
import { defaultKeybindings } from "@yaa/commands/default-keybindings";
import { createKeymap, type Runnable } from "@yaa/commands/keymap";
import { parseWhen } from "@yaa/commands/when";
import {
	type PluginCommand,
	pluginManifest,
} from "@yaa/contracts/plugin-manifest";
import { coreSettings } from "@yaa/contracts/settings";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../../plugins");
// In folder name order, as core loads them.
const manifests = readdirSync(root)
	.sort()
	.map((folder) =>
		pluginManifest.parse(
			JSON.parse(readFileSync(join(root, folder, "plugin.json"), "utf8")),
		),
	);
const commands = new Map(
	manifests.flatMap(({ contributes }) =>
		contributes.commands.map((command) => [command.id, command] as const),
	),
);
const bindings = manifests.flatMap(
	({ contributes }) => contributes.keybindings,
);
const keymap = createKeymap([...defaultKeybindings, ...bindings], [], "space");

// The app's commands can all run, the worst case for a plugin's key. A panel
// or overlay registers some of its commands only while they can act, so of the
// target's own view only the target runs. Inside a layer only that overlay's
// commands have keys.
const resolve = (
	key: string,
	context: Record<string, string | boolean>,
	target: PluginCommand,
	layer: string | undefined,
) =>
	keymap.resolve(key, context, (id): Runnable | undefined => {
		const command = commands.get(id);
		const sibling =
			command !== undefined &&
			command !== target &&
			(command.panel ?? command.overlay ?? command.section) !== undefined &&
			command.panel === target.panel &&
			command.overlay === target.overlay &&
			command.section === target.section;
		if (sibling) return undefined;
		if (command === undefined) {
			const layered =
				id.startsWith("palette.") ||
				id.startsWith("overlay.") ||
				id.startsWith("switcher.");
			return layer === undefined && !layered ? {} : undefined;
		}
		const { panel, overlay, section, reveal } = command;
		if (layer !== undefined) return overlay === layer ? { overlay } : undefined;
		if (overlay !== undefined) return reveal ? { overlay } : undefined;
		return { panel, section };
	});

// Where a binding's condition holds: in a text field when it asks for one.
const typing = (when: string | undefined) => {
	const test = parseWhen(when ?? "!inputFocus");
	if (!test.ok) throw new Error(test.message);
	const inputFocus = !test.test({ inputFocus: false });
	return { inputFocus, textField: inputFocus };
};

describe("the built-in plugins' keys", () => {
	for (const binding of bindings) {
		const { key, command, when, global } = binding;
		const target = commands.get(command);
		const where = global
			? "anywhere"
			: (target?.panel ?? target?.overlay ?? target?.section);
		it(`${key} runs ${command} ${where}`, () => {
			const layer = global ? undefined : target?.overlay;
			const context = {
				...typing(when),
				"focus.region": "dock",
				"panel.kind": global ? "other" : (target?.panel ?? ""),
				"section.id": global ? "other" : (target?.section ?? ""),
				// A global key is tried with no overlay open.
				"overlay.id": layer ?? "",
			};
			if (target === undefined) throw new Error(`No command ${command}`);
			expect(resolve(key, context, target, layer)).toBe(command);
		});
	}

	for (const widget of ["editor", "terminal"] as const) {
		it(`the ${widget} gives up the keys of its panel's commands`, () => {
			const given = coreSettings[`keyboard.${widget}AppKeys`].parse(undefined);
			// A binding for outside a text field applies where focus is not in
			// the widget, as in a terminal's normal mode.
			const own = bindings.filter(
				({ command, when }) =>
					commands.get(command)?.panel === widget && when !== "!inputFocus",
			);
			// Escape is the widget's. Its panel's own Escape applies where focus
			// is outside it, as on the editor's question before closing.
			expect(
				own
					.map(({ key }) => key)
					// A sequence is typed in the leader menu, not in the widget.
					.filter((key) => !key.startsWith("leader "))
					.filter((key) => key !== "escape" && !given.includes(key)),
			).toEqual([]);
		});
	}
});

// Commands that share a sequence because only one of the two can ever run.
const eitherOr = [
	["settings.close", "settings.open"],
	["worktree.markDone", "worktree.unmarkDone"],
];

// Every sequence of the leader menu, with the panel or section it needs
// active, if any.
const sequences = [
	...defaultKeybindings.map(({ key, command }) => ({
		key,
		command,
		panel: undefined,
		section: undefined,
	})),
	...bindings.map(({ key, command, global }) => ({
		key,
		command,
		panel: global ? undefined : commands.get(command)?.panel,
		section: global ? undefined : commands.get(command)?.section,
	})),
	...manifests.flatMap(({ contributes }) =>
		contributes.panels.flatMap(({ id, goToKeys = [] }) =>
			goToKeys.map((key) => ({
				key,
				command: `panel.show.${id}`,
				panel: undefined,
				section: undefined,
			})),
		),
	),
	...manifests.flatMap(({ contributes }) =>
		contributes.sections.flatMap(({ id, goToKeys = [] }) =>
			goToKeys.map((key) => ({
				key,
				command: `section.show.${id}`,
				panel: undefined,
				section: undefined,
			})),
		),
	),
].filter(({ key }) => key.startsWith("leader "));

type Sequence = (typeof sequences)[number];

// Whether both can show in the menu at once.
const together = (one: Sequence, other: Sequence) =>
	(one.panel === undefined ||
		other.panel === undefined ||
		one.panel === other.panel) &&
	(one.section === undefined ||
		other.section === undefined ||
		one.section === other.section) &&
	!eitherOr.some(
		(pair) => pair.includes(one.command) && pair.includes(other.command),
	);

describe("the leader menu's sequences", () => {
	it("each run one command wherever they show", () => {
		const clashes = sequences.flatMap((one, index) =>
			sequences
				.slice(index + 1)
				.filter(
					(other) =>
						other.key === one.key &&
						other.command !== one.command &&
						together(one, other),
				)
				.map((other) => `${one.key}: ${one.command}, ${other.command}`),
		);
		expect(clashes).toEqual([]);
	});

	it("are never the start of a longer one", () => {
		const shadowed = sequences
			.filter(({ key }) =>
				sequences.some((other) => other.key.startsWith(`${key} `)),
			)
			.map(({ key }) => key);
		expect(shadowed).toEqual([]);
	});

	it("are in named groups", () => {
		const declared = new Set([
			...Object.keys(appKeyGroups),
			...manifests.flatMap(({ contributes }) =>
				contributes.keyGroups.map(({ key }) => key),
			),
		]);
		const unnamed = sequences.flatMap(({ key }) => {
			const parts = key.split(" ");
			return parts
				.slice(2)
				.map((_, index) => parts.slice(0, index + 2).join(" "))
				.filter((group) => !declared.has(group));
		});
		expect(unnamed).toEqual([]);
	});
});

type ScopedBinding = {
	key: string;
	command: string;
	when?: string | undefined;
	panel?: string | undefined;
	overlay?: string | undefined;
	section?: string | undefined;
};

const nonLeaderBindings: readonly ScopedBinding[] = [
	...defaultKeybindings.map(({ key, command, when }) => ({
		key,
		command,
		when,
	})),
	...bindings.map(({ key, command, when, global }) => {
		const target = commands.get(command);
		return {
			key,
			command,
			when,
			panel: global ? undefined : target?.panel,
			overlay: global ? undefined : target?.overlay,
			section: global ? undefined : target?.section,
		};
	}),
].filter(({ key }) => !key.startsWith("leader "));

const sameScope = (one: ScopedBinding, other: ScopedBinding) =>
	(one.panel === undefined ||
		other.panel === undefined ||
		one.panel === other.panel) &&
	(one.overlay === undefined ||
		other.overlay === undefined ||
		one.overlay === other.overlay) &&
	(one.section === undefined ||
		other.section === undefined ||
		one.section === other.section);

const compileWhen = (when: string | undefined) => {
	if (when === undefined) return () => true;
	const parsed = parseWhen(when);
	if (!parsed.ok) throw new Error(parsed.message);
	return parsed.test;
};

const canBothHold = (one: ScopedBinding, other: ScopedBinding) => {
	const testOne = compileWhen(one.when);
	const testOther = compileWhen(other.when);
	const base = {
		"focus.region": "dock",
		"panel.kind": one.panel ?? other.panel ?? "",
		"section.id": one.section ?? other.section ?? "",
		"overlay.id": one.overlay ?? other.overlay ?? "",
		"focus.highlight": true,
		"project.selected": true,
		"worktree.open": true,
	};
	for (const inputFocus of [false, true]) {
		const context = {
			...base,
			inputFocus,
			textField: inputFocus,
			"focus.parked": !inputFocus,
			"focus.slider": false,
			"palette.open": false,
		};
		if (testOne(context) && testOther(context)) return true;
	}
	return false;
};

describe("non-leader chords", () => {
	it("never have a strict prefix bound in an overlapping context", () => {
		const shadowed: string[] = [];
		for (const chord of nonLeaderBindings) {
			const parts = chord.key.split(" ");
			if (parts.length < 2) continue;
			for (let length = 1; length < parts.length; length += 1) {
				const prefix = parts.slice(0, length).join(" ");
				for (const other of nonLeaderBindings) {
					if (
						other.key === prefix &&
						sameScope(chord, other) &&
						canBothHold(chord, other)
					) {
						shadowed.push(
							`${chord.key} (${chord.command}) shadowed by ${other.key} (${other.command})`,
						);
					}
				}
			}
		}
		expect(shadowed).toEqual([]);
	});

	it("recognizes multi-key non-leader prefixes in keymap", () => {
		expect(
			keymap.isPrefix(
				"g",
				{ inputFocus: false, "focus.region": "dock" },
				() => ({}),
			),
		).toBe(true);
	});
});
