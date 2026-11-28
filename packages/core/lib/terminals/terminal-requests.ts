import type { CoreProtocol } from "@yaa/contracts/core-protocol";
import type { Caller, Handlers } from "@yaa/contracts/server";
import type { terminalRequests } from "@yaa/contracts/terminal-protocol";
import type { Terminals } from "./terminals.ts";

type Options = {
	terminals: Terminals;
};

export const createTerminalRequests = ({
	terminals,
}: Options): Pick<
	Handlers<CoreProtocol, [Caller]>,
	keyof typeof terminalRequests
> => ({
	"terminals.list": ({ worktree }) => ({
		terminals: terminals.list(worktree),
	}),
	"terminals.create": ({ worktree }) => ({
		id: terminals.create(worktree),
	}),
	"terminals.close": ({ id }) => {
		terminals.close(id);
		return {};
	},
	"terminals.attach": ({ id, view, cols, rows }, caller) =>
		terminals.attach({ id, view }, { cols, rows }, caller),
	"terminals.detach": ({ id, view }) => {
		terminals.detach(id, view);
		return {};
	},
	"terminals.ack": ({ id, view, offset }) => {
		terminals.ack(id, view, offset);
		return {};
	},
	"terminals.write": ({ id, data }) => {
		terminals.write(id, data);
		return {};
	},
	"terminals.resize": ({ id, cols, rows }) => {
		terminals.resize(id, { cols, rows });
		return {};
	},
});
