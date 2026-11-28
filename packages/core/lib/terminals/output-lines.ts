import { stripVTControlCharacters } from "node:util";

// A terminal's output as lines of plain text, for the log of a command that
// failed. A carriage return ends a line too, as a progress bar redraws one.
export const createOutputLines = (line: (text: string) => void) => {
	let rest = "";
	const take = (text: string) => {
		const plain = stripVTControlCharacters(text).trimEnd();
		if (plain !== "") line(plain);
	};
	return {
		write(chunk: string) {
			const parts = `${rest}${chunk}`.split(/\r\n|\r|\n/);
			rest = parts.pop() ?? "";
			for (const part of parts) take(part);
		},
		// The last line, when it did not end with a line break.
		end() {
			take(rest);
			rest = "";
		},
	};
};
