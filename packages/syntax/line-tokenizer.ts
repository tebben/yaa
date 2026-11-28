// A grammar run a line at a time, for an editor that holds the text.
import { INITIAL, type StateStack } from "shiki/textmate";
import { loadHighlighter } from "./highlighter.ts";
import { type TokenKind, tokenKind } from "./token-kind.ts";

// Longer lines stay plain, and a line that takes longer stops: tokenizing
// runs on the UI thread.
const LONGEST_LINE = 20_000;
const TIME_LIMIT_MS = 500;

// Where the grammar stands at the end of a line.
export class LineState {
	readonly stack: StateStack;

	constructor(stack: StateStack) {
		this.stack = stack;
	}

	clone(): LineState {
		return new LineState(this.stack);
	}

	equals(other: unknown): boolean {
		return other instanceof LineState && this.stack.equals(other.stack);
	}
}

export interface LineToken {
	startIndex: number;
	kind: TokenKind;
}

export interface LineTokenizer {
	start: LineState;
	tokenize: (
		line: string,
		state: LineState,
	) => { tokens: LineToken[]; end: LineState };
}

export const lineTokenizer = async (
	language: string,
): Promise<LineTokenizer> => {
	const grammar = (await loadHighlighter()).getLanguage(language);
	return {
		start: new LineState(INITIAL),
		tokenize: (line, state) => {
			if (line.length >= LONGEST_LINE) {
				return { tokens: [{ startIndex: 0, kind: "text" }], end: state };
			}
			const result = grammar.tokenizeLine(line, state.stack, TIME_LIMIT_MS);
			return {
				tokens: result.tokens.map((token) => ({
					startIndex: token.startIndex,
					kind: tokenKind(token.scopes),
				})),
				// A line cut off leaves a stack from its middle.
				end: result.stoppedEarly ? state : new LineState(result.ruleStack),
			};
		},
	};
};
