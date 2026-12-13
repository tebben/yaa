import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal } from "@xterm/xterm";
import {
	TERMINAL_SCROLLBACK,
	TERMINAL_UNICODE,
} from "@yaa/contracts/terminals";
import type { PanelTerminals, TerminalLink } from "@yaa/plugin-api/ui";
import { screenText } from "./screen-text.svelte.ts";
import {
	type TerminalSettings,
	terminalOptions,
} from "./xterm-options.svelte.ts";

type ViewOptions = {
	id: string;
	terminals: PanelTerminals;
	settings: TerminalSettings;
	fail(problem: string): void;
	// Leaves insert mode, asked for with Escape.
	leave(): void;
};

// xterm measures its cells as it opens, which is off until the font is in,
// and keeps each glyph as first drawn, so the icons' font has to be in too:
// the second character asks for it.
const loadFont = ({
	fontSize,
	fontFamily,
}: {
	fontSize: number;
	fontFamily: string;
}) => document.fonts.load(`${fontSize}px ${fontFamily}`, "a");

// One terminal on screen: an xterm.js terminal in an element of its own,
// which can be moved in and out of the page. It connects to its terminal once
// it first has a size, so the program starts at that size.
export const createTerminalView = ({
	id,
	terminals,
	settings,
	fail,
	leave,
}: ViewOptions) => {
	const element = document.createElement("div");
	element.className = "view";
	const options = terminalOptions(document.documentElement, settings);
	const terminal = new Terminal({
		...options,
		scrollback: TERMINAL_SCROLLBACK,
		// The unicode addon needs it.
		allowProposedApi: true,
	});
	const fit = new FitAddon();
	terminal.loadAddon(fit);
	terminal.loadAddon(new Unicode11Addon());
	terminal.unicode.activeVersion = TERMINAL_UNICODE;

	// Escape alone leaves insert mode. With Shift xterm sends the program an
	// Escape, as it does for the key alone (docs/spec/07-editor-files-terminal.md).
	terminal.attachCustomKeyEventHandler((event) => {
		const leaves =
			event.type === "keydown" &&
			event.key === "Escape" &&
			!event.isComposing &&
			!(event.ctrlKey || event.shiftKey || event.altKey || event.metaKey);
		if (!leaves) return true;
		event.preventDefault();
		leave();
		return false;
	});

	let link: TerminalLink | undefined;
	// Asked to take focus before it was on screen.
	let wantsFocus = false;
	terminal.onData((data) => link?.write(data));
	terminal.onResize(({ cols, rows }) => link?.resize({ cols, rows }));

	let font = loadFont(options);

	const layOut = () => {
		// Hidden, or out of the page: there is nothing to measure.
		if (element.clientWidth === 0 || element.clientHeight === 0) return;
		if (terminal.element === undefined) terminal.open(element);
		fit.fit();
		link ??= terminals.connect(id, {
			size: () => ({ cols: terminal.cols, rows: terminal.rows }),
			// A full reset in the stream, so it lands after what was written before.
			reset: (data) => terminal.write(`\x1bc${data}`),
			write: (data, shown) => terminal.write(data, shown),
			fail,
		});
		if (wantsFocus) {
			wantsFocus = false;
			terminal.focus();
		}
	};
	const resizing = new ResizeObserver(() => void font.then(layOut, fail));
	resizing.observe(element);

	// Only a terminal on screen holds a WebGL context, of which a page has few.
	let webgl: WebglAddon | undefined;
	let withoutWebgl = false;
	const dropWebgl = () => {
		webgl?.dispose();
		webgl = undefined;
	};
	const useWebgl = () => {
		if (webgl !== undefined || withoutWebgl) return;
		if (terminal.element === undefined) return;
		const addon = new WebglAddon();
		// The browser takes contexts back; the terminal then draws without.
		addon.onContextLoss(dropWebgl);
		try {
			terminal.loadAddon(addon);
			webgl = addon;
			// Its cells are not quite the DOM renderer's, which the last fit
			// measured: a column more or less would hide under the scrollbar.
			fit.fit();
		} catch (error) {
			// A machine without WebGL draws with the DOM.
			withoutWebgl = true;
			console.warn("The terminal draws without WebGL", error);
		}
	};
	const showing = new IntersectionObserver(([entry]) => {
		if (!entry?.isIntersecting) dropWebgl();
		else
			void font.then(() => {
				layOut();
				useWebgl();
			}, fail);
	});
	showing.observe(element);

	return {
		element,
		// Takes changed settings, and the app's tokens again, which the
		// appearance settings may have changed.
		configure(next: TerminalSettings) {
			const changed = terminalOptions(document.documentElement, next);
			font = loadFont(changed);
			void font.then(() => {
				Object.assign(terminal.options, changed);
				layOut();
			}, fail);
		},
		focus() {
			if (terminal.element === undefined || !element.isConnected) {
				wantsFocus = true;
			} else terminal.focus();
		},
		// The selected text, empty when nothing is selected.
		selection: () => terminal.getSelection(),
		// What flash jump reads of the screen; a jump selects the match and
		// leaves insert mode, so the selection can be copied.
		jumpText: () => screenText(terminal, leave),
		// Clears the scrollback, leaving the prompt's line.
		clear() {
			terminal.clear();
		},
		dispose() {
			resizing.disconnect();
			showing.disconnect();
			link?.dispose();
			dropWebgl();
			terminal.dispose();
			element.remove();
		},
	};
};

export type TerminalView = ReturnType<typeof createTerminalView>;
