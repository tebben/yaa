import type { IconSource } from "./icon-source.ts";
import type { Option } from "./option.ts";

// A choice in a menu, with an optional icon, a line saying more and a short
// note beside it.
export type MenuItem = Option & {
	icon?: IconSource | undefined;
	description?: string | undefined;
	detail?: string | undefined;
};

// A further list in a menu under a heading, with a choice of its own.
// `focused` puts focus on its choice when the menu opens.
export type MenuSection = {
	heading: string;
	items: readonly MenuItem[];
	value: string;
	onselect: (value: string) => void;
	focused?: boolean | undefined;
};
