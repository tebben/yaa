// An item of a context menu: what it says, the key caps of its command's key
// if it has one, and what choosing it runs.
export type ContextMenuItem = {
	label: string;
	keys?: readonly string[] | undefined;
	disabled?: boolean | undefined;
	run: () => void;
};
