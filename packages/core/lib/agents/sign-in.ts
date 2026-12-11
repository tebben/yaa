import type { Terminals } from "../terminals/terminals.ts";

type SignInOptions = {
	// The command that signs the provider's agent in, if its plugin names one.
	login(provider: string): string | undefined;
	terminals: Pick<Terminals, "task">;
	// The command ended, signed in or not.
	ended(worktree: string, provider: string): void;
};

// Signing in runs the agent's own command in a terminal of the worktree; the
// app stores no credentials (docs/spec/05-agents-chat.md).
export const createSignIn =
	({ login, terminals, ended }: SignInOptions) =>
	(worktree: string, provider: string): { terminal: string } => {
		const command = login(provider);
		if (command === undefined) {
			throw new Error(`The provider ${provider} names no sign-in command`);
		}
		const terminal = terminals.task(worktree, "sign in");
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
