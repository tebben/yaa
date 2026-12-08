// The fields of a DOM KeyboardEvent this needs; the package has no DOM types.
type KeyEvent = {
	key: string;
	code: string;
	ctrlKey: boolean;
	shiftKey: boolean;
	altKey: boolean;
	metaKey: boolean;
};

const MODIFIERS = ["ctrl", "shift", "alt", "meta"];
const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "AltGraph"]);
const NAMED: Readonly<Record<string, string>> = { " ": "space" };

// Letters and digits by their physical key, so `shift+h` is h with shift
// held, not the H it types; other keys by name: `escape`, `arrowup`, `f5`.
const keyName = ({ key, code }: KeyEvent): string => {
	const letter = /^Key([A-Z])$/.exec(code)?.[1];
	if (letter !== undefined) return letter.toLowerCase();
	const digit = /^Digit(\d)$/.exec(code)?.[1];
	if (digit !== undefined) return digit;
	return NAMED[key] ?? key.toLowerCase();
};

// The event in keybindings.json form, `ctrl+shift+p`, or undefined while
// only modifiers are down.
export const keyFromEvent = (event: KeyEvent): string | undefined => {
	if (MODIFIER_KEYS.has(event.key)) return undefined;
	// A typed plus is the key `+`, whether the layout needs Shift for it or not.
	const held = [
		event.ctrlKey,
		event.shiftKey && event.key !== "+",
		event.altKey,
		event.metaKey,
	];
	const modifiers = MODIFIERS.filter((_, index) => held[index]);
	return [...modifiers, keyName(event)].join("+");
};

// The parts of one key: its modifiers, then its name, which is `+` for the
// plus key, written `+` or `ctrl++`.
const splitOne = (key: string): string[] =>
	key.endsWith("+")
		? [...key.slice(0, -1).split("+").filter(Boolean), "+"]
		: key.split("+");

const normalizeOne = (key: string): string => {
	const parts = splitOne(key);
	const name = parts.slice(-1);
	const modifiers = MODIFIERS.filter((modifier) => parts.includes(modifier));
	return [...modifiers, ...name].join("+");
};

// The modifiers of a keybindings.json key, each key of a sequence included,
// in the order keyFromEvent gives them, so `shift+ctrl+p` matches too.
export const normalizeKey = (key: string): string =>
	key.split(" ").map(normalizeOne).join(" ");

// A key as a row of the leader menu shows it: what it types, such as `g`,
// `G` or `/`, or the key's short name.
export const keyLabel = (key: string): string => {
	if (key === "space") return "␣";
	if (key === "tab") return "⇥";
	const letter = /^shift\+([a-z])$/.exec(key)?.[1];
	if (letter !== undefined) return letter.toUpperCase();
	return key.length === 1 ? key : keyParts(key).join(" ");
};

const capitalize = (part: string) =>
	part.charAt(0).toUpperCase() + part.slice(1);

// `ctrl+shift+p` as the keys to show, `["Ctrl", "Shift", "P"]`, for
// tooltips and the palette; a sequence shows its keys one after another.
export const keyParts = (key: string): string[] =>
	key.split(" ").flatMap(splitOne).map(capitalize);
