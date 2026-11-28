// How long after one Escape a second leaves insert mode.
const WINDOW_MS = 400;

type KeyPress = {
	key: string;
	repeat: boolean;
	ctrlKey: boolean;
	shiftKey: boolean;
	altKey: boolean;
	metaKey: boolean;
	timeStamp: number;
};

// Tells, of each key pressed in a terminal, whether it is the second Escape in
// a row, close enough on the first to mean leaving insert mode rather than
// two keys for the program (docs/spec/07-editor-files-terminal.md).
export const createDoubleEscape = () => {
	let first: number | undefined;
	return (press: KeyPress): boolean => {
		const held = press.ctrlKey || press.altKey || press.metaKey;
		if (press.key !== "Escape" || held || press.shiftKey) {
			first = undefined;
			return false;
		}
		if (press.repeat) return false;
		const second = first !== undefined && press.timeStamp - first <= WINDOW_MS;
		first = second ? undefined : press.timeStamp;
		return second;
	};
};
