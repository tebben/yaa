import { keyLabel } from "@yaa/commands/key-chord";
import type { JumpRect } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";
import { assignLabels, findMatches } from "./flash-labels.ts";
import { focusRect, readScreen, type ScreenText } from "./screen-text.ts";

// A match as the layer draws it.
export type FlashMatch = {
	id: string;
	rect: JumpRect;
	// Its label as shown, none when the pattern needs more letters first, with
	// where its left edge and its middle go, on whole pixels so the letter is
	// sharp.
	label?: { text: string; left: number; middle: number };
	// The nearest match, which Enter jumps to.
	nearest: boolean;
};

// A jump the layer shows: from where focus was to where it went.
export type FlashGlide = { from: JumpRect; to: JumpRect };

type Target = { text: ScreenText; start: number; end: number; rect: JumpRect };

type FlashOptions = {
	// Shows the focus edge, as after any key that moves focus.
	highlight(): void;
};

// The dimmed window with a hole over each match, so matches keep their own
// colours, whatever draws them.
const backdropPath = (holes: readonly FlashMatch[]) =>
	[
		"M0 0H100000V100000H0Z",
		...holes.map(
			({ rect: { left, top, width, height } }) =>
				`M${left} ${top}h${width}v${height}h${-width}Z`,
		),
	].join("");

const GLIDE_MS = 150;
const PULSE_MS = 380;

const reducedMotion = () =>
	matchMedia("(prefers-reduced-motion: reduce)").matches;

const box = ({ left, top, width, height }: JumpRect) => ({
	left: `${left}px`,
	top: `${top}px`,
	width: `${Math.max(width, 2)}px`,
	height: `${Math.max(height, 2)}px`,
});

const middle = (rect: JumpRect) => ({
	x: rect.left + rect.width / 2,
	y: rect.top + rect.height / 2,
});

// Flash jump: type a few letters of anything on screen, then the label next
// to the match to go there (docs/spec/01-ui-layout-theming.md). The screen is
// read once as it opens; each key after only searches that text and places
// labels.
export const createFlash = ({ highlight }: FlashOptions) => {
	// The pattern typed so far, while flash is open.
	let pattern = $state<string>();
	let matches = $state.raw<readonly FlashMatch[]>([]);
	let glide = $state.raw<FlashGlide>();
	let screen: ReturnType<typeof readScreen> | undefined;
	let origin: JumpRect | undefined;
	// The label each match had for the pattern before, so it keeps it.
	let previous = new Map<string, string>();
	let byKey = new Map<string, Target>();
	let nearest: Target | undefined;
	// Where each span of text is, measured once: undefined when out of sight.
	const rects = new Map<string, JumpRect | undefined>();

	const close = () => {
		screen?.dispose();
		screen = undefined;
		pattern = undefined;
		matches = [];
		previous = new Map();
		byKey = new Map();
		nearest = undefined;
		rects.clear();
	};

	const search = (typed: string) => {
		pattern = typed;
		const texts = screen?.texts ?? [];
		const from =
			origin === undefined
				? { x: innerWidth / 2, y: innerHeight / 2 }
				: middle(origin);
		const found = findMatches(texts, typed).flatMap(
			({ text: index, start, end, next }) => {
				const text = texts[index];
				if (text === undefined) return [];
				const id = `${index}:${start}`;
				const span = `${id}:${end}`;
				if (!rects.has(span)) rects.set(span, text.rect(start, end));
				const rect = rects.get(span);
				if (rect === undefined) return [];
				const at = middle(rect);
				const distance = Math.hypot(at.x - from.x, at.y - from.y);
				return [{ id, next, distance, rect, text, start, end }];
			},
		);
		const labels = assignLabels(found, previous);
		previous = labels;
		byKey = new Map();
		const first = [...labels.keys()][0];
		nearest = undefined;
		matches = found.map(({ id, rect, text, start, end }) => {
			const key = labels.get(id);
			const target = { text, start, end, rect };
			if (key !== undefined) byKey.set(key, target);
			if (id === first) nearest = target;
			return {
				id,
				rect,
				nearest: id === first,
				...(key === undefined
					? {}
					: {
							label: {
								text: keyLabel(key),
								left: Math.round(rect.left + rect.width),
								middle: Math.round(rect.top + rect.height / 2),
							},
						}),
			};
		});
	};

	const jump = (target: Target) => {
		const from = origin;
		close();
		target.text.jump(target.start, target.end);
		highlight();
		if (from !== undefined) glide = { from, to: target.rect };
	};

	return {
		get open() {
			return pattern !== undefined;
		},
		get pattern() {
			return pattern ?? "";
		},
		get matches() {
			return matches;
		},
		// What the pattern finds, beside it.
		get status() {
			const found = matches.length;
			if (pattern === "") return "Type to search";
			if (found === 0) return "No matches";
			const unlabelled = matches.filter((match) => !match.label).length;
			const more = unlabelled > 0 ? ` · ${unlabelled} need more letters` : "";
			return `${found} ${found === 1 ? "match" : "matches"}${more}`;
		},
		get backdrop() {
			return backdropPath(matches);
		},
		get glide() {
			return glide;
		},
		// Slides a box from where focus was to the match, then pulses it once.
		glider: ((element) => {
			const shown = glide;
			if (shown === undefined) return;
			const done = () => {
				if (glide === shown) glide = undefined;
			};
			if (reducedMotion()) {
				done();
				return;
			}
			const { to } = shown;
			Object.assign(element.style, box(to));
			let running: Animation | undefined = element.animate(
				[box(shown.from), box(to)],
				{ duration: GLIDE_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
			);
			running.finished
				.then(() => {
					element.dataset["pulse"] = "";
					running = element.animate(
						[
							{ opacity: 1, transform: "scale(1.12)" },
							{ opacity: 1, transform: "scale(1)", offset: 0.35 },
							{ opacity: 0, transform: "scale(1)" },
						],
						{ duration: PULSE_MS, easing: "ease-out", fill: "forwards" },
					);
					return running.finished;
				})
				.then(done, done);
			return () => running?.cancel();
		}) satisfies Attachment<HTMLElement>,
		show() {
			performance.mark("yaa:flash-open");
			origin = focusRect();
			screen = readScreen();
			search("");
			performance.measure("yaa:flash-opened", "yaa:flash-open");
		},
		close,
		// Backspace: one letter less, or closes flash at none.
		back() {
			if (pattern === undefined) return;
			if (pattern === "") close();
			else search(pattern.slice(0, -1));
		},
		// Enter: goes to the nearest match.
		jumpNearest() {
			if (nearest !== undefined) jump(nearest);
		},
		// A key typed while flash is open: a label goes to its match; any other
		// character adds to the pattern.
		press(key: string, text: string) {
			if (pattern === undefined) return;
			const target = pattern === "" ? undefined : byKey.get(key);
			if (target !== undefined) jump(target);
			else if ([...text].length === 1) {
				performance.mark("yaa:flash-key");
				search(pattern + text);
				performance.measure("yaa:flash-searched", "yaa:flash-key");
			}
		},
	};
};

export type FlashController = ReturnType<typeof createFlash>;
