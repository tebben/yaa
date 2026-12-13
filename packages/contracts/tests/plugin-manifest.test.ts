import { describe, expect, it } from "vitest";
import { pluginManifest } from "../plugin-manifest.ts";

const hello = {
	id: "hello",
	version: "0.1.0",
	main: "dist/main.js",
	ui: "dist/ui.js",
	styles: "dist/ui.css",
	contributes: {
		commands: [{ id: "hello.greet", title: "Say hello" }],
		keybindings: [{ key: "ctrl+alt+h", command: "hello.greet" }],
		panels: [
			{ id: "hello", title: "Hello", category: "App", icon: "icon.svg" },
		],
	},
};

const messages = (manifest: unknown) => {
	const result = pluginManifest.safeParse(manifest);
	return result.success
		? []
		: result.error.issues.map(({ message }) => message);
};

describe("plugin manifest schema", () => {
	it("takes theme files with names of their own and https install pages", () => {
		const themed = (themes: string[], install: string) =>
			messages({
				...hello,
				contributes: {
					themes,
					providers: [{ id: "hello", title: "Hello", install }],
				},
			});
		expect(
			themed(["themes/dusk.json", "themes/dawn.json"], "https://example.com"),
		).toEqual([]);
		expect(
			themed(["themes/dusk.json", "more/dusk.json"], "https://a.io"),
		).toEqual([
			"Theme hello.dusk is listed twice: theme files need different names",
		]);
		expect(themed(["themes/dusk.css"], "https://a.io")).toEqual([
			"Expected a .json file",
		]);
		expect(themed([], "http://a.io")).toHaveLength(1);
	});

	it("accepts a plugin with a command, a key and a panel", () => {
		expect(messages(hello)).toEqual([]);
	});

	it("defaults the activation events and contributions", () => {
		expect(pluginManifest.parse({ id: "bare", version: "1.0.0" })).toEqual({
			id: "bare",
			version: "1.0.0",
			activationEvents: [],
			contributes: {
				commands: [],
				keybindings: [],
				menus: [],
				keyGroups: [],
				panels: [],
				overlays: [],
				sections: [],
				footerItems: [],
				scenes: [],
				providers: [],
				connectors: [],
				kbSpaces: [],
				kbExtractors: [],
				kbOcrEngines: [],
				kbSources: [],
				workflowSteps: [],
				workflowEvents: [],
				workflowViews: [],
				workflowTemplates: [],
				themes: [],
			},
		});
	});

	it("takes workflow steps, events, views and templates, each the plugin's own", () => {
		const workflows = (contributes: object) =>
			messages({
				...hello,
				contributes: { ...hello.contributes, ...contributes },
			});
		expect(
			workflows({
				workflowSteps: [
					{
						id: "hello.shout",
						title: "Shout",
						settings: {
							text: { type: "text", label: "Text" },
							tone: {
								type: "choice",
								label: "Tone",
								options: ["loud", "soft"],
								default: "loud",
							},
						},
						outputs: { text: { type: "string" } },
						view: "hello.card",
					},
				],
				workflowEvents: [{ name: "hello.greeted", title: "Greeted" }],
				workflowViews: [{ id: "hello.card", title: "Card" }],
				workflowTemplates: ["workflows/shout.json"],
			}),
		).toEqual([]);
		expect(
			workflows({
				workflowSteps: [
					{
						id: "other.shout",
						title: "Shout",
						settings: {
							tone: { type: "choice", label: "Tone", default: "x" },
							times: { type: "number", label: "Times", default: "1" },
						},
						view: "hello.missing",
					},
				],
				workflowEvents: [
					{ name: "hello.greeted", title: "Greeted" },
					{ name: "hello.greeted", title: "Again" },
				],
				workflowTemplates: ["../outside.json"],
			}),
		).toEqual(
			expect.arrayContaining([
				"A choice has options, and only a choice",
				"Expected a number",
				"Expected hello.<name>",
				"hello.greeted is listed twice",
				"Expected a view of workflowViews",
				"Expected a path inside the plugin folder",
			]),
		);
		const { main: _main, ui: _ui, styles: _styles, ...bare } = hello;
		expect(
			messages({
				...bare,
				contributes: {
					workflowEvents: [{ name: "hello.greeted", title: "Greeted" }],
					workflowViews: [{ id: "hello.card", title: "Card" }],
				},
			}),
		).toEqual([
			"Workflow steps and events need a backend module",
			"Workflow views need a UI module",
		]);
	});

	it("takes knowledge base spaces, extractors, OCR engines and sources, each the plugin's own", () => {
		const parsed = pluginManifest.safeParse({
			id: "wiki",
			version: "1.0.0",
			contributes: {
				kbSpaces: [{ name: "pages", title: "Wiki pages" }],
				kbExtractors: [
					{ id: "wiki.docx", title: "Word", extensions: [".docx"] },
				],
				kbOcrEngines: [{ id: "other.ocr", title: "OCR", local: true }],
				kbSources: [{ id: "wiki.pages", title: "Wiki" }],
			},
		});
		expect(parsed.success).toBe(false);
		expect(parsed.error?.issues.map((issue) => issue.path)).toEqual([
			["contributes", "kbOcrEngines", 0, "id"],
		]);
		expect(
			pluginManifest.parse({
				id: "wiki",
				version: "1.0.0",
				contributes: { kbSpaces: [{ name: "pages", title: "Wiki pages" }] },
			}).contributes.kbSpaces,
		).toEqual([{ name: "pages", title: "Wiki pages", privacy: "local" }]);
		expect(
			pluginManifest.safeParse({
				id: "wiki",
				version: "1.0.0",
				contributes: {
					kbExtractors: [{ id: "wiki.x", title: "X", extensions: ["docx"] }],
				},
			}).success,
		).toBe(false);
	});

	it("puts a panel in a worktree's grid unless it says otherwise, and keeps what needs a worktree out of a project's", () => {
		const panel = (fields: object, extra: object = {}) => ({
			...hello,
			contributes: {
				...hello.contributes,
				...extra,
				panels: [{ ...hello.contributes.panels[0], ...fields }],
			},
		});
		expect(pluginManifest.parse(panel({})).contributes.panels[0]).toMatchObject(
			{ scopes: ["worktree"], fullscreen: false },
		);
		expect(messages(panel({ scopes: ["worktree", "project"] }))).toEqual([]);
		expect(messages(panel({ scopes: [] }))).not.toEqual([]);
		expect(
			messages(
				panel({
					scopes: ["project"],
					opensFiles: true,
					showsTerminals: true,
					goToKeys: ["leader h h"],
				}),
			),
		).toEqual(
			Array(3).fill("Only a panel that can be in a worktree's grid has this"),
		);
		const reveal = {
			commands: [{ id: "hello.greet", panel: "hello", reveal: true }],
		};
		expect(messages(panel({ scopes: ["project"] }, reveal))).toEqual([
			"A project panel's command cannot reveal it",
		]);
		expect(
			messages(panel({ scopes: ["worktree", "project"] }, reveal)),
		).toEqual([]);
	});

	it("lets only a view's command reveal it", () => {
		const reveal = (command: object) => ({
			...hello,
			contributes: {
				...hello.contributes,
				keybindings: [],
				commands: [{ id: "hello.greet", title: "Say hello", ...command }],
			},
		});
		expect(messages(reveal({ panel: "hello", reveal: true }))).toEqual([]);
		expect(messages(reveal({ reveal: true }))).toEqual([
			"Only a panel's, overlay's, section's or scene's command can reveal it",
		]);
	});

	it("puts its own commands in context menus", () => {
		const menus = (items: object[]) => ({
			...hello,
			contributes: { ...hello.contributes, menus: items },
		});
		expect(
			messages(
				menus([
					{ menu: "files.file", command: "hello.greet", title: "Greet" },
					{ menu: "project", command: "hello.greet", when: "!inputFocus" },
				]),
			),
		).toEqual([]);
		expect(
			messages(menus([{ menu: "files.file", command: "git.stage" }])),
		).toEqual(["Expected a command this plugin contributes"]);
		expect(
			messages(menus([{ menu: "Files file", command: "hello.greet" }])),
		).toEqual(["Expected an id such as files.file"]);
	});

	it("accepts an overlay with commands that run in it", () => {
		const search = {
			...hello,
			contributes: {
				overlays: [{ id: "hello.search", title: "Search" }],
				commands: [
					{
						id: "hello.search",
						title: "Search",
						overlay: "hello.search",
						reveal: true,
					},
					{ id: "hello.next", overlay: "hello.search" },
				],
				keybindings: [
					{ key: "ctrl+shift+s", command: "hello.search", global: true },
					{ key: "enter", command: "hello.next" },
				],
			},
		};
		expect(messages(search)).toEqual([]);
		const { ui, styles, ...headless } = search;
		expect(messages(headless)).toContain("Overlays need a UI module");
	});

	it("rejects an overlay command of no overlay, or of a panel too", () => {
		const command = (fields: object) => ({
			...hello,
			contributes: {
				...hello.contributes,
				overlays: [{ id: "hello.search", title: "Search" }],
				keybindings: [],
				commands: [{ id: "hello.greet", title: "Say hello", ...fields }],
			},
		});
		expect(messages(command({ overlay: "hello.gone" }))).toEqual([
			"Expected an overlay this plugin contributes",
		]);
		expect(
			messages(command({ overlay: "hello.search", panel: "hello" })),
		).toEqual([
			"A command runs in one of a panel, an overlay, a section or a scene",
		]);
	});

	it("accepts a scene with commands that run in it", () => {
		const yap = (
			fields: object,
			scenes: object[] = [{ id: "hello.yap", title: "Yap" }],
		) => ({
			...hello,
			main: undefined,
			contributes: {
				scenes,
				commands: [{ id: "hello.show", title: "Show", ...fields }],
			},
		});
		expect(messages(yap({ scene: "hello.yap", reveal: true }))).toEqual([]);
		expect(messages(yap({ scene: "hello.gone" }))).toEqual([
			"Expected a scene this plugin contributes",
		]);
		expect(
			messages(yap({ scene: "hello.yap" }, [{ id: "yap", title: "Yap" }])),
		).toEqual([
			"Expected hello or hello.<name>",
			"Expected a scene this plugin contributes",
		]);
		expect(
			messages({
				...yap({ scene: "hello.yap" }),
				ui: undefined,
				styles: undefined,
			}),
		).toEqual(["Scenes need a UI module"]);
	});

	it("accepts a section with commands that run in it", () => {
		const notes = {
			...hello,
			contributes: {
				sections: [
					{
						id: "hello.notes",
						title: "Notes",
						icon: "icon.svg",
						placement: "top",
						menu: true,
						goToKeys: ["leader x n"],
					},
				],
				commands: [
					{
						id: "hello.newNote",
						title: "New note",
						section: "hello.notes",
						reveal: true,
					},
					{ id: "hello.archiveNote", section: "hello.notes" },
				],
				keybindings: [
					{ key: "ctrl+shift+n", command: "hello.newNote", global: true },
					{ key: "e", command: "hello.archiveNote" },
				],
			},
		};
		expect(messages(notes)).toEqual([]);
		const { ui, styles, ...headless } = notes;
		expect(messages(headless)).toContain("Sections need a UI module");
	});

	it("rejects section errors and commands targeting unknown or multiple hosts", () => {
		const { main: _main, ...noMain } = hello;
		expect(
			messages({
				...noMain,
				contributes: {
					sections: [
						{ id: "hello", title: "One", icon: "icon.svg" },
						{ id: "hello", title: "Two", icon: "icon.svg" },
					],
				},
			}),
		).toContain("Section hello is listed twice");
		expect(
			messages({
				...noMain,
				contributes: {
					sections: [{ id: "other", title: "Other", icon: "icon.svg" }],
				},
			}),
		).toContain("Expected hello or hello.<name>");
		expect(
			messages({
				...noMain,
				contributes: {
					sections: [{ id: "hello", title: "Hello", icon: "icon.svg" }],
					commands: [{ id: "hello.act", section: "hello.missing" }],
				},
			}),
		).toEqual(["Expected a section this plugin contributes"]);
		expect(
			messages({
				...noMain,
				contributes: {
					panels: [
						{ id: "hello", title: "Hello", category: "App", icon: "i.svg" },
					],
					sections: [{ id: "hello", title: "Hello", icon: "icon.svg" }],
					commands: [
						{
							id: "hello.act",
							title: "Act",
							panel: "hello",
							section: "hello",
						},
					],
				},
			}),
		).toEqual([
			"A command runs in one of a panel, an overlay, a section or a scene",
		]);
	});

	it("rejects ids, versions and fields it does not know", () => {
		expect(messages({ ...hello, id: "Hello" })).not.toEqual([]);
		expect(messages({ ...hello, version: "1" })).not.toEqual([]);
		expect(messages({ ...hello, activationEvents: ["*"] })).not.toEqual([]);
		expect(messages({ ...hello, mian: "dist/main.js" })).not.toEqual([]);
	});

	it("rejects paths that leave the plugin folder", () => {
		expect(messages({ ...hello, main: "../core/main.js" })).not.toEqual([]);
		expect(messages({ ...hello, ui: "/etc/ui.js" })).not.toEqual([]);
		expect(messages({ ...hello, ui: "dist/../../ui.js" })).not.toEqual([]);
	});

	it("rejects contributions outside the plugin's namespace or listed twice", () => {
		const contributes = (patch: object) =>
			messages({ ...hello, contributes: { ...hello.contributes, ...patch } });
		expect(
			contributes({ commands: [{ id: "palette.open", title: "Open" }] }),
		).toContain("Expected hello or hello.<name>");
		expect(
			contributes({
				commands: [
					{ id: "hello.greet", title: "A" },
					{ id: "hello.greet", title: "B" },
				],
			}),
		).toContain("Command hello.greet is listed twice");
		expect(
			contributes({
				panels: [{ id: "chat", title: "Chat", category: "App", icon: "i.svg" }],
			}),
		).toContain("Expected hello or hello.<name>");
	});

	it("rejects keys bound to commands the plugin does not contribute", () => {
		expect(
			messages({
				...hello,
				contributes: {
					...hello.contributes,
					keybindings: [{ key: "ctrl+w", command: "-panel.close" }],
				},
			}),
		).toContain("Expected a command this plugin contributes");
	});

	it("accepts panel commands without a backend, for its own panels only", () => {
		const { main: _main, ...noMain } = hello;
		const inPanel = (panel: string) =>
			messages({
				...noMain,
				contributes: {
					...hello.contributes,
					commands: [{ id: "hello.greet", title: "Say hello", panel }],
				},
			});
		expect(inPanel("hello")).toEqual([]);
		expect(inPanel("chat")).toContain(
			"Expected a panel this plugin contributes",
		);
	});

	it("accepts a provider of its own, with a backend to register it", () => {
		const providing = (id: string, patch: object = {}) =>
			messages({
				id: "agent",
				version: "1.0.0",
				main: "dist/main.js",
				agent: "dist/agent.js",
				contributes: { providers: [{ id, title: "Agent", icon: "icon.svg" }] },
				...patch,
			});
		expect(providing("agent")).toEqual([]);
		expect(providing("claude")).toContain("Expected agent or agent.<name>");
		expect(providing("agent", { main: undefined })).toContain(
			"Providers need a backend module",
		);
		expect(providing("agent", { contributes: {} })).toContain(
			"An agent module belongs to a provider",
		);
		expect(
			providing("agent", {
				contributes: {
					providers: [{ id: "agent", title: "Agent", icon: "../escape.svg" }],
				},
			}),
		).toContain("Expected a path inside the plugin folder");
	});

	it("rejects commands without a backend and panels without a UI module", () => {
		const { main: _main, ...noMain } = hello;
		const { ui: _ui, styles: _styles, ...noUi } = hello;
		expect(messages(noMain)).toContain("Commands need a backend module");
		expect(messages(noUi)).toContain("Panels need a UI module");
	});

	it("validates connector contributions, namespace, categories, terms and backend", () => {
		const connecting = (connector: object, patch: object = {}) =>
			messages({
				id: "gh",
				version: "1.0.0",
				main: "dist/main.js",
				contributes: { connectors: [connector] },
				...patch,
			});
		expect(
			connecting({
				id: "gh",
				title: "GitHub",
				icon: "icon.svg",
				categories: ["source-control", "issue-tracker"],
				auth: { kind: "terminal", login: "gh auth login" },
				terms: {
					singular: "pull request",
					plural: "pull requests",
					short: "PR",
				},
			}),
		).toEqual([]);
		expect(
			connecting({
				id: "other",
				title: "Other",
				categories: ["issue-tracker"],
				auth: { kind: "none" },
			}),
		).toContain("Expected gh or gh.<name>");
		expect(
			connecting({
				id: "gh",
				title: "Jira",
				categories: ["issue-tracker"],
				auth: { kind: "none" },
				terms: { singular: "issue", plural: "issues", short: "IS" },
			}),
		).toContain("Terms apply only to source-control connectors");
		expect(
			connecting({
				id: "gh",
				title: "Dup",
				categories: ["issue-tracker", "issue-tracker"],
				auth: { kind: "none" },
			}),
		).toContain("Connector categories must be unique");
		expect(
			connecting(
				{
					id: "gh",
					title: "GitHub",
					categories: ["source-control"],
					auth: { kind: "none" },
				},
				{ main: undefined },
			),
		).toContain("Connectors need a backend module");
	});
});
