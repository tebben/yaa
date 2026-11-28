// Terminals: part of the core protocol.
import * as z from "zod";
import {
	terminal,
	terminalOutput,
	terminalProgress,
	terminalSize,
	terminalSnapshot,
	terminalView,
} from "./terminals.ts";

export const terminalRequests = {
	// A worktree's terminals, oldest first; `terminals.changed` carries
	// them again after each change.
	"terminals.list": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ terminals: z.array(terminal) }),
	},
	// A new terminal in the worktree's folder. Its shell starts when a view
	// first attaches.
	"terminals.create": {
		params: z.object({ worktree: z.string() }),
		result: z.object({ id: z.string() }),
	},
	// Ends the terminal's program and takes it off the list.
	"terminals.close": {
		params: z.object({ id: z.string() }),
		result: z.object({}),
	},
	// Attaches a view, sized as it is: the reply is what is on the terminal,
	// and `terminals.output` carries what follows its offset. A view goes
	// with the connection it was attached on.
	"terminals.attach": {
		params: terminalView.extend(terminalSize.shape),
		result: terminalSnapshot,
	},
	"terminals.detach": { params: terminalView, result: z.object({}) },
	// The view has shown the output up to `offset`.
	"terminals.ack": { params: terminalProgress, result: z.object({}) },
	// Input for the terminal's program.
	"terminals.write": {
		params: z.object({ id: z.string(), data: z.string() }),
		result: z.object({}),
	},
	"terminals.resize": {
		params: terminalSize.extend({ id: z.string() }),
		result: z.object({}),
	},
};

export const terminalEvents = {
	"terminals.output": terminalOutput,
	"terminals.changed": z.object({
		worktree: z.string(),
		terminals: z.array(terminal),
	}),
};
