// Input types that take no typed text.
const NOT_TEXT = new Set([
	"button",
	"checkbox",
	"color",
	"file",
	"hidden",
	"image",
	"radio",
	"range",
	"reset",
	"submit",
]);

const PARKED = "data-parked";

// An element keys could type into as text: a text input, a text area or
// editable content.
const takesText = (element: Element | null) =>
	(element instanceof HTMLInputElement && !NOT_TEXT.has(element.type)) ||
	element instanceof HTMLTextAreaElement ||
	(element instanceof HTMLElement && element.isContentEditable);

const CHECKABLE_ROLES = new Set(["switch", "checkbox", "radio"]);

// A checkbox, radio button or switch, which Space toggles.
export const isCheckable = (element: Element | null) =>
	(element instanceof HTMLInputElement &&
		(element.type === "checkbox" || element.type === "radio")) ||
	CHECKABLE_ROLES.has(element?.getAttribute("role") ?? "");

// A slider, such as the drawer's resize handle, which keeps Left, Right,
// Home and End for itself.
export const isSlider = (element: Element | null) =>
	element?.getAttribute("role") === "slider" ||
	(element instanceof HTMLInputElement && element.type === "range");

export const isParked = (element: Element | null) =>
	element?.hasAttribute(PARKED) === true;

// A field being edited, such as the menu's search or the chat's prompt: keys
// typed there are text, and Escape parks it (docs/spec/01-ui-layout-theming.md).
// A widget that takes the keyboard for itself, such as a terminal, captures
// keys, so Escape stays with it.
export const isTextField = (element: Element | null) =>
	takesText(element) && !isParked(element);

// Anything keys type into now: a field being edited, or an editor that takes
// text through the EditContext API, such as the code editor.
export const isTextEntry = (element: Element | null) =>
	isTextField(element) ||
	(element instanceof HTMLElement &&
		"editContext" in element &&
		Boolean(element.editContext));

// The attribute that makes editable content a field that can be parked, as
// a text area is, such as the chat's prompt. A code editor is not one.
export const PARKABLE_CONTENT = "data-parkable";

const blockInput = (event: Event) => event.preventDefault();

// Stops editing a field while focus stays on it: a parked field takes no
// typed text, so keys such as J and K act around it. A click on it, or
// focus leaving it, ends that; `unpark` does by key. Editable content that
// is parkable refuses input while parked, and an editor behind it that
// changes its text by key watches for that (`watchParked`); other editable
// content stays as it is.
export const park = (element: Element | null) => {
	if (
		!(element instanceof HTMLElement) ||
		!takesText(element) ||
		isParked(element)
	) {
		return;
	}
	if (element.isContentEditable && !element.hasAttribute(PARKABLE_CONTENT)) {
		return;
	}
	if (
		element instanceof HTMLInputElement ||
		element instanceof HTMLTextAreaElement
	) {
		// A read-only field of its own is not ours to change.
		if (element.readOnly) return;
		element.readOnly = true;
	} else element.addEventListener("beforeinput", blockInput);
	element.setAttribute(PARKED, "");
	const end = () => unpark(element);
	element.addEventListener("blur", end, { once: true });
	element.addEventListener("pointerdown", end, { once: true });
};

export const unpark = (element: Element | null) => {
	if (!isParked(element) || !(element instanceof HTMLElement)) return;
	if (
		element instanceof HTMLInputElement ||
		element instanceof HTMLTextAreaElement
	) {
		element.readOnly = false;
	} else element.removeEventListener("beforeinput", blockInput);
	element.removeAttribute(PARKED);
};

// Calls `listener` each time the field is parked or edited again, so what
// belongs to typing, such as a list of suggestions, can go with it.
export const watchParked = (
	field: Element,
	listener: (parked: boolean) => void,
) => {
	const observer = new MutationObserver(() => listener(isParked(field)));
	observer.observe(field, { attributeFilter: [PARKED] });
	return () => observer.disconnect();
};

const FRAME = "data-focus-frame";

// Marks the element around a widget that types, such as a terminal's screen:
// keys that move focus into the widget land on the frame, which takes no
// text, until a key or a click goes in.
export const focusFrame = (element: HTMLElement) => {
	element.tabIndex = 0;
	element.setAttribute(FRAME, "");
	return () => element.removeAttribute(FRAME);
};

// Moves keyboard focus onto an item; a text field it lands on is parked, and
// a framed widget keeps focus on its frame, so arriving is not editing.
export const arrive = (item: HTMLElement, options?: FocusOptions) => {
	const frame = item.closest<HTMLElement>(`[${FRAME}]`);
	if (frame !== null) {
		frame.focus(options);
		return;
	}
	if (takesText(item)) park(item);
	item.focus(
		item.hasAttribute("data-nav-scroll")
			? { ...options, preventScroll: true }
			: options,
	);
};

// Moves focus onto a text field to edit it, parked or not.
export const editField = (field: HTMLElement, options?: FocusOptions) => {
	unpark(field);
	field.focus(options);
};

// Whether the element can be edited: a text field, parked or not.
export const isEditable = takesText;
