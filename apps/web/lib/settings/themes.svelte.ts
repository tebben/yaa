import { errorMessage } from "@yaa/contracts/errors";
import type { ThemeEntry } from "@yaa/contracts/themes";
import { type Theme, themes } from "@yaa/ui/themes";
import type { CoreConnection } from "../core-connection.ts";
import { themeChoicesOf } from "./theme-choices.ts";

// The themes the app can wear: the built-in ones and the files core reads,
// listed again when a file in the app's folder or a plugin changes, and on
// `read`, such as when the picker opens.
export const createThemes = ({
	core: { client, onRestart },
	report,
	onChange,
}: {
	core: CoreConnection;
	report(message: string): void;
	// The list changed, so the worn theme may have.
	onChange(): void;
}) => {
	let entries = $state.raw<readonly ThemeEntry[]>([]);
	// Whether the first list is in, or failed; until then a theme from a file
	// is not known yet.
	let ready = $state(false);
	const listed = $derived(themeChoicesOf(entries));
	const byId = $derived(new Map(listed.choices.map((one) => [one.id, one])));

	const read = () =>
		client.request("themes.list", {}).then(
			(next) => {
				entries = next.themes;
				ready = true;
				onChange();
			},
			(reason: unknown) => {
				report(`Themes unreadable: ${errorMessage(reason)}`);
				ready = true;
				onChange();
			},
		);
	void read();
	onRestart(() => void read());
	client.subscribe("themes.changed", () => void read());
	client.subscribe("plugins.changed", () => void read());

	return {
		get ready() {
			return ready;
		},
		get choices() {
			return listed.choices;
		},
		get problems() {
			return listed.problems;
		},
		// The theme with the id, or the base theme for one not found, such as a
		// file since removed.
		theme: (id: string): Theme => byId.get(id)?.theme ?? themes.yaa,
		read,
	};
};

export type ThemesController = ReturnType<typeof createThemes>;
