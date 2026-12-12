// What scenes may take hold of on screen: icons and short labels, found when
// a scene asks (docs/decisions/0128-yap-asshole-mode.md). A moved prop is a
// copy on a layer under the scenes while the original hides, so nothing in
// the app's own layout moves, and every copy goes when its scene closes.
import type { SceneProp } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";

// At most this many props a call, and text nodes read to find them.
const MOST = 60;
const TEXT_NODES = 4000;
const LABEL = { shortest: 2, longest: 32, height: 40, width: 320 };
const ICON = { smallest: 8, largest: 40 };
const GLIDE_MS = 600;
// Never props: the scenes themselves, and where the user types or reads code.
const EXCLUDED =
	"[data-scene-layer], input, textarea, [contenteditable], .cm-editor, .xterm";

type Shown = HTMLElement | SVGElement;

type Moved = {
	original: Shown;
	visibility: string;
	ghost: HTMLElement;
	timer: ReturnType<typeof setTimeout> | undefined;
};

const onScreen = (element: Element, rect: DOMRect) => {
	if (rect.width <= 0 || rect.height <= 0) return false;
	if (rect.left < 0 || rect.top < 0) return false;
	if (rect.right > window.innerWidth || rect.bottom > window.innerHeight)
		return false;
	if (element.closest(EXCLUDED) !== null) return false;
	// Not under a menu, an overlay or another panel.
	const hit = document.elementFromPoint(
		rect.left + rect.width / 2,
		rect.top + rect.height / 2,
	);
	return hit !== null && (element === hit || element.contains(hit));
};

const icons = (): Shown[] =>
	[...document.querySelectorAll("svg.lucide")].filter(
		(icon): icon is SVGElement => {
			if (!(icon instanceof SVGElement)) return false;
			const rect = icon.getBoundingClientRect();
			return (
				rect.width >= ICON.smallest &&
				rect.width <= ICON.largest &&
				onScreen(icon, rect)
			);
		},
	);

// Elements whose only child is a short text.
const labels = (): Shown[] => {
	const found: Shown[] = [];
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	for (let read = 0; read < TEXT_NODES; read++) {
		const node = walker.nextNode();
		if (node === null) break;
		const parent = node.parentElement;
		const text = node.textContent?.trim() ?? "";
		if (
			!(parent instanceof HTMLElement) ||
			parent.childNodes.length !== 1 ||
			text.length < LABEL.shortest ||
			text.length > LABEL.longest
		)
			continue;
		const rect = parent.getBoundingClientRect();
		if (rect.height > LABEL.height || rect.width > LABEL.width) continue;
		if (onScreen(parent, rect)) found.push(parent);
	}
	return found;
};

const shuffled = <T>(list: T[]) => {
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const a = list[i];
		const b = list[j];
		if (a === undefined || b === undefined) continue;
		list[i] = b;
		list[j] = a;
	}
	return list;
};

// A copy of `original` where it stands, with the text styles it inherits
// from where it was, such as its colour, font and case.
const copy = (original: Shown, rect: DOMRect): HTMLElement => {
	const ghost = document.createElement("div");
	const style = getComputedStyle(original);
	Object.assign(ghost.style, {
		position: "fixed",
		left: `${rect.left}px`,
		top: `${rect.top}px`,
		width: `${rect.width}px`,
		height: `${rect.height}px`,
		display: "flex",
		alignItems: "center",
		whiteSpace: "nowrap",
		color: style.color,
		font: style.font,
		letterSpacing: style.letterSpacing,
		wordSpacing: style.wordSpacing,
		textTransform: style.textTransform,
		fontFeatureSettings: style.fontFeatureSettings,
		fontVariantNumeric: style.fontVariantNumeric,
		opacity: style.opacity,
		pointerEvents: "none",
	});
	const inner = original.cloneNode(true);
	if (inner instanceof HTMLElement || inner instanceof SVGElement) {
		inner.style.margin = "0";
		inner.style.flex = "none";
		ghost.append(inner);
	}
	return ghost;
};

export const createSceneProps = () => {
	let layer: HTMLElement | undefined;

	// One scene's props: what it moved goes back when it closes.
	const forScene = () => {
		const moved = new Map<Shown, Moved>();

		const restore = (entry: Moved) => {
			if (entry.timer !== undefined) clearTimeout(entry.timer);
			entry.ghost.remove();
			entry.original.style.visibility = entry.visibility;
			moved.delete(entry.original);
		};

		const prop = (original: Shown, kind: SceneProp["kind"]): SceneProp => {
			const rect = original.getBoundingClientRect();
			return {
				kind,
				box: {
					left: rect.left,
					top: rect.top,
					width: rect.width,
					height: rect.height,
				},
				move(x, y, angle) {
					if (layer === undefined) return;
					let entry = moved.get(original);
					if (entry === undefined) {
						entry = {
							original,
							visibility: original.style.visibility,
							ghost: copy(original, rect),
							timer: undefined,
						};
						moved.set(original, entry);
						layer.append(entry.ghost);
						original.style.visibility = "hidden";
					}
					if (entry.timer !== undefined) clearTimeout(entry.timer);
					entry.timer = undefined;
					entry.ghost.style.transition = "none";
					entry.ghost.style.translate = `${x}px ${y}px`;
					entry.ghost.style.rotate = `${angle}rad`;
				},
				putBack() {
					const entry = moved.get(original);
					if (entry === undefined || entry.timer !== undefined) return;
					entry.ghost.style.transition = `translate ${GLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1), rotate ${GLIDE_MS}ms ease-out`;
					entry.ghost.style.translate = "0 0";
					entry.ghost.style.rotate = "0rad";
					entry.timer = setTimeout(() => restore(entry), GLIDE_MS);
				},
			};
		};

		return {
			find(): readonly SceneProp[] {
				return shuffled([
					...icons().map((icon) => prop(icon, "icon")),
					...labels().map((label) => prop(label, "text")),
				]).slice(0, MOST);
			},
			dispose() {
				for (const entry of [...moved.values()]) restore(entry);
			},
		};
	};

	return {
		// The layer the copies are shown on, under the scenes.
		layer: ((element) => {
			layer = element;
			return () => {
				layer = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		forScene,
	};
};

export type ScenePropsController = ReturnType<typeof createSceneProps>;
