import Puzzle from "@lucide/svelte/icons/puzzle";
import { defaultKeybindings } from "@yaa/commands/default-keybindings";
import { keyLabel } from "@yaa/commands/key-chord";
import type { Context } from "@yaa/commands/when";
import { errorMessage } from "@yaa/contracts/errors";
import type { PluginManifest } from "@yaa/contracts/plugin-manifest";
import type { Place } from "@yaa/contracts/projects";
import { modelChoice } from "@yaa/contracts/settings";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import type { PanelKind } from "@yaa/ui/dock";
import {
	isCheckable,
	isParked,
	isSlider,
	isTextEntry,
	isTextField,
} from "@yaa/ui/focus";
import { tick } from "svelte";
import { appCommands } from "./app-commands.ts";
import {
	createCommands,
	createListViews,
	type Layer,
	overlayLayer,
	receiveFrameKeys,
	takeFrameKeys,
} from "./commands/index.ts";
import type { CoreConnection } from "./core-connection.ts";
import { createDoctor, doctorCommands } from "./doctor/index.ts";
import {
	createFailures,
	failureCommands,
	recentPick,
} from "./failures/index.ts";
import { createFlash, flashCommands } from "./flash/index.ts";
import { createRegions } from "./focus/index.ts";
import { createLeaderMenu, keyGroups, leaderCommands } from "./leader/index.ts";
import { createContextMenus } from "./menus/index.ts";
import {
	createLinkRouter,
	createNavigation,
	type NavigationLocation,
	navigationCommands,
	resolveLocation,
} from "./navigation/index.ts";
import { createNewIssue, newIssueCommands } from "./new-issue/index.ts";
import {
	createNotifications,
	createSoundPlayer,
	notificationCommands,
} from "./notifications/index.ts";
import { createOverlays } from "./overlays/index.ts";
import { createOverview, createProjectConnectors } from "./overview/index.ts";
import { createPalette } from "./palette/index.ts";
import {
	createConnectorAccess,
	createPluginRegistrations,
	createPlugins,
	overviewScope,
	PluginsPanel,
} from "./plugins/index.ts";
import {
	createIssueLookup,
	createProjectMenu,
	createProjects,
	createSshProjects,
	createWorktrees,
	projectCommands,
	projectMenus,
} from "./projects/index.ts";
import { createRequests } from "./requests/index.ts";
import {
	createFloor,
	createSceneProps,
	createScenes,
	watchSurfaces,
} from "./scenes/index.ts";
import type { SectionItem } from "./sections/index.ts";
import {
	createSections,
	pluginSectionCommands,
	sectionCommands,
} from "./sections/index.ts";
import { createSettings, settingsCommands } from "./settings/index.ts";
import { createMenuWidth } from "./shell/index.ts";
import { createSwitcher, switcherCommands } from "./switcher/index.ts";
import { createTerminalLinks } from "./terminals/index.ts";
import { createUpdates, updateCommands } from "./updates/index.ts";
import {
	createViewActions,
	createViews,
	type PanelEntry,
	panelCommands,
	viewCommands,
} from "./views/index.ts";
import {
	createWorkflowStart,
	RUN_PANEL,
	workflowCommands,
	workflowMenus,
} from "./workflows/index.ts";
import { stateBadges } from "./worktree-state.ts";

// The app's composition root: the plugins, the projects and their
// worktrees, their views, the left menu, focus across the
// shell's regions, the commands with their keys, and the palette.
export const createWorkbench = (core: CoreConnection) => {
	const { client } = core;
	const log = (message: string) =>
		void client.request("logs.write", { level: "warn", message }).catch(
			// Core is unreachable, which the footer says already.
			() => undefined,
		);
	const failures = createFailures({ log });
	const { report, clear } = failures;
	// Shows until a new core connects.
	const unreachable = (reason: unknown) =>
		failures.hold("core", `Core unreachable: ${errorMessage(reason)}`);
	core.onRestart(() => failures.clear("core"));
	const menuWidth = createMenuWidth(client, report);

	const sections = createSections();
	// Forwarded to `createPlugins`, bound to `showSection` once regions exist.
	let openSection = (id: string) => sections.show(id);

	// The grid is on screen in a worktree's view, inside the Projects section.
	const overlays = createOverlays({
		onScreen: () =>
			sections.activeId !== "projects" || dock() === undefined
				? undefined
				: projects.worktree?.id,
		mount: (id, worktree, close) => plugins.mountOverlay(id, worktree, close),
	});
	const scenes = createScenes({
		mount: (id, close) => plugins.mountScene(id, close),
		save: (ids) => {
			client
				.request("scenes.saveOpen", { ids: [...ids] })
				.catch((reason: unknown) =>
					report(`Open scenes: ${errorMessage(reason)}`),
				);
		},
	});
	const sceneProps = createSceneProps();
	const floor = createFloor();
	const overviewOnScreen = () =>
		sections.activeId === "projects" && projects.view === "overview"
			? projects.selected?.id
			: undefined;
	// Shows a page of the settings screen, at the row `target` names.
	const openSettings = (page: string, target?: string) => {
		settings.show(page, target);
		openSection("settings");
	};
	// Shows the project's page in the settings screen.
	const openProjectSettings = (project: string, target?: string) =>
		openSettings(`project:${project}`, target);
	const prepareWorktree = async (projectId: string, worktreeId: string) => {
		projects.go({ project: projectId, worktree: worktreeId });
		openSection("projects");
		await views.whenOpen(worktreeId);
		await tick();
	};
	// Runs a worktree panel's command once the worktree's grid is there.
	const runIn = (project: string, worktree: string, command?: string) => {
		if (command === undefined) return;
		prepareWorktree(project, worktree).then(
			() => commands.run(command),
			(reason: unknown) => report(errorMessage(reason)),
		);
	};
	const lists = createListViews();
	const contextMenus = createContextMenus((location, at) =>
		commands.menu(location, at),
	);
	// Before the plugins, whose views open it; what it reads of the settings
	// and the worktrees it reads only once it opens.
	const newIssue = createNewIssue({
		client,
		connectors: createConnectorAccess({ core, track: (stop) => stop }),
		connectorTitle: async (id) =>
			(await plugins.connectors()).find((connector) => connector.id === id)
				?.title ?? id,
		modelOf: (project) => {
			const parsed = modelChoice.safeParse(
				settings.valuesAt({ project })?.["generate.issueModel"],
			);
			return parsed.success ? parsed.data : null;
		},
		setModelOf: (project, model) =>
			settings.write(
				settings.originAt("generate.issueModel", { project }) === "project"
					? {
							key: "generate.issueModel",
							value: model,
							layer: { kind: "project", id: project },
						}
					: { key: "generate.issueModel", value: model },
			),
		createWorktreeFromIssue: (project, issue) =>
			worktrees.createFromIssue(project, issue),
		report,
	});
	const plugins = createPlugins({
		core,
		lists,
		newIssue,
		// Workflows start only once a view asks, after `workflowStart` exists.
		workflows: { start: (project, item) => workflowStart.start(project, item) },
		terminals: createTerminalLinks(core),
		// Panels render only after `settings` exists.
		settings: {
			watch: (listener) => settings.watch(listener),
			set: (key, value) => settings.set(key, value),
			get loaded() {
				return settings.loaded;
			},
		},
		report,
		clear,
		// Panels render and commands run only after `projects` exists.
		worktree: (id) => projects.locate(id)?.worktree,
		openWorktree: () => projects.worktree?.id,
		// Docks and the palette come later; plugins reach for them only once a
		// panel or command runs.
		dock: (id) => views.docks.get(id),
		reveal: (worktree, kind, takeOver) =>
			views.reveal(worktree, kind, takeOver),
		goToPanel: (worktree, kind) => views.goTo(worktree, kind),
		peekPanel: (worktree, kind) => views.peek(worktree, kind),
		project: (id) => projects.project(id),
		projectOf: (worktree) => projects.locate(worktree)?.project,
		openSettings,
		archiveOrDeleteWorktree: (project, worktree) =>
			worktrees.end.ask(project, worktree),
		openWorktreeForRef: (project, branch, ref, command) =>
			worktrees.forRef(project, branch, ref, (worktree) =>
				runIn(project, worktree, command),
			),
		createWorktreeFromIssue: (project, issue) =>
			worktrees.createFromIssue(project, issue),
		openProjectSettings,
		issueTrackers: (project) => projectConnectors.eligible(project),
		chooseIssueTracker: (project, connector) =>
			projectConnectors.setTracker(project, connector),
		openOverview: overviewOnScreen,
		overviewDock: (id) => overview.docks.get(id),
		watchProject: (projectId, listener) =>
			projects.watchProject(projectId, listener),
		openProjectWorktree(projectId, worktreeId, command) {
			const found = projects.locate(worktreeId);
			if (found?.project.id !== projectId) return;
			if (found.worktree.archived) {
				worktrees.restore(projectId, worktreeId, () =>
					runIn(projectId, worktreeId, command),
				);
			} else {
				projects.go({ project: projectId, worktree: worktreeId });
				runIn(projectId, worktreeId, command);
			}
			openSection("projects");
		},
		prepareWorktree,
		overlays: {
			openId: () => overlays.open?.id,
			onScreen: overlays.onScreen,
			show: overlays.show,
		},
		pick: (source) => palette.pick(source),
		keysFor: (command) => commands.keysFor(command),
		contextMenu: (location, options) => contextMenus.on(location, options),
		runCommand: (command) => commands.run(command),
		openLink: (link) => links.open(link),
		sections: {
			activeId: () => sections.activeId,
			show: (id) => openSection(id),
			setCrumbs: sections.setPluginCrumbs,
		},
		scenes: { isOpen: scenes.isOpen, show: scenes.show },
		watchSurfaces: watchSurfaces(
			() => dock()?.groups ?? [],
			() => floor.top,
		),
		propsForScene: sceneProps.forScene,
		projects: {
			watch: (listener) => projects.watch(listener),
			openWorktree(projectId, worktreeId) {
				const found = projects.locate(worktreeId);
				if (found?.project.id !== projectId || found.worktree.archived) return;
				projects.go({ project: projectId, worktree: worktreeId });
				openSection("projects");
			},
		},
	});
	// The list a panel of the open worktree or project overview registered.
	const listOf = (view: string | undefined) => {
		if (view === undefined) return undefined;
		if (projects.view === "overview") {
			return (
				projects.selected && lists.of(overviewScope(projects.selected.id), view)
			);
		}
		const { worktree } = projects;
		return worktree ? lists.of(worktree.id, view) : undefined;
	};
	const appKinds = new Map<string, PanelKind>([
		[
			"plugins",
			{
				title: "Plugins",
				category: "App",
				icon: Puzzle,
				component: PluginsPanel,
				fullscreen: false,
			},
		],
	]);
	const appEntries = new Map<string, PanelEntry>(
		[...appKinds].map(([id, kind]) => [id, { ...kind, scopes: ["worktree"] }]),
	);
	const worktreeKindsOf = (manifests: readonly PluginManifest[]) =>
		new Map([...appKinds, ...plugins.kindsOf(manifests, "worktree")]);
	const projectKindsOf = (manifests: readonly PluginManifest[]) =>
		plugins.kindsOf(manifests, "project");
	const views = createViews({
		client,
		kinds: plugins.manifests.then(worktreeKindsOf),
		fail: unreachable,
		// Splits run only once the commands do.
		onSplit: () => commands.run("panel.split.right"),
	});
	// The projects' settings pages read and write the choices; the overview
	// and the plugins' panels follow them.
	// The panel a project's overview shows while it has no issue tracker.
	const NO_TRACKER_PANEL = "issues";
	const projectConnectors = createProjectConnectors({
		client,
		connectors: plugins.connectors,
		project: (id) => projects.project(id),
		showPanel: (project, panel) => overview.goTo(project, panel),
		openProject: (project) => {
			projects.go({ project });
			openSection("projects");
		},
		report,
	});
	const overview = createOverview({
		client,
		kinds: plugins.manifests.then(projectKindsOf),
		fail: unreachable,
		onSplit: () => commands.run("panel.split.right"),
		// Without a tracker, the Issues panel, which offers to choose one.
		trackerPanel: (project) =>
			projectConnectors.config(project) === undefined
				? undefined
				: (projectConnectors.trackerOf(project)?.issuePanels?.project ??
					NO_TRACKER_PANEL),
	});
	const player = createSoundPlayer();
	// A worktree to run a sign-in in: the open one, else any.
	const activeWorktree = () =>
		projects.worktree?.id ??
		views.docks.keys().next().value ??
		projects.projects
			.flatMap(({ worktrees }) => worktrees)
			.find(({ archived }) => !archived)?.id;
	const openTerminal = (worktreeId: string, terminalId: string) => {
		const project = projects.locate(worktreeId)?.project;
		if (project === undefined) return;
		void prepareWorktree(project.id, worktreeId).then(
			() => plugins.showTerminal(worktreeId, terminalId),
			unreachable,
		);
	};
	const doctor = createDoctor({ core, report, activeWorktree, openTerminal });
	doctor.showOnFirstRun();
	const settings = createSettings({
		core,
		manifests: plugins.manifests,
		onManifestsChanged: plugins.onManifestsChanged,
		playSound: player.play,
		report,
		restyle: () => {
			for (const dock of views.docks.values()) dock.restyle();
			for (const dock of overview.docks.values()) dock.restyle();
		},
		activeWorktree,
		projects: () => projects.projects,
		projectConnectors,
		openTerminal,
	});
	const projects = createProjects({
		core,
		report,
		clear,
		log,
		opening: views.open,
		openingOverview: overview.open,
		listed: (list) => {
			views.keep(list);
			overview.keep(list);
		},
	});
	// Does what selecting the place in the left menu does.
	const go = (place: Place) => {
		projects.go(place);
		openSection("projects");
	};
	// Opening a row goes to its place.
	const switcher = createSwitcher({
		projects,
		section: () => sections.active,
		go,
		clearError: (id) => worktrees.clearError(id),
		markRead: (id) => worktrees.markRead(id),
		enterDock: () => regions.enter("dock"),
	});
	const notifications = createNotifications({
		core,
		player,
		report,
		openLink: (link) => links.open(link),
	});
	const links = createLinkRouter({
		projectOf: (worktree) => projects.locate(worktree)?.project.id,
		hasProject: (project) => projects.project(project) !== undefined,
		go,
		goToPanel: (project, worktree, panel) => {
			prepareWorktree(project, worktree).then(
				() => views.goTo(worktree, panel),
				(reason: unknown) => report(errorMessage(reason)),
			);
		},
		openSection: (section, path) => plugins.openSectionLink(section, path),
		report,
	});
	const updates = createUpdates({
		core,
		report,
		working: () =>
			projects.projects.some(({ worktrees }) =>
				worktrees.some(({ id }) => {
					const state = projects.stateOf(id);
					return state === "running" || state === "attention";
				}),
			),
	});
	// The dock on screen: the open worktree's, or the selected project's
	// overview.
	const dock = () => {
		if (sections.activeId !== "projects") return undefined;
		if (projects.view === "overview") {
			return projects.selected && overview.docks.get(projects.selected.id);
		}
		const { worktree } = projects;
		return worktree && views.docks.get(worktree.id);
	};
	let menuOpen = $state(true);
	const menuVisible = $derived(menuOpen && sections.active.hasMenu);
	const regions = createRegions({
		dock,
		menuOpen: () => menuVisible,
		focusChrome: () => settings.focusHeaderFooter,
	});
	const flash = createFlash({ highlight: regions.highlight });

	const toggleMenu = () => {
		if (!sections.active.hasMenu) return;
		const leaving = regions.current() === "menu";
		menuOpen = !menuOpen;
		if (menuOpen) {
			tick().then(() => {
				if (menuVisible) regions.enter("menu");
			});
		} else if (leaving) {
			regions.enter("dock");
		}
	};
	const showSection = (id: string) => {
		sections.show(id);
		if (regions.current() === "menu" && !sections.active.hasMenu) {
			tick().then(() => regions.enter("dock"));
		}
	};
	openSection = showSection;
	const clickSection = (id: string) => {
		if (id === sections.activeId) {
			toggleMenu();
			return;
		}
		showSection(id);
	};

	const context = (): Context => ({
		"panel.kind": dock()?.activeKind,
		"project.selected": projects.selected !== undefined,
		"project.ssh": projects.selected?.ssh !== undefined,
		"worktree.open": projects.worktree !== undefined,
		"worktree.selected": (projects.worktree?.index ?? 0) > 0,
		"worktree.done":
			projects.worktree !== undefined &&
			projects.stateOf(projects.worktree.id) === "done",
		"worktree.error":
			projects.worktree !== undefined &&
			projects.stateOf(projects.worktree.id) === "error",
		"worktree.unread":
			projects.worktree !== undefined &&
			projects.stateOf(projects.worktree.id) === "unread",
		"focus.region": regions.current(),
		"focus.list": regions.list(),
		"focus.highlight": regions.highlighted,
		inputFocus: isTextEntry(document.activeElement),
		textField: isTextField(document.activeElement),
		"focus.parked": isParked(document.activeElement),
		"focus.checkable": isCheckable(document.activeElement),
		"focus.slider": isSlider(document.activeElement),
		"palette.open": palette.open,
		"section.id": sections.activeId,
		"overlay.id": overlays.open?.id,
		"switcher.open": switcher.open,
	});
	const topLayer = (): Layer | undefined => {
		if (leader.open) return "leader";
		if (flash.open) return "flash";
		// The `Modal` of `ui`, which views open by themselves.
		if (document.querySelector("dialog:modal") !== null) return "modal";
		if (overlays.open !== undefined) return overlayLayer(overlays.open.id);
		if (switcher.open) return "switcher";
		if (newIssue.project !== undefined) return "newIssue";
		return palette.open ? "palette" : undefined;
	};
	const commands = createCommands({
		core,
		context,
		topLayer,
		typedInLayer: (layer, key, text) => {
			if (layer === "leader") leader.press(key);
			else flash.press(key, text);
		},
		leaveField: "input.leave",
	});
	const leader = createLeaderMenu({ commands: () => commands });
	const palette = createPalette({
		commands: () => commands.listed(context()),
		keysFor: commands.keysFor,
		run: commands.run,
	});
	const workflowStart = createWorkflowStart({
		core,
		pick: palette.pick,
		project: (id) => projects.project(id),
		report,
		// A run shows its worktree, with the Run panel, once it has one.
		started(project, run) {
			const show = (worktree: string) => {
				prepareWorktree(project, worktree).then(
					() => views.goTo(worktree, RUN_PANEL),
					(reason: unknown) => report(errorMessage(reason)),
				);
			};
			// The run as it is now and as it changes, until it has a worktree or
			// ended without one.
			let followed = false;
			const follow = (current: WorkflowRun) => {
				if (followed) return;
				if (current.worktree === null && current.endedAt === null) return;
				followed = true;
				following.dispose();
				if (current.worktree !== null) show(current.worktree);
			};
			const following = client.subscribe("workflows.runChanged", (changed) => {
				if (changed.run.id === run) follow(changed.run);
			});
			client.request("workflows.run", { run }).then(
				({ run: current }) => follow(current),
				(reason: unknown) => {
					following.dispose();
					report(errorMessage(reason));
				},
			);
		},
	});
	const worktrees = createWorktrees({
		client,
		projects,
		palette,
		lookupIssue: createIssueLookup(core),
		showIssue: (project, worktree) => {
			const kind = projectConnectors.trackerOf(project)?.issuePanels?.worktree;
			if (kind === undefined) return;
			prepareWorktree(project, worktree).then(
				() => views.goTo(worktree, kind),
				(reason: unknown) => report(errorMessage(reason)),
			);
		},
		report,
		clear,
	});
	const sshProjects = createSshProjects({
		client,
		projects,
		palette,
		report,
		clear,
	});
	const currentLocation = (): NavigationLocation | undefined => {
		if (sections.activeId === "projects") {
			if (projects.view === "overview" && projects.selected !== undefined) {
				return { kind: "overview", project: projects.selected.id };
			}
			if (
				projects.view === "worktree" &&
				projects.selected !== undefined &&
				projects.worktree !== undefined
			) {
				const view = views.current(projects.worktree.id)?.id;
				return {
					kind: "worktree",
					project: projects.selected.id,
					worktree: projects.worktree.id,
					...(view === undefined ? {} : { view }),
				};
			}
			if (projects.loaded && projects.projects.length === 0) {
				return { kind: "section", section: "projects" };
			}
			return undefined;
		}
		if (sections.activeId === "settings") {
			return settings.page === undefined
				? undefined
				: { kind: "settings", page: settings.page.id };
		}
		const path = plugins.sectionPage(sections.activeId)?.path;
		return {
			kind: "section",
			section: sections.activeId,
			...(path === undefined ? {} : { path }),
		};
	};
	const applyLocation = (
		target: NavigationLocation,
		isCurrent: () => boolean,
	): Promise<void> | undefined => {
		switch (target.kind) {
			case "overview":
				if (
					projects.place?.project !== target.project ||
					projects.place?.worktree !== undefined
				) {
					projects.go({ project: target.project });
				}
				showSection("projects");
				return undefined;
			case "worktree": {
				if (
					projects.place?.project !== target.project ||
					projects.place?.worktree !== target.worktree
				) {
					projects.go({ project: target.project, worktree: target.worktree });
				}
				showSection("projects");
				const targetView = target.view;
				if (targetView === undefined) return undefined;
				if (views.of(target.worktree).length > 0) {
					if (views.current(target.worktree)?.id !== targetView) {
						views.show(target.worktree, targetView);
					}
					return undefined;
				}
				return views.whenOpen(target.worktree).then(() => {
					if (!isCurrent()) return;
					if (views.of(target.worktree).some(({ id }) => id === targetView)) {
						views.show(target.worktree, targetView);
					}
				});
			}
			case "settings":
				settings.show(target.page);
				showSection("settings");
				return undefined;
			case "section":
				if (
					target.path !== undefined &&
					plugins.sectionPage(target.section)?.path !== target.path
				) {
					plugins.openSectionLink(target.section, target.path);
				}
				showSection(target.section);
				return undefined;
		}
	};
	const navigation = createNavigation({
		current: currentLocation,
		resolve: (entry) =>
			resolveLocation(entry, {
				projects: projects.projects,
				views: views.of,
				currentView: (worktree) => views.current(worktree)?.id,
				settingsPages: settings.pages,
				sections: sections.all,
			}),
		apply: applyLocation,
	});

	const requests = createRequests({ core });
	$effect.root(() => {
		$effect(() => requests.sync(projects.projects));
		$effect(() =>
			navigation.record(
				currentLocation(),
				plugins.sectionPage(sections.activeId)?.replace,
			),
		);
		// A worktree's grid, or a project overview's, which views its main
		// checkout.
		$effect(() => {
			const overview = overviewOnScreen();
			const checkouts = [
				overlays.onScreen(),
				overview === undefined
					? undefined
					: projects.selected?.worktrees[0]?.id,
			];
			plugins.showCheckouts(
				new Set(checkouts.filter((id) => id !== undefined)),
			);
		});
		$effect(() => {
			const { keys, all } = commands.frameKeys();
			takeFrameKeys(keys, all);
		});
	});
	receiveFrameKeys();
	const inPopupMenu = () =>
		Boolean(document.activeElement?.closest('[role="menu"], [role="listbox"]'));
	commands.register({
		commands: appCommands({
			dock,
			palette,
			overlays,
			switcher,
			regions,
			inPopupMenu,
			overlayList: () => listOf(overlays.open?.id),
			// An open menu or listbox moves through its own items, though it is
			// drawn outside the panel it belongs to.
			panelList: () => {
				if (regions.current() !== "dock" || inPopupMenu()) return undefined;
				if (sections.activeId === "projects") return listOf(dock()?.activeKind);
				if (sections.active.kind === "plugin") {
					return plugins.sectionList(sections.activeId);
				}
				return undefined;
			},
			// Opening the menu moves focus into it; hiding it while focused hands
			// focus to the content area.
			toggleMenu,
		}),
		keybindings: defaultKeybindings,
		keyGroups,
	});
	commands.register({ commands: leaderCommands(leader), keybindings: [] });
	commands.register({ commands: flashCommands(flash), keybindings: [] });
	commands.register({ commands: switcherCommands(switcher), keybindings: [] });
	commands.register({ commands: doctorCommands(doctor), keybindings: [] });
	commands.register({
		commands: newIssueCommands(
			newIssue,
			() => projects.selected?.id,
			inPopupMenu,
		),
		keybindings: [],
	});
	commands.register({
		commands: navigationCommands(navigation),
		keybindings: [],
	});
	commands.register({
		commands: [
			{
				id: "contextMenu.open",
				title: "Open context menu",
				category: "View",
				run: contextMenus.openOnFocus,
			},
		],
		keybindings: [],
	});
	const projectMenu = createProjectMenu(
		contextMenus.on,
		projects.stateOf,
		(id) => projects.project(id)?.ssh !== undefined,
	);
	const copy = (text: string) =>
		client
			.request("clipboard.write", { text })
			.catch((reason: unknown) => report(errorMessage(reason)));
	commands.register({
		commands: projectCommands({
			projects,
			worktrees,
			ssh: sshProjects,
			openProjectSettings,
			showMenu: () => {
				sections.show("projects");
				menuOpen = true;
				return tick();
			},
			highlight: regions.highlight,
			menuTarget: () => projectMenu.target,
			reveal: (worktree) =>
				void client
					.request("files.reveal", { worktree, path: "" })
					.catch((reason: unknown) => report(errorMessage(reason))),
			copy: (text) => void copy(text),
		}),
		keybindings: [],
		menus: projectMenus,
	});
	commands.register({
		commands: workflowCommands({
			projects,
			start: workflowStart,
			menuTarget: () => projectMenu.target,
		}),
		keybindings: [],
		menus: workflowMenus,
	});
	commands.register({
		commands: settingsCommands({
			settings,
			pick: palette.pick,
			openSettings: () => {
				sections.show("settings");
				menuOpen = true;
				tick().then(() => regions.enter("menu"));
			},
			closeSettings: () => {
				sections.back();
				if (regions.current() === "menu") {
					tick().then(() => regions.enter(menuVisible ? "menu" : "dock"));
				}
			},
			canFocusMenu: () => menuVisible && !inPopupMenu(),
			focusMenu: () => {
				regions.highlight();
				regions.enter("menu");
			},
		}),
		keybindings: [],
	});
	commands.register({
		commands: sectionCommands({
			sections,
			show: showSection,
			pick: palette.pick,
		}),
		keybindings: [],
	});
	commands.register({ commands: updateCommands(updates), keybindings: [] });
	commands.register({
		commands: [
			{
				id: "app.quit",
				title: "Quit yaa",
				category: "App",
				// Also when the core keeps running in the background.
				run: () => {
					client
						.request("app.quit", {})
						.catch((reason: unknown) => report(errorMessage(reason)));
				},
			},
		],
		keybindings: [],
	});
	commands.register({
		commands: notificationCommands(notifications, palette.pick),
		keybindings: [],
	});
	// Lists the session's failures in the palette; picking one copies it.
	const showFailures = () =>
		palette.pick(
			recentPick(failures.recent, (text) => {
				void copy(text);
			}),
		);
	commands.register({
		commands: failureCommands(showFailures),
		keybindings: [],
	});
	// The worktree whose grid is on screen.
	const onScreen = () =>
		sections.activeId === "projects" ? projects.worktree?.id : undefined;
	const gridTarget = { views, onScreen, overview, overviewOnScreen };
	const viewActions = createViewActions({ views, pick: palette.pick });
	commands.register({
		commands: viewCommands({
			...gridTarget,
			pick: palette.pick,
			actions: viewActions,
		}),
		keybindings: [],
	});
	commands.register({
		commands: panelCommands(appEntries, gridTarget),
		keybindings: [],
	});
	const pluginRegistrations = createPluginRegistrations((plugin, error) =>
		report(`Plugin ${plugin}: ${errorMessage(error)}`),
	);
	const syncPluginContributions = (manifests: readonly PluginManifest[]) => {
		views.setKinds(worktreeKindsOf(manifests));
		overview.setKinds(projectKindsOf(manifests));
		sections.setPluginSections(plugins.sectionsOf(manifests));
		pluginRegistrations.sync(
			manifests.map((manifest) => ({
				id: manifest.id,
				signature: JSON.stringify({
					manifest,
					revision: plugins.revisionOf(manifest.id),
				}),
				steps: [
					() => commands.register(plugins.contributions(manifest)),
					() =>
						commands.register({
							commands: panelCommands(
								plugins.panelEntries([manifest]),
								gridTarget,
							),
							keybindings: [],
						}),
					() =>
						commands.register({
							commands: pluginSectionCommands(
								plugins.sectionsOf([manifest]),
								showSection,
							),
							keybindings: [],
						}),
				],
			})),
		);
	};
	plugins.onManifestsChanged(syncPluginContributions);
	plugins.manifests.catch(unreachable);
	// The scenes open at quit open again, those whose plugin still has them.
	Promise.all([plugins.manifests, client.request("scenes.getOpen", {})]).then(
		([manifests, { ids }]) => {
			const contributed = new Set(
				manifests.flatMap(({ contributes }) =>
					contributes.scenes.map(({ id }) => id),
				),
			);
			for (const id of ids) if (contributed.has(id)) scenes.show(id);
		},
		unreachable,
	);

	const isHistoryButton = (button: number) => button === 3 || button === 4;
	const handlePointerDown = (event: PointerEvent) => {
		commands.cancelChord();
		regions.hideHighlight();
		if (isHistoryButton(event.button)) {
			event.preventDefault();
			event.stopPropagation();
		}
	};
	const handleMouseButton = (event: MouseEvent) => {
		if (!isHistoryButton(event.button)) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.type !== "pointerup" || topLayer() !== undefined) return;
		commands.run(event.button === 3 ? "navigation.back" : "navigation.forward");
	};

	return {
		views,
		overview,
		viewActions,
		// Where the New issue form sends the user, and its clipboard.
		newIssueLinks: {
			openSettings,
			openProjectSettings,
			copy: (text: string) => void copy(text),
		},
		// The worktree whose grid is on screen.
		get onScreen() {
			return onScreen();
		},
		// The project whose overview is on screen.
		get overviewOnScreen() {
			return overviewOnScreen();
		},
		// The footer's news, and what can be done about it.
		get notice() {
			const deleted = views.deleted;
			const archived = worktrees.end.archived;
			if (deleted !== undefined) {
				return {
					text: `Deleted view ${deleted}`,
					action: { label: "Undo", command: "view.restore" },
				};
			}
			if (archived !== undefined) {
				return {
					text: `Archived ${archived}`,
					action: { label: "Undo", command: "worktree.undoArchive" },
				};
			}
			const found = worktrees.notice;
			return found === undefined ? updates.notice : { text: found };
		},
		// The footer's Undo waits while the pointer or focus is on it.
		holdNotice(held: boolean) {
			views.holdUndo(held);
			worktrees.end.holdUndo(held);
			worktrees.holdNotice(held);
		},
		get dock() {
			return dock();
		},
		projects,
		projectMenu,
		sshProjects,
		contextMenus,
		worktrees,
		projectConnectors,
		requests,
		settings,
		sections,
		regions,
		commands,
		palette,
		leader,
		flash,
		overlays,
		scenes,
		sceneProps,
		floor,
		switcher,
		newIssue,
		doctor,
		plugins,
		clickSection,
		// The Projects button counts what waits on you, in the colour of the
		// most urgent state.
		sectionBadge(section: SectionItem) {
			const { count, state } = projects.waiting();
			if (section.id !== "projects" || state === undefined) return undefined;
			const label = `${section.title}: ${count} waiting on you`;
			return { count, fill: stateBadges[state].fill, label };
		},
		// The header's path opens the switcher of what it shows: the worktree
		// switcher in a worktree, the project switcher on an overview.
		get headerSwitcher() {
			if (sections.activeId !== "projects" || projects.view === undefined) {
				return undefined;
			}
			const overview = projects.view === "overview";
			const command = overview ? "project.switch" : "worktree.switch";
			const title = overview ? "Open project overview" : "Switch worktree";
			const [key] = commands.keysFor(command);
			return {
				title: key === undefined ? title : `${title} (${keyLabel(key)})`,
				onclick: () => commands.run(command),
			};
		},
		get crumbs() {
			if (sections.activeId === "settings") return settings.crumbs;
			if (sections.activeId === "projects") return projects.crumbs;
			return sections.crumbsFor(sections.active);
		},
		get menuOpen() {
			return menuOpen;
		},
		menuWidth,
		get menuVisible() {
			return menuVisible;
		},
		failures,
		handlePointerDown,
		handleMouseButton,
	};
};

export type Workbench = ReturnType<typeof createWorkbench>;
