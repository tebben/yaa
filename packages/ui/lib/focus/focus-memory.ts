import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import { arrive, isEditable } from "./text-field.ts";

// An element with tabindex -1 is for the mouse only, such as a tree's
// chevron: keys skip it.
const FOCUSABLE = [
	"button:not(:disabled)",
	"a[href]",
	"input:not(:disabled)",
	"select:not(:disabled)",
	"textarea:not(:disabled)",
	"[tabindex]",
]
	.map((selector) => `${selector}:not([tabindex="-1"])`)
	.join(", ");

// The items keyboard focus can land on inside the container, in page order.
export const focusableItems = (container: HTMLElement): HTMLElement[] => [
	...container.querySelectorAll<HTMLElement>(FOCUSABLE),
];

// Where keyboard focus lands for the element: the element itself or the
// nearest item around it that keys move between, else, for text in no item
// such as a chat message, the nearest that takes focus at all, such as its
// scroll area or panel.
export const closestFocusable = (element: Element): HTMLElement | null =>
	element.closest<HTMLElement>(FOCUSABLE) ??
	element.closest<HTMLElement>("[tabindex]");

// Marks a row's primary item, or a wrapper whose first item is: where
// vertical keys land on the row (docs/decisions/0112-generic-keyboard-navigation.md).
export const NAV_PRIMARY = "[data-nav-primary], [data-row]";

// A list row whose items keys step between.
const ROW = ".yaa-row, [data-nav-row]";

// The element if it is still in the container.
const within = (container: HTMLElement, element: HTMLElement | undefined) =>
	element?.isConnected === true && container.contains(element)
		? element
		: undefined;

const available = (element: HTMLElement) =>
	!element.matches(":disabled, [aria-disabled='true']") &&
	element.checkVisibility({ visibilityProperty: true });

const usable = (element: Element | null | undefined) =>
	element instanceof HTMLElement && available(element) ? element : undefined;

// The control an element names: a label's, or one that is labelled by it.
const labelledControl = (element: Element) => {
	if (element instanceof HTMLLabelElement) return usable(element.control);
	if (element.id === "") return undefined;
	return usable(
		document.querySelector(`[aria-labelledby~="${CSS.escape(element.id)}"]`),
	);
};

// The row's primary item, as vertical keys land on it, else its first.
const rowPrimary = (row: Element) => {
	const items = [...row.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
		available,
	);
	return (
		items.find((item) => {
			const marked = item.closest(NAV_PRIMARY);
			return marked !== null && row.contains(marked);
		}) ?? items[0]
	);
};

// Where keyboard focus goes for text in the element, such as a flash jump's
// match: the control the text is in, else the control it names, as a label
// or a row's title does, else the nearest element that takes focus.
export const focusTargetOf = (element: Element): HTMLElement | null => {
	const control = element.closest(FOCUSABLE);
	for (
		let at: Element | null = element;
		at !== null && at !== control;
		at = at.parentElement
	) {
		const named =
			labelledControl(at) ?? (at.matches(ROW) ? rowPrimary(at) : undefined);
		if (named !== undefined) return named;
	}
	return closestFocusable(element);
};

const nextFrame = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// Remembers, per container, the item inside it that last had focus, so
// focus coming back to the container lands there: a shell region or a dock
// panel (docs/spec/01-ui-layout-theming.md). It also remembers the text
// field that last had focus, for keys that go back to editing.
export const createFocusMemory = () => {
	const last = new WeakMap<HTMLElement, HTMLElement>();
	const lastField = new WeakMap<HTMLElement, HTMLElement>();
	let entry = 0;

	const fallback = (container: HTMLElement) => {
		const remembered = within(container, last.get(container));
		return (
			(remembered !== undefined && available(remembered)
				? remembered
				: undefined) ??
			focusableItems(container).find(available) ??
			container
		);
	};

	const preferred = async (
		container: HTMLElement,
		options: FocusOptions | undefined,
		request: number,
	) => {
		const before = document.activeElement;
		let interrupted = false;
		const interrupt = () => {
			interrupted = true;
		};
		document.addEventListener("focusin", interrupt, true);
		document.addEventListener("pointerdown", interrupt, true);
		document.addEventListener("keydown", interrupt, true);
		window.addEventListener("blur", interrupt);
		try {
			await tick();
			for (let frame = 0; frame <= 3; frame++) {
				if (
					interrupted ||
					entry !== request ||
					document.activeElement !== before ||
					!container.isConnected ||
					!container.checkVisibility({ visibilityProperty: true })
				)
					return;
				const scope = container.querySelector<HTMLElement>(
					"[data-focus-entry-scope]",
				);
				if (scope === null || !available(scope)) break;
				const target = scope.querySelector<HTMLElement>("[data-focus-entry]");
				if (target !== null && available(target)) {
					arrive(target, options);
					return;
				}
				if (frame < 3) await nextFrame();
			}
			arrive(fallback(container), options);
		} finally {
			document.removeEventListener("focusin", interrupt, true);
			document.removeEventListener("pointerdown", interrupt, true);
			document.removeEventListener("keydown", interrupt, true);
			window.removeEventListener("blur", interrupt);
		}
	};

	// The text field focus last had in the container, or else its first.
	const field = (container: HTMLElement) =>
		within(container, lastField.get(container)) ??
		focusableItems(container).find(isEditable);

	return {
		// Records focus moving onto an item of the container; the container
		// itself, focused when it has no items or by a click on its
		// background, is not an item.
		track: ((container) => {
			const remember = (event: FocusEvent) => {
				const { target } = event;
				if (target instanceof HTMLElement && target !== container) {
					last.set(container, target);
					if (isEditable(target)) lastField.set(container, target);
				}
			};
			container.addEventListener("focusin", remember);
			return () => container.removeEventListener("focusin", remember);
		}) satisfies Attachment<HTMLElement>,
		// An opted-in scope names its preferred item with data-focus-entry.
		// Otherwise use the last item, first available item, or container.
		enter(container: HTMLElement, options?: FocusOptions) {
			const request = ++entry;
			if (container.querySelector("[data-focus-entry-scope]") !== null) {
				void preferred(container, options, request);
			} else arrive(fallback(container), options);
		},
		hasField(container: HTMLElement) {
			return field(container) !== undefined;
		},
		// Focuses the text field the container had last, or its first, to edit
		// it.
		edit(container: HTMLElement) {
			field(container)?.focus({ focusVisible: true });
		},
	};
};

export type FocusMemory = ReturnType<typeof createFocusMemory>;
