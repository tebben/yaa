import type { editor } from "monaco-editor/editor";
import "./scrollbar.css";

// The width of the app's thin scrollbar (packages/ui/styles.css), measured,
// since CSS names it only as thin.
const width = () => {
	const probe = document.createElement("div");
	probe.style.cssText = "position: absolute; overflow: scroll; width: 50px";
	document.body.append(probe);
	const measured = probe.offsetWidth - probe.clientWidth;
	probe.remove();
	return measured;
};

// Monaco's options for scrollbars like the app's thin ones;
// scrollbar.css draws the rest.
export const scrollbarOptions = (): editor.IEditorOptions => {
	const size = width();
	return {
		scrollbar: {
			vertical: "visible",
			horizontal: "visible",
			verticalScrollbarSize: size,
			horizontalScrollbarSize: size,
			verticalSliderSize: 6,
			horizontalSliderSize: 6,
			verticalHasArrows: true,
			horizontalHasArrows: true,
			arrowSize: 12,
			scrollByPage: true,
			useShadows: false,
		},
		overviewRulerBorder: false,
	};
};

// The diff's overview ruler shows the position and scrolls both sides, so they
// have no vertical scrollbar of their own.
export const diffScrollbarOptions = (): editor.IEditorOptions => {
	const options = scrollbarOptions();
	return {
		...options,
		scrollbar: {
			...options.scrollbar,
			vertical: "hidden",
			verticalHasArrows: false,
		},
	};
};
