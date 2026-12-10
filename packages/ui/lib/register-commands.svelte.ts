import type { Disposable } from "@yaa/contracts/protocol";
import { untrack } from "svelte";

// Where a view registers the handlers of its commands, as a plugin view's
// context does.
type CommandRegistry = {
	register(command: string, handler: () => void): Disposable;
};

// Registers each command in `table` with its handler. With `when`, only while
// it holds, so a key such as Escape is free the rest of the time; that form
// is called while the component sets up.
export const registerCommands = (
	commands: CommandRegistry,
	table: Readonly<Record<string, () => void>>,
	when?: () => boolean,
) => {
	const registerAll = () =>
		Object.entries(table).map(([command, handler]) =>
			commands.register(command, handler),
		);
	if (when === undefined) {
		registerAll();
		return;
	}
	// Derived, so a change that leaves it holding keeps what is registered.
	const holds = $derived.by(when);
	$effect(() => {
		if (!holds) return;
		const registered = untrack(registerAll);
		return () => {
			for (const command of registered) command.dispose();
		};
	});
};
