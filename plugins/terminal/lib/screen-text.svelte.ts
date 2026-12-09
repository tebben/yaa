import type { Terminal } from "@xterm/xterm";
import type { JumpText } from "@yaa/plugin-api/ui";

// A row of the screen as text, with the cell each character starts in: a
// wide character takes two cells.
type Row = { text: string; cells: number[] };

const rowAt = (terminal: Terminal, y: number): Row => {
	const line = terminal.buffer.active.getLine(y);
	const row: Row = { text: "", cells: [] };
	if (line === undefined) return row;
	for (let x = 0; x < terminal.cols; x++) {
		const cell = line.getCell(x);
		if (cell === undefined || cell.getWidth() === 0) continue;
		const chars = cell.getChars() || " ";
		for (let unit = 0; unit < chars.length; unit++) row.cells.push(x);
		row.text += chars;
	}
	const kept = row.text.trimEnd().length;
	return { text: row.text.slice(0, kept), cells: row.cells.slice(0, kept) };
};

// The terminal's screen as flash jump reads it: xterm draws on a canvas, so
// the text comes from its buffer and the boxes from its grid of cells.
export const screenText = (
	terminal: Terminal,
	leave: () => void,
): JumpText | undefined => {
	const screen = terminal.element?.querySelector(".xterm-screen");
	if (screen === null || screen === undefined) return undefined;
	const { viewportY, baseY, cursorX, cursorY } = terminal.buffer.active;
	const rows = Array.from({ length: terminal.rows }, (_, index) =>
		rowAt(terminal, viewportY + index),
	);
	const cell = () => {
		const box = screen.getBoundingClientRect();
		return {
			box,
			width: box.width / terminal.cols,
			height: box.height / terminal.rows,
		};
	};
	// The cells a match covers.
	const span = (row: Row, start: number, end: number) => {
		const first = row.cells[start];
		const last = row.cells[end - 1];
		return first === undefined || last === undefined
			? undefined
			: { first, count: last + 1 - first };
	};
	return {
		lines: rows.map((row) => row.text),
		rect(index, start, end) {
			const row = rows[index];
			const cells = row && span(row, start, end);
			if (cells === undefined) return undefined;
			const { box, width, height } = cell();
			return {
				left: box.left + cells.first * width,
				top: box.top + index * height,
				width: cells.count * width,
				height,
			};
		},
		jump(index, start, end) {
			const row = rows[index];
			const cells = row && span(row, start, end);
			if (cells === undefined) return;
			leave();
			terminal.select(cells.first, viewportY + index, cells.count);
		},
		cursor() {
			const row = baseY + cursorY - viewportY;
			if (row < 0 || row >= terminal.rows) return undefined;
			const { box, width, height } = cell();
			return {
				left: box.left + cursorX * width,
				top: box.top + row * height,
				width,
				height,
			};
		},
	};
};
