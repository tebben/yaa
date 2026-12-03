import { errorMessage } from "@yaa/contracts/errors";
import { menuWidthRange } from "@yaa/contracts/menu";
import { clampSize } from "@yaa/ui";
import { tokenValues } from "@yaa/ui/tokens";
import type { CoreClient } from "../core-connection.ts";

export const createMenuWidth = (
	client: CoreClient,
	report: (message: string) => void,
) => {
	const defaultValue = Number.parseFloat(tokenValues["spacing-menu"]);
	let value = $state(defaultValue);
	let changed = false;
	const fail = (reason: unknown) =>
		report(`Left menu width: ${errorMessage(reason)}`);
	client.request("menu.getWidth", {}).then(({ width }) => {
		if (!changed && width !== null) value = width;
	}, fail);
	return {
		defaultValue,
		...menuWidthRange,
		get value() {
			return value;
		},
		onchange(next: number) {
			changed = true;
			value = clampSize(next, menuWidthRange);
		},
		oncommit() {
			changed = true;
			client.request("menu.saveWidth", { width: value }).catch(fail);
		},
	};
};
