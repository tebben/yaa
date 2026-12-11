import * as z from "zod";

// What vim's adapter keeps of the keys typed so far. @replit/codemirror-vim
// has no API or type for this, so this reads its state
// (docs/decisions/0031-editor-vim-keys.md).
const vimAdapter = z.object({
	state: z.object({
		vim: z.object({
			insertMode: z.boolean().optional(),
			inputState: z.object({
				keyBuffer: z.union([z.string(), z.array(z.string())]),
				operator: z.string().nullish(),
				prefixRepeat: z.array(z.string()),
				motionRepeat: z.array(z.string()),
				registerName: z.string().nullish(),
			}),
		}),
	}),
});

// Whether vim is in normal or visual mode with no command half typed, such as
// `d` waiting for a motion or `f` for its character.
export const isVimIdle = (adapter: unknown): boolean => {
	const parsed = vimAdapter.safeParse(adapter);
	if (!parsed.success) return false;
	const { insertMode, inputState } = parsed.data.state.vim;
	return (
		insertMode !== true &&
		inputState.keyBuffer.length === 0 &&
		!inputState.operator &&
		!inputState.registerName &&
		inputState.prefixRepeat.length === 0 &&
		inputState.motionRepeat.length === 0
	);
};
