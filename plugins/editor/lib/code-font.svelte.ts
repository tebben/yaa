import { fontStack } from "@yaa/ui";
import type { EditorSettings } from "./editor-options.ts";

// The font stack of the code editors: the settings' font before the app's
// code font, read from the page's root.
export const codeFont = (settings: EditorSettings) =>
	fontStack(
		settings["editor.fontFamily"],
		getComputedStyle(document.documentElement)
			.getPropertyValue("--font-mono")
			.trim(),
	);
