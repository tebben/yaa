// Every key a built-in plugin binds still reaches its command beside the
// app's keys and the other plugins', in the order the app registers them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
const keymap = createKeymap([...defaultKeybindings, ...bindings], []);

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
			(command.panel ?? command.overlay) !== undefined &&
			command.panel === target.panel &&
			command.overlay === target.overlay;
		if (sibling) return undefined;
		if (command === undefined) {
			const layered = id.startsWith("palette.") || id.startsWith("overlay.");
			return layer === undefined && !layered ? {} : undefined;
		}
		const { panel, overlay, reveal } = command;
		if (layer !== undefined) return overlay === layer ? { overlay } : undefined;
		if (overlay !== undefined) return reveal ? { overlay } : undefined;
		return { panel };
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
		const where = global ? "anywhere" : (target?.panel ?? target?.overlay);
		it(`${key} runs ${command} ${where}`, () => {
			const context = {
				...typing(when),
				"focus.region": "dock",
				"panel.kind": global ? "other" : (target?.panel ?? ""),
				"overlay.id": target?.overlay ?? "",
			};
			if (target === undefined) throw new Error(`No command ${command}`);
			const layer = global ? undefined : target.overlay;
			expect(resolve(key, context, target, layer)).toBe(command);
		});
	}

	for (const widget of ["editor", "terminal"] as const) {
		it(`the ${widget} gives up the keys of its panel's commands`, () => {
			const given = coreSettings[`keyboard.${widget}AppKeys`].parse(undefined);
			const own = bindings.filter(
				({ command }) => commands.get(command)?.panel === widget,
			);
			// Escape is the widget's. Its panel's own Escape applies where focus
			// is outside it, as on the editor's question before closing.
			expect(
				own
					.map(({ key }) => key)
					.filter((key) => key !== "escape" && !given.includes(key)),
			).toEqual([]);
		});
	}
});
