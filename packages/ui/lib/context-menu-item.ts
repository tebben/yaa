// An item of a context menu: what it says, the key caps of its command's key
// if it has one, and what choosing it runs. A line goes between items of
// different groups; a dangerous one, which deletes or discards, is red.
export type ContextMenuItem = {
	label: string;
	keys?: readonly string[] | undefined;
	group?: string | undefined;
	danger?: boolean | undefined;
	disabled?: boolean | undefined;
	run: () => void;
};
