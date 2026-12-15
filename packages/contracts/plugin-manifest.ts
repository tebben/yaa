import * as z from "zod";
import { appEventType } from "./app-events.ts";
import { connectorCategory } from "./connectors.ts";
import { spacePrivacy } from "./kb.ts";
import { keybinding, leaderSequence } from "./keybindings.ts";
import { permissionModeMapping } from "./permission-modes.ts";
import { providerCapability } from "./providers.ts";
import {
	coreSettings,
	type SettingDefinitions,
	settingSchema,
	settingSpec,
} from "./settings.ts";
import { changeRequestTerms } from "./source-control.ts";
import { themeIds } from "./themes.ts";
import { tokenReport } from "./usage-protocol.ts";
import {
	pluginStepType,
	pluginWorkflowEvent,
	pluginWorkflowView,
} from "./workflow.ts";

// plugin.json (docs/spec/03-plugins.md). Core reads it from disk and sends it
// to the renderer, so both ends parse it with this schema.

export const pluginId = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]*$/,
		"Expected lower-case letters, digits and -, starting with a letter",
	);

// A file inside the plugin folder, such as dist/ui.js.
const pluginPath = z
	.string()
	.regex(
		/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))\S+$/,
		"Expected a path inside the plugin folder",
	);

// Exact optionals, so a missing field stays missing on its way to the
// renderer's command registry.
// The colour of a leader menu group's icons, a `color.tone` token.
export const keyTone = z.enum([
	"blue",
	"green",
	"orange",
	"red",
	"purple",
	"cyan",
	"neutral",
]);

// A named group of the leader menu, such as `leader g` for git.
const pluginKeyGroup = z.strictObject({
	key: leaderSequence,
	title: z.string().min(1),
	icon: pluginPath,
	tone: keyTone,
});

const pluginCommand = z.strictObject({
	id: z.string(),
	// An SVG file for its row in the leader menu, in place of its panel's or
	// group's icon.
	icon: pluginPath.exactOptional(),
	// What the palette lists it as. A panel's command without one is reached
	// by its keys only.
	title: z.string().min(1).exactOptional(),
	category: z.string().min(1).exactOptional(),
	when: z.string().min(1).exactOptional(),
	// A command of one of the plugin's panels: it runs in that panel's UI,
	// while the open worktree has the panel. Without it, it runs in the
	// backend.
	panel: z.string().exactOptional(),
	// A command of one of the plugin's overlays, in place of `panel`: it runs
	// in that overlay's UI, while the overlay is open.
	overlay: z.string().exactOptional(),
	// A command of one of the plugin's sections, in place of `panel` and
	// `overlay`: it runs in that section's UI, while that section is active.
	section: z.string().exactOptional(),
	// A command of one of the plugin's scenes, in place of the others: it runs
	// in that scene's UI, while the scene is open.
	scene: z.string().exactOptional(),
	// Opens the panel, overlay, section or scene first when it is not open, so
	// the command can run from elsewhere.
	reveal: z.boolean().exactOptional(),
});

// Where a context menu opens, named by what owns it: `files.file` for a
// file's row in the files panel, `project` for a project in the left menu.
export const menuLocation = z
	.string()
	.regex(
		/^[a-z][a-z0-9-]*(?:\.[a-zA-Z][a-zA-Z0-9]*)*$/,
		"Expected an id such as files.file",
	);

// An item of a context menu: one of the plugin's commands, shown where the
// menu opens while its `when` and the command's hold there. Its title is the
// command's when it has none of its own.
export const menuItem = z.strictObject({
	menu: menuLocation,
	command: z.string(),
	title: z.string().min(1).exactOptional(),
	when: z.string().min(1).exactOptional(),
	// Items of one group stand together; a line parts them from the next.
	group: z.string().min(1).exactOptional(),
	// Whether it deletes or discards something, which shows in red.
	danger: z.boolean().exactOptional(),
});

// Where a section sits in the left rail: above the spacer with Projects, or
// below it above Settings.
export const sectionPlacement = z.enum(["top", "bottom"]);

// A top-level section in the left rail, with its own left drawer and content.
const pluginSection = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	icon: pluginPath,
	placement: sectionPlacement.exactOptional(),
	// Whether the section has a left-menu drawer; defaults to true.
	menu: z.boolean().exactOptional(),
	// The leader sequences that switch to this section.
	goToKeys: z.array(leaderSequence).exactOptional(),
});

// The grid a panel can be added to: a worktree's, or a project's overview.
// A panel that lists both is the same component in each, given what each
// scope offers.
export const panelScope = z.enum(["worktree", "project"]);

// A view in the grid. The icon is an SVG file in the plugin folder, so the
// panel picker shows it before the plugin's UI module loads.
const pluginPanel = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	// What the panel picker keeps it with, such as `Git`.
	category: z.string().min(1),
	icon: pluginPath,
	scopes: z.array(panelScope).min(1).default(["worktree"]),
	// Whether the panel can be shown full screen over the grid.
	fullscreen: z.boolean().default(false),
	// Files opened from anywhere in the app go to this panel.
	opensFiles: z.boolean().exactOptional(),
	// Where terminals the app is asked to show go; the first panel that
	// declares it wins.
	showsTerminals: z.boolean().exactOptional(),
	// The leader sequences that go to the panel.
	goToKeys: z.array(leaderSequence).exactOptional(),
});

// A view over the whole window, such as a search popup, opened by a command
// of its own.
const pluginOverlay = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
});

// A view over the whole window that lets clicks through, such as a mascot,
// opened by a command of its own (docs/decisions/0123-yap-and-scenes.md).
const pluginScene = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
});

// A part of the footer, such as a chip, drawn while a worktree is open. Its
// side is the left for what the worktree's work is, or the right for its
// status.
const footerSide = z.enum(["left", "right"]);

const pluginFooterItem = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	side: footerSide.default("left"),
});

// An agent the plugin connects: its backend module registers how to detect,
// sign in to and start it.
// A web page, opened in the browser.
const installPage = z.url({ protocol: /^https$/, hostname: z.regexes.domain });

const pluginProvider = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	// An SVG file in the plugin folder, drawn as a mask over the text colour.
	icon: pluginPath.exactOptional(),
	capabilities: z.array(providerCapability).default([]),
	// The agent's own command that signs in, which the app runs in a terminal.
	login: z.string().min(1).exactOptional(),
	// How to update the agent: the command, which the app runs in a
	// terminal, and the npm package whose latest version is the agent's
	// latest (docs/spec/05-agents-chat.md, Agents page).
	update: z
		.strictObject({
			command: z.string().min(1),
			npm: z.string().min(1),
		})
		.exactOptional(),
	// A page that says how to install the agent, which the doctor links.
	install: installPage.exactOptional(),
	// Without it, the agent runs in its own mode whatever the worktree's.
	permissionModes: permissionModeMapping.exactOptional(),
	// How its agent's token report maps to usage; without it, the defaults.
	tokenReport: tokenReport.exactOptional(),
});

// A field in a connector's form-based sign-in (such as Jira site, email and
// API token).
const connectorFormField = z.strictObject({
	key: z.string().min(1),
	label: z.string().min(1),
	kind: z.enum(["text", "secret", "url"]),
	placeholder: z.string().exactOptional(),
	description: z.string().exactOptional(),
	// A page where the user gets the value, such as the service's token page.
	link: z
		.strictObject({ label: z.string().min(1), url: z.url() })
		.exactOptional(),
	required: z.boolean().default(true),
});

// A choice an issue tracker asks of each project, such as the Jira project
// keys its panel reads. The project's page in the settings screen shows it
// as a text field, and core keeps its value with the project's connector
// choices under `<connector id>.<key>`.
const connectorProjectField = z.strictObject({
	key: z.string().min(1),
	label: z.string().min(1),
	description: z.string().min(1),
	placeholder: z.string().exactOptional(),
	// `choices` picks any of the options the tracker's `issues.scope` lists,
	// kept as one text separated by commas; `text` by default.
	kind: z.enum(["text", "choices"]).exactOptional(),
	// Folded under its label until opened, for a field that replaces the
	// others, such as a query.
	advanced: z.boolean().exactOptional(),
});

// How a user signs in to a connector.
const connectorAuth = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("terminal"),
		login: z.string().min(1),
		logout: z.string().min(1).exactOptional(),
	}),
	z.strictObject({
		kind: z.literal("form"),
		submitLabel: z.string().min(1).exactOptional(),
		fields: z.array(connectorFormField).min(1),
	}),
	z.strictObject({
		kind: z.literal("none"),
	}),
]);

// A signed-in service a plugin contributes (docs/spec/04-connectors.md).
const pluginConnector = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	description: z.string().min(1).exactOptional(),
	icon: pluginPath.exactOptional(),
	categories: z.array(connectorCategory).min(1),
	auth: connectorAuth,
	// A page that says how to install the CLI it runs, which the doctor links.
	install: installPage.exactOptional(),
	terms: changeRequestTerms.exactOptional(),
	// For an issue tracker: the ids of the project panel and the worktree panel
	// that show its issues, which a plugin may contribute for several
	// connectors.
	issuePanels: z
		.strictObject({ project: z.string().min(1), worktree: z.string().min(1) })
		.exactOptional(),
	// For an issue tracker: what it asks of each project.
	projectFields: z.array(connectorProjectField).exactOptional(),
});

// The plugin's page of the settings screen: its settings, keyed
// `<plugin>.<name>`, in titled groups.
const pluginSettings = z.strictObject({
	title: z.string().min(1),
	description: z.string().min(1),
	icon: pluginPath.exactOptional(),
	groups: z
		.array(
			z.strictObject({
				title: z.string().min(1),
				settings: z.record(z.string(), settingSpec),
			}),
		)
		.min(1),
});

// A space the plugin owns in the knowledge base, `plugin:<id>/<name>`, which
// it may write (docs/spec/16-knowledge-base.md, Spaces and grants).
const pluginKbSpace = z.strictObject({
	name: z
		.string()
		.regex(/^[a-z][a-z0-9-]*$/, "Expected lower-case letters, digits and -"),
	title: z.string().min(1),
	privacy: spacePrivacy.default("local"),
});

// Reads files with these extensions into the knowledge base.
const pluginKbExtractor = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	extensions: z
		.array(z.string().regex(/^\.[a-z0-9]+$/, "Expected .ext, lower case"))
		.min(1),
});

// Reads scanned pages; `local` says it runs on this machine, so a local-only
// space may pick it.
const pluginKbOcrEngine = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
	local: z.boolean(),
});

// Gives a space items to ingest, such as a wiki's pages.
const pluginKbSource = z.strictObject({
	id: z.string(),
	title: z.string().min(1),
});

// Running a contributed command activates the plugin anyway; onStartup
// activates it when core starts.
const activationEvent = z.enum(["onStartup"]);

const contributions = z.strictObject({
	commands: z.array(pluginCommand).default([]),
	keybindings: z.array(keybinding).default([]),
	keyGroups: z.array(pluginKeyGroup).default([]),
	menus: z.array(menuItem).default([]),
	panels: z.array(pluginPanel).default([]),
	overlays: z.array(pluginOverlay).default([]),
	sections: z.array(pluginSection).default([]),
	footerItems: z.array(pluginFooterItem).default([]),
	scenes: z.array(pluginScene).default([]),
	providers: z.array(pluginProvider).default([]),
	connectors: z.array(pluginConnector).default([]),
	kbSpaces: z.array(pluginKbSpace).default([]),
	kbExtractors: z.array(pluginKbExtractor).default([]),
	kbOcrEngines: z.array(pluginKbOcrEngine).default([]),
	kbSources: z.array(pluginKbSource).default([]),
	// Workflow step types, the events the plugin publishes, the views it
	// draws of a step's output, and workflow files offered as templates
	// (docs/spec/10-workflows.md, Plugins).
	workflowSteps: z.array(pluginStepType).default([]),
	workflowEvents: z.array(pluginWorkflowEvent).default([]),
	workflowViews: z.array(pluginWorkflowView).default([]),
	workflowTemplates: z.array(pluginPath).default([]),
	// Theme files, in the format of the user's themes folder
	// (docs/spec/01-ui-layout-theming.md, Theming). A theme's id is the
	// plugin's id, a dot and the file's name without `.json`.
	themes: z
		.array(pluginPath.regex(/\.json$/, "Expected a .json file"))
		.default([]),
	settings: pluginSettings.exactOptional(),
});

const ownId = (plugin: string, id: string) =>
	id === plugin || id.startsWith(`${plugin}.`);

// Whether a command runs in the backend, in the plugin host, rather than in
// one of the plugin's views.
export const runsInBackend = ({
	panel,
	overlay,
	section,
	scene,
}: z.infer<typeof pluginCommand>): boolean =>
	panel === undefined &&
	overlay === undefined &&
	section === undefined &&
	scene === undefined;

export const pluginManifest = z
	.strictObject({
		id: pluginId,
		version: z
			.string()
			.regex(
				/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/,
				"Expected a semver version",
			),
		activationEvents: z.array(activationEvent).default([]),
		// The built backend module, run in the plugin host.
		main: pluginPath.optional(),
		// The built UI module, and the CSS the plugin build extracted from it.
		ui: pluginPath.optional(),
		styles: pluginPath.optional(),
		// The built Node module core runs as an agent process.
		agent: pluginPath.optional(),
		// Loaded in dev mode only.
		devOnly: z.boolean().optional(),
		contributes: contributions.prefault({}),
	})
	.superRefine((manifest, context) => {
		const issue = (path: (string | number)[], message: string) =>
			context.addIssue({ code: "custom", path, message });
		const {
			commands,
			keybindings,
			menus,
			panels,
			overlays,
			sections,
			footerItems,
			scenes,
			providers,
			connectors,
			themes,
		} = manifest.contributes;
		const commandIds = new Set<string>();
		commands.forEach(({ id }, index) => {
			const path = ["contributes", "commands", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (commandIds.has(id)) issue(path, `Command ${id} is listed twice`);
			commandIds.add(id);
		});
		const panelIds = new Set<string>();
		panels.forEach(
			({ id, scopes, opensFiles, showsTerminals, goToKeys }, index) => {
				const path = ["contributes", "panels", index, "id"];
				if (!ownId(manifest.id, id)) {
					issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
				}
				if (panelIds.has(id)) issue(path, `Panel ${id} is listed twice`);
				panelIds.add(id);
				if (!scopes.includes("worktree")) {
					const only = (field: string) =>
						issue(
							["contributes", "panels", index, field],
							"Only a panel that can be in a worktree's grid has this",
						);
					if (opensFiles !== undefined) only("opensFiles");
					if (showsTerminals !== undefined) only("showsTerminals");
					if (goToKeys !== undefined) only("goToKeys");
				}
			},
		);
		const overlayIds = new Set<string>();
		overlays.forEach(({ id }, index) => {
			const path = ["contributes", "overlays", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (overlayIds.has(id)) issue(path, `Overlay ${id} is listed twice`);
			overlayIds.add(id);
		});
		const sectionIds = new Set<string>();
		sections.forEach(({ id }, index) => {
			const path = ["contributes", "sections", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (sectionIds.has(id)) issue(path, `Section ${id} is listed twice`);
			sectionIds.add(id);
		});
		const footerItemIds = new Set<string>();
		footerItems.forEach(({ id }, index) => {
			const path = ["contributes", "footerItems", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (footerItemIds.has(id)) {
				issue(path, `Footer item ${id} is listed twice`);
			}
			footerItemIds.add(id);
		});
		const sceneIds = new Set<string>();
		scenes.forEach(({ id }, index) => {
			const path = ["contributes", "scenes", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (sceneIds.has(id)) issue(path, `Scene ${id} is listed twice`);
			sceneIds.add(id);
		});
		const themeIdsSeen = new Set<string>();
		themes.forEach((path, index) => {
			const id = themeIds.plugin(manifest.id, path);
			if (themeIdsSeen.has(id)) {
				issue(
					["contributes", "themes", index],
					`Theme ${id} is listed twice: theme files need different names`,
				);
			}
			themeIdsSeen.add(id);
		});
		const providerIds = new Set<string>();
		providers.forEach(({ id }, index) => {
			const path = ["contributes", "providers", index, "id"];
			if (!ownId(manifest.id, id)) {
				issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
			}
			if (providerIds.has(id)) issue(path, `Provider ${id} is listed twice`);
			providerIds.add(id);
		});
		const connectorIds = new Set<string>();
		connectors.forEach(
			({ id, categories, terms, issuePanels, projectFields }, index) => {
				const path = ["contributes", "connectors", index, "id"];
				if (!ownId(manifest.id, id)) {
					issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
				}
				if (connectorIds.has(id)) {
					issue(path, `Connector ${id} is listed twice`);
				}
				connectorIds.add(id);
				if (new Set(categories).size !== categories.length) {
					issue(
						["contributes", "connectors", index, "categories"],
						"Connector categories must be unique",
					);
				}
				if (terms !== undefined && !categories.includes("source-control")) {
					issue(
						["contributes", "connectors", index, "terms"],
						"Terms apply only to source-control connectors",
					);
				}
				if (
					issuePanels !== undefined &&
					!categories.includes("issue-tracker")
				) {
					issue(
						["contributes", "connectors", index, "issuePanels"],
						"Issue panels apply only to issue-tracker connectors",
					);
				}
				if (
					projectFields !== undefined &&
					!categories.includes("issue-tracker")
				) {
					issue(
						["contributes", "connectors", index, "projectFields"],
						"Project fields apply only to issue-tracker connectors",
					);
				}
				if (
					projectFields !== undefined &&
					new Set(projectFields.map(({ key }) => key)).size !==
						projectFields.length
				) {
					issue(
						["contributes", "connectors", index, "projectFields"],
						"Project field keys must be unique",
					);
				}
			},
		);
		const spaceNames = new Set<string>();
		manifest.contributes.kbSpaces.forEach(({ name }, index) => {
			if (spaceNames.has(name)) {
				issue(
					["contributes", "kbSpaces", index, "name"],
					`Space ${name} is listed twice`,
				);
			}
			spaceNames.add(name);
		});
		for (const field of [
			"kbExtractors",
			"kbOcrEngines",
			"kbSources",
		] as const) {
			const ids = new Set<string>();
			manifest.contributes[field].forEach(({ id }, index) => {
				const path = ["contributes", field, index, "id"];
				if (!ownId(manifest.id, id)) {
					issue(path, `Expected ${manifest.id} or ${manifest.id}.<name>`);
				}
				if (ids.has(id)) issue(path, `${id} is listed twice`);
				ids.add(id);
			});
		}
		for (const [field, ids] of [
			["workflowSteps", manifest.contributes.workflowSteps.map(({ id }) => id)],
			[
				"workflowEvents",
				manifest.contributes.workflowEvents.map(({ name }) => name),
			],
			["workflowViews", manifest.contributes.workflowViews.map(({ id }) => id)],
		] as const) {
			const seen = new Set<string>();
			ids.forEach((id, index) => {
				const path = [
					"contributes",
					field,
					index,
					field === "workflowEvents" ? "name" : "id",
				];
				if (!id.startsWith(`${manifest.id}.`)) {
					issue(path, `Expected ${manifest.id}.<name>`);
				}
				if (field === "workflowEvents" && appEventType.safeParse(id).success) {
					issue(path, `${id} is one of core's events`);
				}
				if (seen.has(id)) issue(path, `${id} is listed twice`);
				seen.add(id);
			});
		}
		const views = new Set(
			manifest.contributes.workflowViews.map(({ id }) => id),
		);
		manifest.contributes.workflowSteps.forEach(({ view }, index) => {
			if (view !== undefined && !views.has(view)) {
				issue(
					["contributes", "workflowSteps", index, "view"],
					`Expected a view of workflowViews`,
				);
			}
		});
		const settingKeys = new Set<string>();
		manifest.contributes.settings?.groups.forEach(({ settings }, group) => {
			for (const [key, spec] of Object.entries(settings)) {
				const path = [
					"contributes",
					"settings",
					"groups",
					group,
					"settings",
					key,
				];
				if (!key.startsWith(`${manifest.id}.`)) {
					issue(path, `Expected ${manifest.id}.<name>`);
				}
				if (Object.hasOwn(coreSettings, key)) {
					issue(path, `Core defines ${key}`);
				}
				if (settingKeys.has(key)) issue(path, `Setting ${key} is listed twice`);
				settingKeys.add(key);
				if (
					spec.enabledBy !== undefined &&
					!Object.hasOwn(settings, spec.enabledBy)
				) {
					issue([...path, "enabledBy"], "Expected a setting of this group");
				}
			}
		});
		keybindings.forEach(({ command, global }, index) => {
			if (
				global !== undefined &&
				commands.some(
					(listed) => listed.id === command && runsInBackend(listed),
				)
			) {
				issue(
					["contributes", "keybindings", index, "global"],
					"Only a panel's, overlay's, section's or scene's command has keys bound to it",
				);
			}
			if (!commandIds.has(command)) {
				issue(
					["contributes", "keybindings", index, "command"],
					"Expected a command this plugin contributes",
				);
			}
		});
		menus.forEach(({ command }, index) => {
			if (!commandIds.has(command)) {
				issue(
					["contributes", "menus", index, "command"],
					"Expected a command this plugin contributes",
				);
			}
		});
		commands.forEach((command, index) => {
			const { panel, overlay, section, scene, title, reveal } = command;
			const path = (field: string) => ["contributes", "commands", index, field];
			if (runsInBackend(command)) {
				if (reveal !== undefined) {
					issue(
						path("reveal"),
						"Only a panel's, overlay's, section's or scene's command can reveal it",
					);
				}
				if (title === undefined) {
					issue(path("title"), "A backend command needs a title");
				}
			}
			const views = { panel, overlay, section, scene };
			const named = Object.entries(views).filter(
				([, value]) => value !== undefined,
			);
			const second = named[1];
			if (second !== undefined) {
				issue(
					path(second[0]),
					"A command runs in one of a panel, an overlay, a section or a scene",
				);
			}
			if (panel !== undefined && !panelIds.has(panel)) {
				issue(path("panel"), "Expected a panel this plugin contributes");
			}
			const scopes = panels.find(({ id }) => id === panel)?.scopes;
			if (reveal !== undefined && scopes && !scopes.includes("worktree")) {
				issue(path("reveal"), "A project panel's command cannot reveal it");
			}
			if (overlay !== undefined && !overlayIds.has(overlay)) {
				issue(path("overlay"), "Expected an overlay this plugin contributes");
			}
			if (section !== undefined && !sectionIds.has(section)) {
				issue(path("section"), "Expected a section this plugin contributes");
			}
			if (scene !== undefined && !sceneIds.has(scene)) {
				issue(path("scene"), "Expected a scene this plugin contributes");
			}
		});
		if (commands.some(runsInBackend) && manifest.main === undefined) {
			issue(["main"], "Commands need a backend module");
		}
		if (providers.length > 0 && manifest.main === undefined) {
			issue(["main"], "Providers need a backend module");
		}
		if (connectors.length > 0 && manifest.main === undefined) {
			issue(["main"], "Connectors need a backend module");
		}
		if (
			(manifest.contributes.workflowSteps.length > 0 ||
				manifest.contributes.workflowEvents.length > 0) &&
			manifest.main === undefined
		) {
			issue(["main"], "Workflow steps and events need a backend module");
		}
		if (
			manifest.contributes.workflowViews.length > 0 &&
			manifest.ui === undefined
		) {
			issue(["ui"], "Workflow views need a UI module");
		}
		if (manifest.agent !== undefined && providers.length === 0) {
			issue(["agent"], "An agent module belongs to a provider");
		}
		if (panels.length > 0 && manifest.ui === undefined) {
			issue(["ui"], "Panels need a UI module");
		}
		if (overlays.length > 0 && manifest.ui === undefined) {
			issue(["ui"], "Overlays need a UI module");
		}
		if (sections.length > 0 && manifest.ui === undefined) {
			issue(["ui"], "Sections need a UI module");
		}
		if (footerItems.length > 0 && manifest.ui === undefined) {
			issue(["ui"], "Footer items need a UI module");
		}
		if (scenes.length > 0 && manifest.ui === undefined) {
			issue(["ui"], "Scenes need a UI module");
		}
		if (manifest.styles !== undefined && manifest.ui === undefined) {
			issue(["styles"], "Styles belong to a UI module");
		}
	});

export type PluginManifest = z.infer<typeof pluginManifest>;
export type FooterSide = z.infer<typeof footerSide>;
export type PluginCommand = z.infer<typeof pluginCommand>;
export type MenuItem = z.infer<typeof menuItem>;
export type PluginPanel = z.infer<typeof pluginPanel>;
export type PanelScope = z.infer<typeof panelScope>;
export type PluginOverlay = z.infer<typeof pluginOverlay>;
export type PluginScene = z.infer<typeof pluginScene>;
export type PluginSection = z.infer<typeof pluginSection>;
export type SectionPlacement = z.infer<typeof sectionPlacement>;
export type PluginProvider = z.infer<typeof pluginProvider>;
export type ConnectorFormField = z.infer<typeof connectorFormField>;
export type ConnectorAuth = z.infer<typeof connectorAuth>;
export type PluginConnector = z.infer<typeof pluginConnector>;
export type KeyTone = z.infer<typeof keyTone>;
export type PluginSettings = z.infer<typeof pluginSettings>;

// The schemas of the settings a plugin contributes, by key.
export const pluginSettingDefinitions = ({
	contributes,
}: PluginManifest): SettingDefinitions =>
	Object.fromEntries(
		(contributes.settings?.groups ?? []).flatMap(({ settings }) =>
			Object.entries(settings).map(
				([key, spec]) => [key, settingSchema(spec)] as const,
			),
		),
	);
