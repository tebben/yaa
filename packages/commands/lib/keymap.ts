import type { Keybinding } from "@yaa/contracts/keybindings";
import { normalizeKey } from "./key-chord.ts";
import { type Context, parseWhen } from "./when.ts";

// What the keymap needs of a command that can run now.
export type Runnable = {
	// The panel a command runs in, if it runs in one.
	panel?: string | undefined;
	// The overlay a command runs in, if it runs in one.
	overlay?: string | undefined;
	// The section a command runs in, if it runs in one.
	section?: string | undefined;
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
	// Whether `prefix` is a strict prefix of at least one non-leader sequence
	// whose command can run now.
	isPrefix(
		prefix: string,
		context: Context,
		runnable: (command: string) => Runnable | undefined,
	): boolean;
	// The keys bound to a command, user bindings first, for display, with the
	// leader as the key it stands for.
	keysFor(command: string): readonly string[];
	// What the leader menu lists after `prefix`, which is `leader` or a
	// sequence: each next key that leads to a command that can run, commands
	// first, then groups. A key that is both a command and the start of longer
	// sequences is a group.
	following(
		prefix: string,
		context: Context,
		runnable: (command: string) => Runnable | undefined,
	): Following[];
};

export type Following =
	| { key: string; command: string }
	// `count` sequences under the group can run.
	| { key: string; count: number };

const REMOVE = "-";

const always = () => true;

// Other keys before letters, each letter's lower case before its capital.
const rank = (key: string) => {
	const shifted = key.startsWith("shift+");
	const name = shifted ? key.slice("shift+".length) : key;
	return `${/^[a-z]$/.test(name) ? 1 : 0} ${name} ${shifted ? 1 : 0}`;
};

const isGroup = (item: Following) => ("count" in item ? 1 : 0);

const menuOrder = (a: Following, b: Following) =>
	isGroup(a) - isGroup(b) || (rank(a.key) < rank(b.key) ? -1 : 1);

const focused = (context: Context, panel: string) =>
	context["focus.region"] === "dock" && context["panel.kind"] === panel;

// Whether the binding of a command that runs somewhere reaches it from here.
const inReach = (context: Context, { panel, overlay, section }: Runnable) => {
	if (panel !== undefined) return focused(context, panel);
	if (overlay !== undefined) return context["overlay.id"] === overlay;
	return section === undefined || context["section.id"] === section;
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
// `leader` is the key that a binding of `leader` alone stands for.
export const createKeymap = (
	defaults: readonly Keybinding[],
	user: readonly Keybinding[],
	leader: string,
): Keymap => {
	const leaderKey = normalizeKey(leader);
	// Sequences keep the word, so the menu walks them whatever the key is.
	const pressed = (key: string) => (key === "leader" ? leaderKey : key);
	const shown = (key: string) =>
		key
			.split(" ")
			.map((part) => (part === "leader" ? leaderKey : part))
			.join(" ");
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
	const byPrefix = new Map<string, string[]>();
	const byCommand = new Map<string, string[]>();
	for (const { binding, user } of bindings) {
		const at = pressed(binding.key);
		const entries = byKey.get(at) ?? [];
		entries.push(compile(binding, user));
		byKey.set(at, entries);
		const keys = byCommand.get(binding.command) ?? [];
		const display = shown(binding.key);
		if (!keys.includes(display)) keys.push(display);
		byCommand.set(binding.command, keys);
	}
	for (const sequence of byKey.keys()) {
		if (sequence.startsWith("leader ")) continue;
		const parts = sequence.split(" ");
		for (let index = 1; index < parts.length; index += 1) {
			const prefix = parts.slice(0, index).join(" ");
			const list = byPrefix.get(prefix) ?? [];
			list.push(sequence);
			byPrefix.set(prefix, list);
		}
	}
	const keymap: Keymap = {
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
				const scoped = target.panel ?? target.overlay ?? target.section;
				if (!entry.global && scoped !== undefined) own ??= entry.command;
				first ??= entry.command;
			}
			return own ?? first;
		},
		isPrefix(prefix, context, runnable) {
			return (byPrefix.get(prefix) ?? []).some(
				(sequence) => keymap.resolve(sequence, context, runnable) !== undefined,
			);
		},
		keysFor: (command) => byCommand.get(command) ?? [],
		following(prefix, context, runnable) {
			// For each next key, its command and how many longer sequences run.
			const next = new Map<string, { command?: string; count: number }>();
			for (const sequence of byKey.keys()) {
				if (!sequence.startsWith(`${prefix} `)) continue;
				const command = keymap.resolve(sequence, context, runnable);
				if (command === undefined) continue;
				const [key = "", ...rest] = sequence
					.slice(prefix.length + 1)
					.split(" ");
				const found = next.get(key) ?? { count: 0 };
				if (rest.length === 0) found.command = command;
				else found.count += 1;
				next.set(key, found);
			}
			return [...next]
				.map(
					([key, { command, count }]): Following =>
						count === 0 && command !== undefined
							? { key, command }
							: { key, count },
				)
				.sort(menuOrder);
		},
	};
	return keymap;
};
