import * as z from "zod";
import { fileProblem } from "./file-problem.ts";

// Lower-case modifiers, then a key name, joined by `+`: `ctrl+shift+p`. The
// plus key is `+`, or `ctrl++` with a modifier.
const ONE_KEY = "(?:(?:ctrl|shift|alt|meta)\\+)*(?:[^\\s+A-Z]+|\\+)";
// The keys after the leader, one at a time: `leader g s`.
const SEQUENCE = `leader(?: ${ONE_KEY})+`;
// One key or a multi-key chord of single keys: `g g`, `ctrl+k ctrl+s`.
const CHORD = `${ONE_KEY}(?: ${ONE_KEY})*`;

const expected =
	"Expected lower-case modifiers (ctrl, shift, alt, meta) and a key joined by +, for example ctrl+shift+p";

// A single key, such as the one `leader` stands for.
export const singleKey = z
	.string()
	.regex(new RegExp(`^${ONE_KEY}$`), expected)
	.refine((text) => text !== "leader", "The leader cannot stand for itself");

// A sequence in the leader menu.
export const leaderSequence = z
	.string()
	.regex(
		new RegExp(`^${SEQUENCE}$`),
		"Expected leader and the keys after it, separated by spaces, for example leader g s",
	);

const key = z
	.string()
	.regex(
		new RegExp(`^(?:${SEQUENCE}|${CHORD})$`),
		`${expected}, a sequence such as g g, or a leader sequence such as leader g s`,
	)
	.refine(
		(text) => !text.split(" ").slice(1).includes("leader"),
		"leader can only start a sequence",
	);

// A leading `-` removes the default binding with the same key and command.
const command = z
	.string()
	.regex(/^-?[^\s-]\S*$/, "Expected a command id, optionally prefixed by -");

// Strict, so a misspelled field such as `wen` is reported instead of
// silently binding the key everywhere.
export const keybinding = z.strictObject({
	key,
	command,
	when: z.string().min(1).optional(),
	// A panel's command has its keys only while that panel is focused, unless
	// the binding says it works anywhere.
	global: z.boolean().optional(),
});

// keybindings.json as core resolved it, sent to clients.
export const keybindingsState = z.object({
	bindings: z.array(keybinding),
	problems: z.array(fileProblem),
});

export type Keybinding = z.infer<typeof keybinding>;
export type KeybindingsState = z.infer<typeof keybindingsState>;
