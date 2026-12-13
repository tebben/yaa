import { Menu } from "electron";

// The app's keys are its own, so no menu's accelerators may take them
// (docs/spec/01-ui-layout-theming.md). macOS is the exception: there the
// edit menu's items are what make Cmd C, Cmd V and the rest work in text
// fields, and the app menu holds Quit; their keys use Cmd, which no app key
// does.
export const setAppMenu = () => {
	Menu.setApplicationMenu(
		process.platform === "darwin"
			? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }])
			: null,
	);
};
