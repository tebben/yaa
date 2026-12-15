import type { Terminals } from "../terminals/terminals.ts";

type ProviderCommandOptions = {
	// The command, if the provider's plugin names one.
	command(provider: string): string | undefined;
	// What it does, as the terminal's title and the error say it.
	what: "sign in" | "update";
	terminals: Pick<Terminals, "task">;
	// The command ended, done or not.
	ended(worktree: string, provider: string): void;
};

// Runs a provider's own command, to sign in or to update its agent, in a
// terminal of the worktree, where the user sees it and answers what it
// asks; the app stores no credentials (docs/spec/05-agents-chat.md).
export const createProviderCommand =
	({ command: commandOf, what, terminals, ended }: ProviderCommandOptions) =>
	(worktree: string, provider: string): { terminal: string } => {
		const command = commandOf(provider);
		if (command === undefined) {
			throw new Error(`The provider ${provider} names no command to ${what}`);
		}
		const terminal = terminals.task(worktree, what);
		terminal.print(`$ ${command}`);
		// The terminal shows how it went, so nothing waits for it.
		void terminal
			.run({ command, signal: new AbortController().signal, line: () => {} })
			.then(({ problem }) => {
				terminal.print(problem === undefined ? "Done." : `Failed: ${problem}`);
				ended(worktree, provider);
			});
		return { terminal: terminal.id };
	};
