import type { Context } from "@yaa/commands/when";
import type { ContextMenuOptions } from "@yaa/plugin-api/ui";
import type { ContextMenuItem } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";

type Claim = {
	location: string;
	options: ContextMenuOptions;
	element: HTMLElement;
};

// The window's one context menu (docs/spec/01-ui-layout-theming.md). Views
// mark what has a menu with `on`. A contextmenu event, from a right click or
// from the Menu key or Shift F10 on what has focus, belongs to the innermost
// marked element it passed on its way up. As the menu opens, what it opened
// on becomes what the commands act on: the element takes focus, unless focus
// is in it already, and its `open` runs.
export const createContextMenus = (
	menu: (location: string, at: Context) => readonly ContextMenuItem[],
) => {
	const claims = new WeakMap<Event, Claim>();
	let closing: (() => void) | undefined;
	// What the open menu is on, marked with `data-menu-target`.
	let marked: HTMLElement | undefined;
	const close = () => {
		marked?.removeAttribute("data-menu-target");
		marked = undefined;
		const done = closing;
		closing = undefined;
		done?.();
	};

	return {
		on:
			(
				location: string,
				options: ContextMenuOptions = {},
			): Attachment<HTMLElement> =>
			(element) => {
				const claim = (event: MouseEvent) => {
					if (!claims.has(event)) {
						claims.set(event, { location, options, element });
					}
				};
				element.addEventListener("contextmenu", claim);
				return () => element.removeEventListener("contextmenu", claim);
			},
		// The items of the menu an event opens, none when no marked element
		// had it or none of its items can run there.
		items(event: MouseEvent): readonly ContextMenuItem[] {
			close();
			const claim = claims.get(event);
			if (claim === undefined) return [];
			const { location, options, element } = claim;
			if (!element.contains(document.activeElement)) {
				element.focus({ preventScroll: true });
			}
			options.open?.(event);
			closing = options.close;
			const items = menu(location, options.keys?.() ?? {});
			if (items.length === 0) close();
			else if (options.mark !== false) {
				marked = element;
				element.setAttribute("data-menu-target", "");
			}
			return items;
		},
		// Once the chosen item has run, or the menu closed without one.
		close,
		// Opens the menu of what has focus, as the Menu key does, under it. In
		// the editor and the terminal what has focus sits at the cursor.
		openOnFocus() {
			const on = document.activeElement;
			if (!(on instanceof HTMLElement) || on === document.body) return;
			const box = on.getBoundingClientRect();
			on.dispatchEvent(
				new MouseEvent("contextmenu", {
					bubbles: true,
					cancelable: true,
					clientX: box.left,
					clientY: box.bottom,
				}),
			);
		},
	};
};

export type ContextMenus = ReturnType<typeof createContextMenus>;
