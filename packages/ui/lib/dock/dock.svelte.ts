import type { Placement } from "@yaa/contracts/views";
import {
	type AddPanelOptions,
	createDockview,
	type DockviewApi,
	type GroupPanelPartInitParameters,
	type IDockviewPanel,
} from "dockview-core";
import { type Component, tick, untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import { createFocusMemory } from "../focus/focus-memory.ts";
import type { IconSource } from "../icon-source.ts";
import {
	columnsLayout,
	type DockColumn,
	parseDockLayout,
} from "./dock-layout.ts";
import {
	distributeSizes,
	groupSizeIn,
	restoreFoldedGrid,
	type VerticalSibling,
	verticalFoldSlots,
	verticalSiblingsOf,
} from "./folded-layout.ts";
import { type GroupBox, planMove } from "./move-plan.ts";
import { neighbour } from "./neighbour.ts";
import { createPanelElements } from "./panel-elements.ts";
import { capturePlacement, reopening } from "./placement.ts";

// What a panel can do with its place in the grid.
export type PanelFrame = {
	// Shows an element in the panel's header in place of its icon and title.
	header: Attachment<HTMLElement>;
	// `closeActive` asks first; true means the panel closed something of its
	// own and stays. Returns what takes the handler off again.
	handleClose(handler: () => boolean): () => void;
	// Closes the panel, as the close command does without asking `handleClose`.
	close(): void;
	// Folds the panel to its header while true, whatever the user chose, as
	// when it has nothing to show; false leaves folding to the user.
	setFolded(folded: boolean): void;
	// The line a folded panel's header shows after its title; undefined for
	// none.
	setSummary(text: string | undefined): void;
};

// What the grid passes a panel's component: the kind it renders, so one
// component can serve several kinds, such as every plugin panel, and its
// frame.
export type PanelProps = { kind: string; frame: PanelFrame };

// A view the grid can show (docs/spec/01-ui-layout-theming.md). The kind's id
// is the map key; while each kind opens at most once it is the panel id too.
export type PanelKind = {
	title: string;
	// What the panel picker keeps it with, such as `Git`.
	category: string;
	icon: IconSource;
	component: Component<PanelProps>;
	// Whether the panel can be shown full screen.
	fullscreen: boolean;
};

type Direction = "left" | "right" | "above" | "below" | "within";

export type DockDirection = "left" | "right" | "up" | "down";

// A group of panels on screen: its box in the window, and the kind of the
// panel in front.
export type DockGroup = { rect: DOMRect; kind: string | undefined };

const sides: Record<DockDirection, Direction> = {
	left: "left",
	right: "right",
	up: "above",
	down: "below",
};

// How far one resize step moves an edge, as a share of the grid.
const RESIZE_STEP = 0.05;
// Default dockview group height bounds, restored when a folded panel unfolds.
const DEFAULT_MIN_GROUP_HEIGHT = 100;
const DEFAULT_MAX_GROUP_HEIGHT = Number.MAX_SAFE_INTEGER;
// Fallback panel header height when measuring a hidden dock (`--spacing-panel-header`).
const DEFAULT_HEADER_HEIGHT = 36;

// A size token in pixels, as the element's styles set it; NaN without one.
const lengthOf = (element: HTMLElement, token: string) =>
	Number.parseFloat(getComputedStyle(element).getPropertyValue(token));

export type DockOptions = {
	kinds: ReadonlyMap<string, PanelKind>;
	// The layout of the view on screen changed.
	onChange(view: string, layout: string): void;
	// The panel of the kind left the view: the user closed it, standing as
	// `placement` says, or a peek at it ended, with no placement, as when the
	// grid had no size to measure.
	onClosed(kind: string, placement: Placement | undefined): void;
	// The user asked to add a panel beside the focused one.
	onSplit(): void;
};

// A view for the grid to show. `source` is the view's layout as it is stored,
// which says whether the grid already shows it. `layout` is what to restore;
// when missing or no longer valid, the columns. `placements` say where the
// panels the view closed stood, by kind.
export type DockView = {
	id: string;
	source: string | null;
	layout: string | undefined;
	columns: readonly DockColumn[];
	placements?: Readonly<Record<string, Placement>> | undefined;
};

// Dock.svelte renders the part inside the app's tree and moves it to
// `element`, so context reaches panels (docs/decisions/0016). A content
// part's element is the panel's own, which lives while a view has the panel
// and moves between the grid and a hidden parking place (docs/decisions/0070);
// a tab's is dockview's.
export type DockSlot = {
	part: "content" | "tab";
	panelId: string;
	kindId: string;
	kind: PanelKind | undefined;
	title: string;
	element: HTMLElement;
};

const theme = {
	name: "yaa",
	className: "yaa-dock",
} as const;

export const createDock = ({
	kinds: initialKinds,
	onChange,
	onClosed,
	onSplit,
}: DockOptions) => {
	let kinds: ReadonlyMap<string, PanelKind> = initialKinds;
	// Only ever pushed to and spliced, never reordered: a keyed each that moves
	// an item would move its node back out of dockview.
	const slots = $state<DockSlot[]>([]);
	// By panel id: where a panel's own header goes, the panels that filled
	// theirs, and what closes something inside one.
	const headerHosts = new Map<string, HTMLElement>();
	const ownHeaders = new SvelteSet<string>();
	const closeHandlers = new Map<string, () => boolean>();
	// By panel id: the panels that fold themselves, the ones the user folded
	// in the view on screen, which the view saves, and the lines their headers
	// show folded. Then the panels folded now, which are only those stacked
	// with a panel that is not, and those that could be.
	const selfFolded = new Set<string>();
	const userFolded = new SvelteSet<string>();
	const summaries = new SvelteMap<string, string>();
	const folded = new SvelteSet<string>();
	const foldable = new SvelteSet<string>();
	// The groups locked to their header's height, with their remembered
	// unfolded height shares.
	const foldedGroups = new Map<
		string,
		{ panelId: string; share: number; height: number }
	>();
	const rememberedShares = new Map<string, number>();
	let syncingFolds = false;
	// The open panels' kinds.
	let open = $state.raw<readonly string[]>([]);
	let activeKind = $state<string>();
	// Whether the view on screen has no panels, and what shows in their place.
	let empty = $state(false);
	let emptyElement: HTMLElement | undefined;
	// The group shown full screen over the grid, if one is.
	let fullScreen = $state<string>();
	// The panel shown full screen for a look until the grid shows again, and
	// whether the look added it: the view did not have it and gets back
	// without it.
	let peeked: { kind: string; added: boolean } | undefined;
	// Where the groups are in the window, with the kind of the panel in front
	// of each, measured after each change.
	let groups = $state.raw<readonly DockGroup[]>([]);
	let api: DockviewApi | undefined;
	// The grid's element, to tell whether focus is in the grid.
	let root: HTMLElement | undefined;
	// Coming back to a panel lands on the item that had focus there last.
	const memory = createFocusMemory();
	// The view on screen, so attaching again (a remount, hot reload in dev)
	// restores the grid as it was.
	let shown: DockView | undefined;
	// The grid as it was last restored or reported, to tell a change from it.
	let written: string | undefined;
	const slot = (
		part: DockSlot["part"],
		panelId: string,
		title: string,
		element: HTMLElement,
	) => {
		// A panel's id is its kind.
		slots.push({
			part,
			panelId,
			kindId: panelId,
			kind: kinds.get(panelId),
			title,
			element,
		});
	};
	const drop = (element: HTMLElement) => {
		const index = slots.findIndex((slot) => slot.element === element);
		if (index >= 0) slots.splice(index, 1);
	};
	const panels = createPanelElements({
		added: (kind, title, element) => slot("content", kind, title, element),
		removed: drop,
	});

	const tabRenderer = () => {
		const element = document.createElement("div");
		element.className = "size-full";
		return {
			element,
			init({ api: panel, title }: GroupPanelPartInitParameters) {
				slot("tab", panel.id, title, element);
			},
			dispose: () => drop(element),
		};
	};

	const headerHost = (panelId: string) => {
		let host = headerHosts.get(panelId);
		if (host === undefined) {
			host = document.createElement("div");
			host.className = "h-full min-w-0";
			headerHosts.set(panelId, host);
		}
		return host;
	};

	const frame = (panelId: string): PanelFrame => ({
		header: (node) =>
			untrack(() => {
				const host = headerHost(panelId);
				host.append(node);
				ownHeaders.add(panelId);
				return () => {
					node.remove();
					// When the grid rebuilds, a successor may have filled it.
					if (host.childElementCount === 0) ownHeaders.delete(panelId);
				};
			}),
		handleClose(handler) {
			closeHandlers.set(panelId, handler);
			return () => {
				if (closeHandlers.get(panelId) === handler) {
					closeHandlers.delete(panelId);
				}
			};
		},
		close() {
			const panel = api?.getPanel(panelId);
			if (panel !== undefined) close(panel);
		},
		setFolded(fold) {
			if (selfFolded.has(panelId) === fold) return;
			if (fold) selfFolded.add(panelId);
			else selfFolded.delete(panelId);
			if (api === undefined) return;
			syncFolds(api, serialize(api) === written);
		},
		setSummary(text) {
			if (text === undefined) summaries.delete(panelId);
			else summaries.set(panelId, text);
		},
	});

	const wantsFold = (panelId: string) =>
		selfFolded.has(panelId) || userFolded.has(panelId);

	// Folds the panel to its header or unfolds it, as the user asked; the
	// view saves it. A panel that folds itself stays folded.
	const setUserFold = (panelId: string, fold: boolean) => {
		if (userFolded.has(panelId) === fold) return;
		if (fold) userFolded.add(panelId);
		else userFolded.delete(panelId);
		if (api === undefined) return;
		syncFolds(api, false);
		commit();
	};

	const canFold = (panelId: string) =>
		foldable.has(panelId) && !selfFolded.has(panelId);
	// As the panel shows: one the user folded stays open while it is the last
	// open panel of its column.
	const toggleFold = (panelId: string) =>
		setUserFold(panelId, !folded.has(panelId));

	const add = (
		dock: DockviewApi,
		kind: string,
		placement: Pick<AddPanelOptions, "position" | "initialWidth"> = {},
	) => {
		dock.addPanel({
			id: kind,
			component: kind,
			title: kinds.get(kind)?.title ?? kind,
			...placement,
		});
	};

	// Opens the kind's panel where the view closed it, as far as the panels
	// there are still open: as a tab of its group, beside the panel it sat
	// beside, or at the edge of the grid it touched, as big as it was. With
	// no place to go by it opens at the right edge, spanning the grid's
	// height. The other panels give up room in proportion to their sizes
	// (docs/decisions/0046).
	const addAtEdge = (dock: DockviewApi, kind: string) => {
		const placement = shown?.placements?.[kind];
		const again =
			placement &&
			reopening(placement, new Set(dock.panels.map((panel) => panel.id)));
		if (again === undefined) {
			add(dock, kind, { position: { direction: "right" } });
		} else if (again.how === "tab") {
			add(dock, kind, {
				position: {
					referencePanel: again.with,
					direction: "within",
					index: again.index,
				},
			});
		} else {
			const across = again.side === "left" || again.side === "right";
			add(dock, kind, {
				position:
					again.how === "beside"
						? { referencePanel: again.reference, direction: again.side }
						: { direction: again.side },
				...(across
					? { initialWidth: again.size }
					: { initialHeight: again.size }),
			});
		}
	};

	// Flashes the kind's panel, its group and its tab, once, to show where it
	// is.
	const flash = (kind: string) => {
		const panel = api?.getPanel(kind);
		if (panel === undefined) return;
		const tab = panel.group.element.querySelector(
			`.dv-tab[data-tab-panel-id="${CSS.escape(kind)}"]`,
		);
		for (const element of [panel.group.element, ...(tab ? [tab] : [])]) {
			element.classList.add("yaa-flash");
			// Animations inside the panel end here too.
			const done = (event: Event) => {
				if (event.target !== element) return;
				element.classList.remove("yaa-flash");
				element.removeEventListener("animationend", done);
			};
			element.addEventListener("animationend", done);
		}
	};

	const gapOf = () => {
		if (root === undefined) return 0;
		const value = lengthOf(root, "--spacing-panel-gap");
		return Number.isFinite(value) ? value : 0;
	};

	const groupById = (dock: DockviewApi, id: string) =>
		dock.groups.find((group) => group.id === id);

	const headerHeightOf = (group: DockviewApi["groups"][number]) => {
		const header = group.element.querySelector(
			".dv-tabs-and-actions-container",
		);
		const measured = header instanceof HTMLElement ? header.offsetHeight : 0;
		if (measured > 0) return measured;
		if (root === undefined) return DEFAULT_HEADER_HEIGHT;
		const token = lengthOf(root, "--spacing-panel-header");
		return Number.isFinite(token) && token > 0 ? token : DEFAULT_HEADER_HEIGHT;
	};

	const setVerticalSiblings = (
		dock: DockviewApi,
		siblings: readonly VerticalSibling[],
		targetTotal: number,
	) => {
		if (siblings.length < 2 || targetTotal <= 0) return;
		const targets = distributeSizes(
			siblings.map(({ size }) => size),
			targetTotal,
		);
		for (let i = 0; i < siblings.length - 1; i++) {
			const sibling = siblings[i];
			const height = targets[i];
			if (sibling !== undefined && height !== undefined) {
				dock.getGroup(sibling.groupId)?.api.setSize({ height });
			}
		}
	};

	const restoredShares = (dock: DockviewApi) => {
		const shares = new Map<string, number>();
		for (const [groupId, { share }] of foldedGroups) shares.set(groupId, share);
		if (fullScreen !== undefined) {
			const panel = dock.getGroup(fullScreen)?.activePanel;
			const share = panel ? rememberedShares.get(panel.id) : undefined;
			if (share !== undefined) shares.set(fullScreen, share);
		}
		return shares;
	};

	// The layout as the view stores it: folded groups at their unfolded
	// heights, with the panels the user folded that are still there.
	const serialize = (dock: DockviewApi) => {
		const raw = dock.toJSON();
		const shares = restoredShares(dock);
		const userFolds = [...userFolded].filter((id) => id in raw.panels).sort();
		return JSON.stringify({
			...raw,
			grid:
				shares.size === 0
					? raw.grid
					: { ...raw.grid, root: restoreFoldedGrid(raw.grid, shares) },
			...(userFolds.length === 0 ? {} : { folded: userFolds }),
		});
	};

	// The groups whose shown panel folds itself, which stay folded before one
	// the user folded when a column has no other panel open.
	const insistingGroups = (dock: DockviewApi) =>
		new Set(
			dock.groups
				.filter(
					({ activePanel }) => activePanel && selfFolded.has(activePanel.id),
				)
				.map(({ id }) => id),
		);

	// Which panels could fold: those whose group, folded too, would still be
	// stacked with a group that is not.
	const findFoldable = (dock: DockviewApi, wanted: ReadonlySet<string>) => {
		const grid = dock.toJSON().grid;
		const insisting = insistingGroups(dock);
		const next = new Set<string>();
		for (const group of dock.groups) {
			const active = group.activePanel;
			if (active === undefined) continue;
			const slots = verticalFoldSlots(
				grid,
				new Set([...wanted, group.id]),
				insisting,
			);
			if (slots.has(group.id)) next.add(active.id);
		}
		return next;
	};

	// Keeps a set in step with `next`, touching only what changed.
	const replace = (set: SvelteSet<string>, next: ReadonlySet<string>) => {
		for (const id of set) if (!next.has(id)) set.delete(id);
		for (const id of next) set.add(id);
	};

	// Keeps dockview group height constraints in step with the panels that
	// want to fold, locking only groups stacked vertically with a flexible
	// sibling at their header's height, and restoring stored heights when a
	// panel unfolds.
	const syncFolds = (dock: DockviewApi, preserveWritten: boolean) => {
		if (syncingFolds) return;
		syncingFolds = true;
		try {
			const wanted = new Map<string, { panelId: string }>();
			for (const group of dock.groups) {
				const active = group.activePanel;
				if (
					active !== undefined &&
					wantsFold(active.id) &&
					!group.api.isMaximized()
				) {
					wanted.set(group.id, { panelId: active.id });
				}
			}
			const insisting = insistingGroups(dock);

			const initialSlots = verticalFoldSlots(
				dock.toJSON().grid,
				new Set(wanted.keys()),
				insisting,
			);

			for (const [groupId, entry] of [...foldedGroups]) {
				if (initialSlots.has(groupId)) continue;
				foldedGroups.delete(groupId);
				const group = dock.getGroup(groupId);
				if (
					!wantsFold(entry.panelId) ||
					(group !== undefined && group.activePanel?.id !== entry.panelId)
				) {
					rememberedShares.delete(entry.panelId);
				}
				if (group === undefined) continue;
				const before = verticalSiblingsOf(
					dock.toJSON().grid,
					groupId,
					new Set(initialSlots.keys()),
				);
				group.api.setConstraints({
					minimumHeight: DEFAULT_MIN_GROUP_HEIGHT,
					maximumHeight: DEFAULT_MAX_GROUP_HEIGHT,
				});
				if (group.api.isMaximized()) continue;
				if (before === undefined || before.siblings.length === 0) {
					rememberedShares.delete(entry.panelId);
					continue;
				}
				const maxHeight = Math.max(
					DEFAULT_MIN_GROUP_HEIGHT,
					before.total - before.siblings.length * DEFAULT_MIN_GROUP_HEIGHT,
				);
				const targetHeight = Math.min(
					maxHeight,
					Math.max(
						DEFAULT_MIN_GROUP_HEIGHT,
						Math.round(entry.share * before.total),
					),
				);
				group.api.setSize({ height: targetHeight });
				const after = verticalSiblingsOf(
					dock.toJSON().grid,
					groupId,
					new Set(initialSlots.keys()),
				);
				if (after !== undefined) {
					const remaining = after.siblings.reduce(
						(sum, sibling) => sum + sibling.size,
						0,
					);
					setVerticalSiblings(dock, before.siblings, remaining);
				}
			}

			const slots = verticalFoldSlots(
				dock.toJSON().grid,
				new Set(wanted.keys()),
				insisting,
			);
			const gap = gapOf();
			for (const [groupId, slot] of slots) {
				const want = wanted.get(groupId);
				const group = groupById(dock, groupId);
				if (want === undefined || group === undefined) continue;
				const headerHeight = headerHeightOf(group);
				const marginShare =
					slot.visibleCount > 1
						? (gap * (slot.visibleCount - 1)) / slot.visibleCount
						: 0;
				const targetHeight = Math.round(headerHeight + marginShare);
				const existing = foldedGroups.get(groupId);
				if (
					existing !== undefined &&
					existing.panelId === want.panelId &&
					existing.height === targetHeight
				) {
					continue;
				}
				const remembered = rememberedShares.get(want.panelId);
				const share =
					existing !== undefined
						? existing.share
						: remembered !== undefined && group.panels.length === 1
							? remembered
							: slot.total > 0 && slot.size > 0 && slot.size < slot.total
								? slot.size / slot.total
								: (remembered ?? 0.35);
				foldedGroups.set(groupId, {
					panelId: want.panelId,
					share,
					height: targetHeight,
				});
				rememberedShares.set(want.panelId, share);
				group.api.setConstraints({
					minimumHeight: targetHeight,
					maximumHeight: targetHeight,
				});
				const after = verticalSiblingsOf(
					dock.toJSON().grid,
					groupId,
					new Set(slots.keys()),
				);
				if (after !== undefined) {
					const remaining = after.siblings.reduce(
						(sum, sibling) => sum + sibling.size,
						0,
					);
					setVerticalSiblings(dock, slot.flexibleSiblings, remaining);
				}
			}

			replace(
				folded,
				new Set(
					[...slots.keys()].flatMap((groupId) => {
						const want = wanted.get(groupId);
						return want === undefined ? [] : [want.panelId];
					}),
				),
			);
			replace(foldable, findFoldable(dock, new Set(slots.keys())));
			if (preserveWritten) written = serialize(dock);
		} finally {
			syncingFolds = false;
		}
	};

	// Reports the view's layout when the grid on screen has changed it. A grid
	// that is hidden has no size to report, and one with a panel full screen
	// or added for a look is not the view's.
	const commit = () => {
		if (api === undefined || shown === undefined || !root?.clientWidth) return;
		if (peeked?.added || api.hasMaximizedGroup()) return;
		const text = serialize(api);
		if (text === written) return;
		written = text;
		shown = { ...shown, source: text, layout: text };
		onChange(shown.id, text);
	};

	const sync = (dock: DockviewApi) => {
		open = dock.panels.map((panel) => panel.id);
		empty = shown !== undefined && dock.panels.length === 0;
		activeKind = dock.activePanel?.api.component;
	};

	const restore = (dock: DockviewApi) => {
		if (shown === undefined) return;
		panels.parkAll();
		peeked = undefined;
		foldedGroups.clear();
		rememberedShares.clear();
		const { layout, columns } = shown;
		const saved = layout === undefined ? undefined : parseDockLayout(layout);
		replace(userFolded, new Set(saved?.folded));
		if (saved !== undefined) dock.fromJSON(saved);
		else if (columns.length === 0) dock.clear();
		else {
			dock.fromJSON(
				columnsLayout(columns, (kind) => kinds.get(kind)?.title ?? kind),
			);
		}
		written = serialize(dock);
		syncFolds(dock, true);
		panels.fill();
		sync(dock);
	};

	// The root of the panel's content, which takes focus for the panel.
	const content = (panel: IDockviewPanel | undefined) => {
		const root = panel && panels.element(panel.id)?.firstElementChild;
		return root instanceof HTMLElement ? root : undefined;
	};

	// Makes the panel the active one and moves keyboard focus into it, out of
	// whatever had it, such as an input in another panel.
	const activate = (panel: IDockviewPanel | undefined) => {
		if (panel === undefined) return;
		panel.api.setActive();
		panels.fill();
		const root = content(panel);
		if (root !== undefined) memory.enter(root);
	};

	// Moves focus into the panel once it has rendered, flashing it when it is
	// new to the grid.
	const enter = (kind: string, added: boolean) => {
		api?.getPanel(kind)?.api.setActive();
		void tick().then(() => activate(api?.getPanel(kind)));
		if (added) flash(kind);
	};

	// Where a panel beside the focused one would go, shown as an outline.
	const ghost = document.createElement("div");
	ghost.className = "yaa-ghost";
	const preview = (placement?: { title: string; side: DockDirection }) => {
		if (placement === undefined || root === undefined) {
			ghost.remove();
			return;
		}
		const grid = root.getBoundingClientRect();
		const target = api?.activeGroup?.element.getBoundingClientRect() ?? grid;
		const { side, title } = placement;
		const across = api?.activeGroup && (side === "left" || side === "right");
		const down = api?.activeGroup && (side === "up" || side === "down");
		const width = across ? target.width / 2 : target.width;
		const height = down ? target.height / 2 : target.height;
		const x = side === "right" && across ? width : 0;
		const y = side === "down" && down ? height : 0;
		Object.assign(ghost.style, {
			left: `${target.left - grid.left + x}px`,
			top: `${target.top - grid.top + y}px`,
			width: `${width}px`,
			height: `${height}px`,
		});
		ghost.textContent = title;
		root.append(ghost);
	};

	// Moves focus into the active panel, or to the first button of what shows
	// in place of an empty view's panels.
	const focusShown = () => {
		if (empty) emptyElement?.querySelector("button")?.focus();
		else activate(api?.activePanel ?? api?.panels[0]);
	};

	// Opening or closing a panel moves focus only when it was in the grid.
	const settle = (panel: IDockviewPanel | undefined, hadFocus: boolean) => {
		if (hadFocus) activate(panel);
		else panel?.api.setActive();
	};

	// Where the panel stands, to open it there again once it is closed.
	const placementOf = (panel: IDockviewPanel) => {
		if (api === undefined) return;
		const layout = parseDockLayout(serialize(api));
		const { width, height } = panel.group.element.getBoundingClientRect();
		if (layout === undefined || !width || !height) return;
		const restoredHeight = foldedGroups.has(panel.group.id)
			? (groupSizeIn(layout.grid, panel.group.id) ?? height)
			: height;
		return capturePlacement(
			panel.id,
			panel.group.id,
			{ width, height: restoredHeight },
			layout,
		);
	};

	const close = (panel: IDockviewPanel) => {
		const placement = placementOf(panel);
		panels.park(panel.id);
		const kind = panel.id;
		panel.api.close();
		panels.fill();
		commit();
		if (shown !== undefined && placement !== undefined) {
			shown = {
				...shown,
				placements: { ...shown.placements, [kind]: placement },
			};
		}
		onClosed(kind, placement);
	};

	// dockview lays out its gaps itself, from the panel gap token.
	const themeOf = (element: HTMLElement) => ({
		...theme,
		gap: lengthOf(element, "--spacing-panel-gap"),
	});
	// Only a panel of a kind that has full screen takes its group there; any
	// tab of a full-screen group can bring the grid back.
	const canToggleFullScreen = (panel: IDockviewPanel) =>
		panel.group.api.isMaximized() || kinds.get(panel.id)?.fullscreen === true;

	// Shows the panel's group full screen, or the grid again; focus moves
	// into the panel when it was in the grid. Going to another panel shows
	// the grid again (dockview does).
	const toggleFullScreen = (panel: IDockviewPanel | undefined) => {
		if (api === undefined || panel === undefined) return;
		if (!canToggleFullScreen(panel)) return;
		const hadFocus = root?.contains(document.activeElement) === true;
		if (panel.group.api.isMaximized()) api.exitMaximizedGroup();
		else api.maximizeGroup(panel);
		settle(panel, hadFocus);
	};

	// Shows the kind's panel full screen for a look, whether the view has it
	// or not, and moves focus into it. One the view lacks leaves again with
	// the full screen (`leaveFullScreen`).
	const peek = (dock: DockviewApi, kind: string) => {
		const current = dock.getPanel(kind);
		// Another panel full screen goes back first, a peeked one out.
		if (fullScreen !== undefined && !current?.group.api.isMaximized()) {
			dock.exitMaximizedGroup();
		}
		const added = dock.getPanel(kind) === undefined;
		if (added) {
			peeked = { kind, added };
			add(dock, kind, { position: { direction: "right" } });
		}
		const panel = dock.getPanel(kind);
		if (panel === undefined) return;
		if (!panel.group.api.isMaximized()) dock.maximizeGroup(panel);
		peeked ??= { kind, added };
		enter(kind, false);
	};

	// Shows the grid again after a full screen, which is never saved with the
	// layout. A panel a look added goes out again. dockview does not put the
	// sizes back as they were, so the view's layout is restored, unless a
	// panel was closed or added meanwhile: then the grid is saved as it is.
	const leaveFullScreen = (dock: DockviewApi) => {
		const look = peeked;
		const hadFocus = root?.contains(document.activeElement) === true;
		const panel = look?.added ? dock.getPanel(look.kind) : undefined;
		// Still peeked while it closes, so the grid without it is not saved.
		if (look?.added && panel !== undefined) {
			panels.park(look.kind);
			panel.api.close();
			panels.fill();
		}
		peeked = undefined;
		const saved = written === undefined ? undefined : parseDockLayout(written);
		const kinds = dock.panels.map(({ id }) => id);
		const unchanged =
			saved !== undefined &&
			kinds.length === Object.keys(saved.panels).length &&
			kinds.every((id) => id in saved.panels);
		if (unchanged && serialize(dock) !== written) {
			restore(dock);
			if (hadFocus) void tick().then(focusShown);
		} else commit();
		if (look?.added) onClosed(look.kind, undefined);
	};

	const attach: Attachment<HTMLElement> = (element) =>
		// Creating panels writes to `slots`; untracked, so that does not rerun
		// the attachment and rebuild the grid.
		untrack(() => {
			const dock = createDockview(element, {
				createComponent: panels.renderer,
				createTabComponent: tabRenderer,
				defaultTabComponent: "yaa",
				theme: themeOf(element),
				singleTabMode: "fullwidth",
				disableFloatingGroups: true,
				// The app shows its own in an empty view's place.
				createWatermarkComponent: () => ({
					element: document.createElement("div"),
					init() {},
				}),
			});
			api = dock;
			root = element;
			// Measured once the grid has laid out, at most once a frame.
			let measuring = 0;
			const measure = () => {
				cancelAnimationFrame(measuring);
				measuring = requestAnimationFrame(() => {
					groups = dock.groups
						.filter(({ id }) => fullScreen === undefined || id === fullScreen)
						.map((group) => ({
							rect: group.element.getBoundingClientRect(),
							kind: group.activePanel?.api.component,
						}))
						.filter(({ rect }) => rect.width > 0 && rect.height > 0);
				});
			};
			// dockview lays out a frame after its element changed, so for that
			// frame the panels keep their old size while the grid moves under
			// them. Laying out here, before paint, keeps them in step.
			const resizing = new ResizeObserver((entries) => {
				for (const {
					contentRect: { width, height },
				} of entries) {
					if (width > 0 && height > 0) {
						dock.layout(Math.round(width), Math.round(height));
					}
				}
				measure();
			});
			resizing.observe(element);
			// Expose each group's height as a CSS variable so wrapped tab strips
			// cap their rows without `container-type: size` on `.dv-groupview`.
			const groupHeights = new Map<string, { dispose(): void }>();
			const panelMin = lengthOf(element, "--spacing-panel-min");
			const setGroupHeight = (
				group: DockviewApi["groups"][number],
				height: number,
			) => {
				if (height > 0) {
					group.element.style.setProperty("--yaa-panel-height", `${height}px`);
				}
			};
			const watchGroup = (group: DockviewApi["groups"][number]) => {
				if (groupHeights.has(group.id)) return;
				// dockview's `hidden` still scrolls to what takes focus, which in
				// a folded panel would push its content over its header.
				group.element.style.overflow = "clip";
				// No panel gets narrower than one whole tab.
				group.api.setConstraints({ minimumWidth: panelMin });
				setGroupHeight(group, group.api.height);
				const dimensions = group.api.onDidDimensionsChange(({ height }) => {
					setGroupHeight(group, height);
				});
				const activePanel = group.api.onDidActivePanelChange(() => {
					syncFolds(dock, false);
					measure();
				});
				groupHeights.set(group.id, {
					dispose() {
						dimensions.dispose();
						activePanel.dispose();
					},
				});
			};
			const groupAdded = dock.onDidAddGroup(watchGroup);
			const groupRemoved = dock.onDidRemoveGroup((group) => {
				groupHeights.get(group.id)?.dispose();
				groupHeights.delete(group.id);
			});
			for (const group of dock.groups) watchGroup(group);
			restore(dock);
			const changes = dock.onDidLayoutChange(() => {
				panels.fill();
				sync(dock);
				syncFolds(dock, false);
				commit();
				measure();
			});
			measure();
			const activeChanges = dock.onDidActivePanelChange(() => {
				activeKind = dock.activePanel?.api.component;
				panels.fill();
			});
			const fullScreenChanges = dock.onDidMaximizedGroupChange(
				({ group, isMaximized }) => {
					fullScreen = isMaximized ? group.id : undefined;
					if (!isMaximized) leaveFullScreen(dock);
					syncFolds(dock, serialize(dock) === written);
					measure();
				},
			);
			return () => {
				resizing.disconnect();
				groupAdded.dispose();
				groupRemoved.dispose();
				for (const subscription of groupHeights.values()) {
					subscription.dispose();
				}
				groupHeights.clear();
				foldedGroups.clear();
				changes.dispose();
				activeChanges.dispose();
				fullScreenChanges.dispose();
				cancelAnimationFrame(measuring);
				groups = [];
				dock.dispose();
				api = undefined;
				root = undefined;
			};
		});

	return {
		get slots(): readonly DockSlot[] {
			return slots;
		},
		// Updates available panel kinds after a plugin hot reload, refreshing
		// open tabs and slot components in place.
		setKinds(next: ReadonlyMap<string, PanelKind>) {
			kinds = next;
			for (const entry of slots) {
				const updated = next.get(entry.kindId);
				entry.kind = updated;
				if (updated !== undefined) entry.title = updated.title;
			}
			for (const panel of api?.panels ?? []) {
				const updated = next.get(panel.id);
				if (updated !== undefined && panel.title !== updated.title) {
					panel.api.setTitle(updated.title);
				}
			}
		},
		attach,
		// Attached to a hidden element, before `attach`.
		parking: panels.parking,
		// Shows a view in the grid, which must be on screen.
		load(view: DockView) {
			if (shown?.id === view.id && shown.source === view.source) {
				shown = view;
				return;
			}
			untrack(() => {
				// A change to the view on screen is reported before it leaves; a
				// new layout of the same view replaces the grid's.
				if (shown?.id !== view.id) commit();
				shown = view;
				if (api === undefined) return;
				const hadFocus = root?.contains(document.activeElement) === true;
				api.exitMaximizedGroup();
				restore(api);
				// What the view shows renders on the next tick.
				if (hadFocus) void tick().then(focusShown);
			});
		},
		// Lets go of the panels among `kinds` that are not open: what they hold
		// goes with them.
		release(kinds: Iterable<string>) {
			for (const kind of kinds) {
				if (api?.getPanel(kind) !== undefined) continue;
				panels.remove(kind);
				headerHosts.delete(kind);
				ownHeaders.delete(kind);
				closeHandlers.delete(kind);
				selfFolded.delete(kind);
				summaries.delete(kind);
				rememberedShares.delete(kind);
			}
		},
		// Attached to what shows in place of an empty view's panels.
		emptyView: ((element: HTMLElement) => {
			emptyElement = element;
			return () => {
				emptyElement = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		get empty() {
			return empty;
		},
		// Attached to each panel's content root by Dock.svelte.
		trackFocus: memory.track,
		focused(panelId: string) {
			if (api?.activePanel?.id !== panelId) {
				api?.getPanel(panelId)?.group.api.setActive();
			}
		},
		frame,
		headerHost,
		hasOwnHeader(panelId: string) {
			return ownHeaders.has(panelId);
		},
		// The open panels' kinds.
		get open(): readonly string[] {
			return open;
		},
		// Where the groups of panels are in the window, with the kind of the
		// panel in front of each, only the full-screen one while there is one;
		// empty while the grid is not on screen.
		get groups(): readonly DockGroup[] {
			return groups;
		},
		// The kind of the focused panel, for `panel.kind` in when conditions.
		get activeKind() {
			return activeKind;
		},
		// Reads the tokens the grid lays out by again, after a setting or a
		// theme changed them.
		restyle() {
			if (api !== undefined && root !== undefined) {
				api.updateOptions({ theme: themeOf(root) });
				syncFolds(api, serialize(api) === written);
			}
		},
		// Moves focus into the active panel, as it was when focus left the grid.
		focusActive: focusShown,
		// The active panel's content root (or the empty view's container), for
		// generic keyboard navigation inside the focused panel.
		activeContainer() {
			return empty ? emptyElement : content(api?.activePanel ?? api?.panels[0]);
		},
		// Whether the active panel has a text field to go back to.
		hasField() {
			const root = content(api?.activePanel);
			return root !== undefined && memory.hasField(root);
		},
		// Focuses the active panel's text field, the one it had last.
		editField() {
			const root = content(api?.activePanel);
			if (root !== undefined) memory.edit(root);
		},
		// Whether a panel is full screen, over the rest of the window like a
		// dialog.
		get fullScreen() {
			return fullScreen !== undefined;
		},
		exitFullScreen() {
			api?.exitMaximizedGroup();
		},
		// Whether the panel's group is the one full screen.
		isFullScreen(panelId: string) {
			const group = api?.getPanel(panelId)?.group;
			return group !== undefined && group.id === fullScreen;
		},
		// Shows the panel's group full screen, or the grid again.
		toggleFullScreen(panelId: string) {
			toggleFullScreen(api?.getPanel(panelId));
		},
		canToggleActiveFullScreen() {
			const panel = api?.activePanel;
			return panel !== undefined && canToggleFullScreen(panel);
		},
		toggleActiveFullScreen() {
			toggleFullScreen(api?.activePanel);
		},
		// Focuses the group beside the active one; false at the grid's edge.
		// A full-screen panel keeps focus, as a dialog does.
		focus(direction: DockDirection): boolean {
			const group = api?.activeGroup;
			if (api === undefined || group === undefined) return false;
			if (fullScreen !== undefined) return true;
			// dockview's own lookup compares centres, so from a wide panel it
			// misses the narrower ones beside it.
			const others = api.groups.filter((other) => other !== group);
			const index = neighbour(
				group.element.getBoundingClientRect(),
				others.map((other) => other.element.getBoundingClientRect()),
				direction,
			);
			const next = index === undefined ? undefined : others[index];
			if (next === undefined) return false;
			activate(next.activePanel);
			return true;
		},
		// The next or previous tab of the focused group, wrapping around.
		cycleTab(step: 1 | -1) {
			const group = api?.activeGroup;
			const panel = group?.activePanel;
			if (group === undefined || panel === undefined) return;
			const { panels } = group;
			const index = panels.indexOf(panel) + step;
			activate(panels[(index + panels.length) % panels.length]);
		},
		// Grows or shrinks the focused group by one step.
		resize(axis: "width" | "height", step: 1 | -1) {
			const group = api?.activeGroup;
			if (api === undefined || group === undefined) return;
			if (axis === "height" && foldedGroups.has(group.id)) return;
			const size = group.api[axis] + step * RESIZE_STEP * api[axis];
			group.api.setSize(axis === "width" ? { width: size } : { height: size });
		},
		// Moves the focused panel in the direction (docs/spec/01-ui-layout-theming.md):
		// out of its tabs, past the group beside it, or to the grid's edge; as a
		// tab of the group beside it with `asTab`. It keeps focus.
		move(direction: DockDirection, asTab: boolean) {
			const panel = api?.activePanel;
			if (api === undefined || root === undefined || panel === undefined)
				return;
			const box = (group: IDockviewPanel["group"]): GroupBox => ({
				box: group.element.getBoundingClientRect(),
				kinds: group.panels.map((other) => other.id),
			});
			const others = api.groups.filter((group) => group !== panel.group);
			const plan = planMove(
				box(panel.group),
				others.map(box),
				root.getBoundingClientRect(),
				direction,
				asTab,
			);
			if (plan === undefined) return;
			const hadFocus = root.contains(document.activeElement);
			switch (plan.how) {
				case "tab": {
					const target = others[plan.target];
					if (target) panel.api.moveTo({ group: target });
					break;
				}
				case "beside": {
					const target = others[plan.target];
					if (target) panel.api.moveTo({ group: target, position: plan.side });
					break;
				}
				case "split":
					panel.api.moveTo({ group: panel.group, position: plan.side });
					break;
				case "edge": {
					// A group of its own along the grid's edge, to move the panel into.
					const edge = api.addGroup({
						direction:
							plan.side === "top"
								? "above"
								: plan.side === "bottom"
									? "below"
									: plan.side,
					});
					panel.api.moveTo({ group: edge });
					break;
				}
			}
			settle(panel, hadFocus);
		},
		// Closes the focused tab and focuses the panel that takes its place,
		// unless that panel closed something of its own instead.
		closeActive() {
			if (api === undefined) return;
			const active = api.activePanel;
			if (active !== undefined && closeHandlers.get(active.id)?.()) return;
			if (active !== undefined) close(active);
			activate(api.activePanel);
		},
		close(panelId: string) {
			const panel = api?.getPanel(panelId);
			if (panel !== undefined) close(panel);
		},
		// Brings the kind's panel into view, opening it where it was
		// closed, or at the right edge of the grid, when it is not there. With `takeOver` it becomes the active panel,
		// for focus to move into; without, the active one stays, unless the two
		// share a group.
		show(kind: string, takeOver: boolean) {
			if (api === undefined) return;
			const active = api.activePanel;
			if (api.getPanel(kind) === undefined) addAtEdge(api, kind);
			if (takeOver) setUserFold(kind, false);
			const panel = api.getPanel(kind);
			panel?.api.setActive();
			if (!takeOver && active && active.group !== panel?.group) {
				active.api.setActive();
			}
		},
		// Brings the kind's panel into view, unfolded, and moves focus into it.
		goTo(kind: string) {
			if (api === undefined) return;
			const added = api.getPanel(kind) === undefined;
			if (added) addAtEdge(api, kind);
			setUserFold(kind, false);
			enter(kind, added);
		},
		// Shows the kind's panel full screen for a look, the view's own or one
		// that leaves again with the full screen.
		peek(kind: string) {
			if (api !== undefined) peek(api, kind);
		},
		// Whether a panel is shown full screen for a look.
		get peeking() {
			return peeked !== undefined;
		},
		// Whether the panel is folded to its header now.
		isFolded(panelId: string) {
			return folded.has(panelId);
		},
		// Whether the user can fold or unfold the panel: it is stacked with a
		// panel that stays unfolded, and does not fold itself.
		canFold,
		toggleFold,
		canToggleActiveFold() {
			const panel = api?.activePanel;
			return panel !== undefined && canFold(panel.id);
		},
		toggleActiveFold() {
			const panel = api?.activePanel;
			if (panel !== undefined && canFold(panel.id)) toggleFold(panel.id);
		},
		// The line the panel's header shows while it is folded.
		summaryOf(panelId: string) {
			return summaries.get(panelId);
		},
		// Adds the kind's panel on a side of the focused one, taking half its
		// room, and moves focus into it; one that is open only takes focus.
		split(kind: string, side: DockDirection) {
			if (api === undefined) return;
			const added = api.getPanel(kind) === undefined;
			const beside = api.activePanel?.id;
			if (added) {
				add(
					api,
					kind,
					beside === undefined
						? {}
						: {
								position: { referencePanel: beside, direction: sides[side] },
							},
				);
			}
			enter(kind, added);
		},
		preview,
		// Makes the panel the focused one and asks for a panel beside it.
		requestSplit(panelId: string) {
			api?.getPanel(panelId)?.api.setActive();
			onSplit();
		},
	};
};

export type DockController = ReturnType<typeof createDock>;
