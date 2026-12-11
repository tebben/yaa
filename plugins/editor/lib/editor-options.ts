import { coreSettings } from "@yaa/contracts/settings";
import * as z from "zod";

// The editor's settings, as plugin.json declares them, and the app's vim
// settings, which the editor follows; the app sends them checked and with
// their defaults.
export const editorSettings = z.object({
	"editor.fontFamily": z.string(),
	"editor.fontSize": z.number(),
	"editor.lineHeight": z.number(),
	"editor.fontLigatures": z.boolean(),
	"editor.fontWeight": z.enum(["300", "400", "500", "600"]),
	"editor.letterSpacing": z.number(),
	"editor.wrapTabs": z.boolean(),
	"editor.previewTabs": z.boolean(),
	"editor.wordWrap": z.enum(["off", "on", "wordWrapColumn"]),
	"editor.wordWrapColumn": z.number(),
	"editor.lineNumbers": z.enum(["on", "relative", "off"]),
	"editor.renderWhitespace": z.enum([
		"none",
		"selection",
		"boundary",
		"trailing",
		"all",
	]),
	"editor.renderLineHighlight": z.enum(["none", "gutter", "line", "all"]),
	"editor.stickyScroll": z.boolean(),
	"editor.indentGuides": z.boolean(),
	"editor.bracketPairColorization": z.boolean(),
	"editor.scrollBeyondLastLine": z.boolean(),
	"editor.foldArrows": z.enum(["hover", "always", "off"]),
	"editor.matchBrackets": z.boolean(),
	"editor.selectionMatches": z.boolean(),
	"editor.ruler": z.number(),
	"editor.scrollMarks": z.boolean(),
	"editor.detectIndentation": z.boolean(),
	"editor.tabSize": z.number(),
	"editor.insertSpaces": z.boolean(),
	"editor.cursorStyle": z.enum(["line", "block", "underline"]),
	"editor.cursorBlinking": z.enum([
		"blink",
		"smooth",
		"phase",
		"expand",
		"solid",
	]),
	"editor.cursorWidth": z.number(),
	"editor.smoothCaret": z.boolean(),
	"editor.smoothScrolling": z.boolean(),
	"keyboard.vim": coreSettings["keyboard.vim"],
	"keyboard.vimEscape": coreSettings["keyboard.vimEscape"],
	"keyboard.vimEscapeTimeout": coreSettings["keyboard.vimEscapeTimeout"],
});

export type EditorSettings = z.infer<typeof editorSettings>;
