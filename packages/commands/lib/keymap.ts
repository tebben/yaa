import type { Keybinding } from "@yaa/contracts/keybindings";
import { normalizeKey } from "./key-chord.ts";
import { type Context, parseWhen } from "./when.ts";

// What the keymap needs of a command that can run now.
export type Runnable = {
	// The panel a command runs in, if it runs in one.
	panel?: string | undefined;
	// The overlay a command runs in, if it runs in one.
	overlay?: string | undefined;
};

type Entry = {
	command: string;
	// From keybindings.json.
	user: boolean;
	global: boolean;
	test(context: Context): boolean;
};

export type Keymap = {
	// The command `key` runs now, among the bindings whose condition holds and
	// whose command can run; a binding to a command that is missing, such as
	// one from a removed plugin, does not take the key. `runnable` returns
	// undefined for a command that cannot run. A binding of a panel's command
	// holds only while that panel is focused, and one of an overlay's only
	// while that overlay is open, unless it is global. A user's binding comes
	// first; then one of the focused panel's or open overlay's command; then
	// the first of the rest.
	resolve(
		key: string,
		context: Context,
		runnable: (command: string) => Runnable | undefined,
	): string | undefined;
	// The keys bound to a command, user bindings first, for display.
	keysFor(command: string): readonly string[];
};

const REMOVE = "-";

const always = () => true;

const focused = (context: Context, panel: string) =>
	context["focus.region"] === "dock" && context["panel.kind"] === panel;

// Whether the binding of a command that runs somewhere reaches it from here.
const inReach = (context: Context, { panel, overlay }: Runnable) => {
	if (panel !== undefined) return focused(context, panel);
	return overlay === undefined || context["overlay.id"] === overlay;
};

const compile = (binding: Keybinding, user: boolean): Entry => {
	const { command, global = false } = binding;
	if (binding.when === undefined) {
		return { command, user, global, test: always };
	}
	const when = parseWhen(binding.when);
	// Core drops user bindings with a bad condition and the defaults are ours,
	// so a bad one here is a bug.
	if (!when.ok) {
		throw new Error(`Bad when “${binding.when}”: ${when.message}`);
	}
	return { command, user, global, test: when.test };
};

// User bindings are checked before the defaults. A user binding whose
// command starts with `-` removes the default with that key and command.
export const createKeymap = (
	defaults: readonly Keybinding[],
	user: readonly Keybinding[],
): Keymap => {
	const normalized = (bindings: readonly Keybinding[]) =>
		bindings.map((binding) => ({ ...binding, key: normalizeKey(binding.key) }));
	const users = normalized(user);
	const removed = new Set(
		users
			.filter((binding) => binding.command.startsWith(REMOVE))
			.map((binding) => `${binding.key} ${binding.command.slice(1)}`),
	);
	const bindings = [
		...users
			.filter((binding) => !binding.command.startsWith(REMOVE))
			.map((binding) => ({ binding, user: true })),
		...normalized(defaults)
			.filter((binding) => !removed.has(`${binding.key} ${binding.command}`))
			.map((binding) => ({ binding, user: false })),
	];
	const byKey = new Map<string, Entry[]>();
	const byCommand = new Map<string, string[]>();
	for (const { binding, user } of bindings) {
		const entries = byKey.get(binding.key) ?? [];
		entries.push(compile(binding, user));
		byKey.set(binding.key, entries);
		const keys = byCommand.get(binding.command) ?? [];
		if (!keys.includes(binding.key)) keys.push(binding.key);
		byCommand.set(binding.command, keys);
	}
	return {
		resolve(key, context, runnable) {
			// The first binding of the focused view, and the first of any.
			let own: string | undefined;
			let first: string | undefined;
			for (const entry of byKey.get(key) ?? []) {
				if (!entry.test(context)) continue;
				const target = runnable(entry.command);
				if (target === undefined) continue;
				if (!entry.global && !inReach(context, target)) continue;
				// The user's come first in the list.
				if (entry.user) return entry.command;
				const scoped = target.panel ?? target.overlay;
				if (!entry.global && scoped !== undefined) own ??= entry.command;
				first ??= entry.command;
			}
			return own ?? first;
		},
		keysFor: (command) => byCommand.get(command) ?? [],
	};
};
