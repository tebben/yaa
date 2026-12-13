// Themes beyond the built-in ones (docs/spec/01-ui-layout-theming.md,
// Theming): files in the app's themes folder, in a project's `.yaa/themes`,
// and the ones plugins contribute. Core reads them; the window applies them.
import * as z from "zod";

const group = z.record(z.string(), z.string());

// A theme file: its kind and the tokens it sets over the base theme's, in
// the shape of docs/design/tokens.json. The built-in themes are this shape.
export const themeTokens = z.strictObject({
	kind: z.enum(["dark", "light"]),
	shadow: group.exactOptional(),
	color: z.record(z.string(), z.union([z.string(), group])),
});

// A theme file that is not built in also names itself.
export const themeFile = themeTokens.extend({ name: z.string().min(1) });

// Where a theme comes from: the app's themes folder, a project's, or a
// plugin.
export const themeOrigin = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("app") }),
	z.object({
		kind: z.literal("project"),
		project: z.string(),
		projectName: z.string(),
	}),
	z.object({ kind: z.literal("plugin"), plugin: z.string() }),
]);

// One theme file as core found it, with the theme it holds or why it holds
// none. The id is what `appearance.theme` stores: `app.<file>`,
// `project.<project>.<file>` or `<plugin>.<file>`, the file's name without
// `.json`.
export const themeEntry = z.object({
	id: z.string().min(1),
	origin: themeOrigin,
	// The file's path, on the project's machine for a project theme.
	file: z.string(),
	theme: themeFile.nullable(),
	problem: z.string().optional(),
});

// A file's name without its folders and `.json`.
const stem = (path: string) =>
	(path.split("/").pop() ?? path).replace(/\.json$/, "");

export const themeIds = {
	app: (file: string) => `app.${stem(file)}`,
	project: (project: string, file: string) =>
		`project.${project}.${stem(file)}`,
	plugin: (plugin: string, file: string) => `${plugin}.${stem(file)}`,
};

export const themeRequests = {
	// Every theme file, read anew: the app's, each project's and the
	// plugins'.
	"themes.list": {
		params: z.object({}),
		result: z.object({ themes: z.array(themeEntry) }),
	},
};

export const themeEvents = {
	// A file in the app's themes folder changed; the list may differ.
	"themes.changed": z.object({}),
};

export type ThemeTokens = z.infer<typeof themeTokens>;
export type ThemeFile = z.infer<typeof themeFile>;
export type ThemeOrigin = z.infer<typeof themeOrigin>;
export type ThemeEntry = z.infer<typeof themeEntry>;
