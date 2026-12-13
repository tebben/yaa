import { errorMessage } from "@yaa/contracts/errors";
import {
	behaviourOf,
	type WorkflowDefinition,
	type WorkflowStep,
	workflowDefinition,
	workflowStep,
} from "@yaa/contracts/workflow";
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import type { PickItem, SectionContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import {
	addStep,
	connect,
	type GraphChange,
	graphChange,
	outline,
	type Port,
	placeStep,
	portsOf,
	removeStep,
	renameStep,
	tidy,
} from "../editing.ts";
import { STEP_KINDS, STEP_TYPES } from "../step-kinds.ts";

type Problem = { step: string | null; message: string };

export type EditorTab = "graph" | "json" | "runs";

// A change the workflow model drafted, shown until the user keeps or drops it.
export type Proposal = { definition: WorkflowDefinition; change: GraphChange };

// Where the editor asks core and shows its pickers.
export type EditorHost = {
	context: SectionContext;
	projects(): readonly { id: string; name: string }[];
	// Whether the workflow is armed in any project.
	armed(entry: WorkflowEntry): boolean;
	openRun(run: string): void;
};

const HISTORY = 100;

// The editor's commands, which its keys run (plugin.json).
export const EDITOR_COMMANDS = [
	"workflows.editor.add",
	"workflows.editor.connect",
	"workflows.editor.settings",
	"workflows.editor.delete",
	"workflows.editor.test",
	"workflows.editor.generate",
	"workflows.editor.save",
	"workflows.editor.undo",
	"workflows.editor.redo",
] as const;

export type EditorCommand = (typeof EDITOR_COMMANDS)[number];

const matches = (item: PickItem, query: string) =>
	`${item.label} ${item.detail ?? ""}`
		.toLowerCase()
		.includes(query.trim().toLowerCase());

const same = (a: WorkflowDefinition | null, b: WorkflowDefinition | null) =>
	JSON.stringify(a) === JSON.stringify(b);

// The editor of one workflow file (docs/spec/10-workflows.md, The editor):
// the working copy with undo, the selected step, the problems core finds,
// and saving, drafting with Ctrl G and test runs. It outlives the page, so
// unsaved changes stay while the user looks elsewhere.
export const createEditor = (host: EditorHost, first: WorkflowEntry) => {
	const { context } = host;
	let entry = $state.raw(first);
	// The definition the file held when the working copy last matched it.
	let base = $state.raw<WorkflowDefinition | null>(first.definition);
	let working = $state.raw<WorkflowDefinition | null>(first.definition);
	let undone = $state.raw<WorkflowDefinition[]>([]);
	let redone = $state.raw<WorkflowDefinition[]>([]);
	let selected = $state<string | null>(null);
	let selectedEdge = $state<Port | null>(null);
	let proposal = $state.raw<Proposal | null>(null);
	let checked = $state.raw<Problem[] | null>(null);
	let message = $state<{ text: string; error: boolean } | null>(null);
	let busy = $state<"save" | "generate" | "test" | null>(null);
	let tab = $state<EditorTab>("graph");
	let focusSettings: (() => void) | null = null;
	let checking: ReturnType<typeof setTimeout> | undefined;
	let checkToken = 0;

	const dirty = $derived(!same(working, base));
	const rows = $derived(working === null ? [] : outline(working));
	const stepRows = $derived(rows.filter((row) => row.kind === "step"));
	// The problems of the copy on screen: core's of the file until it is
	// changed, then core's of each change.
	const problems = $derived(checked ?? entry.errors);

	const say = (text: string, error = false) => {
		message = { text, error };
	};
	const fail = (reason: unknown) => say(errorMessage(reason), true);

	const check = (definition: WorkflowDefinition) => {
		clearTimeout(checking);
		const token = ++checkToken;
		checking = setTimeout(() => {
			void context.workflows
				.request("workflows.check", { definition })
				.then(({ problems: found }) => {
					if (token === checkToken) checked = found;
				}, fail);
		}, 250);
	};

	const replace = (next: WorkflowDefinition) => {
		working = next;
		if (selected !== null && next.steps[selected] === undefined) {
			selected = null;
		}
		selectedEdge = null;
		if (same(next, base)) {
			clearTimeout(checking);
			checked = null;
		} else {
			check(next);
		}
	};

	// Applies a change to the working copy, which undo takes back. A change
	// that cannot be made says why instead.
	const edit = (
		change: (definition: WorkflowDefinition) => WorkflowDefinition,
	) => {
		const now = working;
		if (now === null) return false;
		let next: WorkflowDefinition;
		try {
			next = change(now);
		} catch (error) {
			fail(error);
			return false;
		}
		if (same(next, now)) return true;
		undone = [...undone, now].slice(-HISTORY);
		redone = [];
		message = null;
		replace(next);
		return true;
	};

	const firstPort = (id: string): Port | null => {
		const step = working?.steps[id];
		if (step === undefined) return null;
		const ports = portsOf(step);
		const free = ports.find(({ target }) => target === undefined) ?? ports[0];
		return free === undefined ? null : { step: id, port: free.port };
	};

	// Adds a step after the selected one, picked by its type.
	const add = () => {
		if (working === null || tab !== "graph") return;
		const after = selected === null ? null : firstPort(selected);
		context.pick({
			label: "Add a step",
			placeholder: after
				? `A step after ${after.step}${after.port === "next" ? "" : ` (${after.port})`}`
				: "A step",
			items: (query) =>
				STEP_TYPES.map((type) => ({
					id: type,
					label: STEP_KINDS[type].label,
					detail: STEP_KINDS[type].description,
				})).filter((item) => matches(item, query)),
			empty: () => "No step type matches",
			accept: ({ id }) => {
				const type = STEP_TYPES.find((one) => one === id);
				if (type === undefined) return;
				let added = "";
				const done = edit((definition) => {
					const result = addStep(definition, type, after);
					added = result.id;
					return result.definition;
				});
				if (done) selected = added;
			},
		});
	};

	const pickTarget = (from: Port) => {
		const definition = working;
		if (definition === null) return;
		context.pick({
			label: "Connect to a step",
			placeholder: `Where ${from.step}${from.port === "next" ? "" : ` ${from.port}`} leads`,
			items: (query) =>
				[
					{ id: "", label: "Nowhere", detail: "The chain ends here" },
					...Object.entries(definition.steps)
						.filter(([id]) => id !== from.step)
						.map(([id, step]) => ({
							id,
							label: step.title ?? STEP_KINDS[step.type].label,
							detail: `${id} · ${STEP_KINDS[step.type].label}`,
						})),
				].filter((item) => matches(item, query)),
			empty: () => "No step matches",
			accept: ({ id }) => {
				edit((one) =>
					from.port === "body"
						? setBody(one, from.step, id)
						: connect(one, from, id === "" ? null : id),
				);
			},
		});
	};

	const setBody = (
		definition: WorkflowDefinition,
		id: string,
		body: string,
	) => {
		const step = definition.steps[id];
		if (step?.type !== "repeat" || body === "") {
			throw new Error("A repeat's body has to start somewhere");
		}
		return {
			...definition,
			steps: {
				...definition.steps,
				[id]: { ...step, with: { ...step.with, body } },
			},
		};
	};

	// Connects a port of the selected step, picked when it has more than one,
	// to a step picked by name.
	const connectSelected = () => {
		const id = selected;
		const step = id === null ? undefined : working?.steps[id];
		if (id === null || step === undefined) {
			say("Select a step first");
			return;
		}
		const ports = [
			...portsOf(step).map(({ port }) => port),
			...(step.type === "repeat" ? ["body"] : []),
		];
		if (ports.length === 1) {
			pickTarget({ step: id, port: ports[0] ?? "next" });
			return;
		}
		context.pick({
			label: "Pick a way out",
			placeholder: "Which port to connect",
			items: (query) =>
				ports
					.map((port) => ({ id: port, label: port }))
					.filter((item) => matches(item, query)),
			empty: () => "No port matches",
			accept: ({ id: port }) => pickTarget({ step: id, port }),
		});
	};

	// Deletes the selected link, or the selected step.
	const remove = () => {
		const edge = selectedEdge;
		if (edge !== null) {
			edit((definition) => connect(definition, edge, null));
			return;
		}
		const id = selected;
		if (id === null) return;
		const at = stepRows.findIndex((row) => row.id === id);
		if (edit((definition) => removeStep(definition, id))) {
			const near = stepRows[at] ?? stepRows[at - 1];
			selected = near?.kind === "step" ? near.id : null;
		}
	};

	const save = async () => {
		const definition = working;
		if (definition === null || busy !== null) return;
		const disarms =
			host.armed(entry) &&
			base !== null &&
			behaviourOf(base) !== behaviourOf(definition);
		busy = "save";
		try {
			await context.workflows.request("workflows.save", {
				scope: entry.scope,
				project: entry.project ?? "",
				workflow: entry.id,
				draft: entry.draft,
				definition,
			});
			base = definition;
			say(
				disarms
					? "Saved. Its triggers are disarmed until you arm them again."
					: "Saved",
			);
		} catch (error) {
			fail(error);
		} finally {
			busy = null;
		}
	};

	const runTest = (project: string, step: string) => {
		busy = "test";
		context.workflows
			.request("workflows.testRun", {
				project,
				scope: entry.scope,
				workflow: entry.id,
				step,
			})
			.then(({ run }) => host.openRun(run), fail)
			.finally(() => {
				busy = null;
			});
	};

	// Runs the saved workflow from the selected step with its latest run's
	// context.
	const test = () => {
		const step = selected;
		if (step === null) {
			say("Select the step to test from");
			return;
		}
		if (dirty) {
			say("Save first: a test run runs the saved file", true);
			return;
		}
		if (entry.project !== null) {
			runTest(entry.project, step);
			return;
		}
		context.pick({
			label: "Test in a project",
			placeholder: "The project whose latest run it uses",
			items: (query) =>
				host
					.projects()
					.map(({ id, name }) => ({ id, label: name }))
					.filter((item) => matches(item, query)),
			empty: () => "No project matches",
			accept: ({ id }) => runTest(id, step),
		});
	};

	const draft = async (request: string) => {
		const definition = working;
		if (definition === null) return;
		busy = "generate";
		say("Drafting the change…");
		try {
			const result = await context.workflows.request("workflows.generate", {
				definition,
				request,
			});
			proposal = {
				definition: result.definition,
				change: graphChange(definition, result.definition),
			};
			message = null;
		} catch (error) {
			fail(error);
		} finally {
			busy = null;
		}
	};

	// Ctrl G: what to change, typed into the palette.
	const generate = () => {
		if (working === null || busy !== null) return;
		context.pick({
			label: "Describe a change",
			placeholder: "Such as: ask before the push, and notify when CI is green",
			items: (query) =>
				query.trim() === ""
					? []
					: [{ id: "draft", label: query.trim(), detail: "Draft this change" }],
			empty: () => "Type what the workflow should do differently",
			accept: ({ label }) => void draft(label),
		});
	};

	const history = (from: "undo" | "redo") => {
		const now = working;
		const stack = from === "undo" ? undone : redone;
		const previous = stack.at(-1);
		if (now === null || previous === undefined) return;
		if (from === "undo") {
			undone = undone.slice(0, -1);
			redone = [...redone, now];
		} else {
			redone = redone.slice(0, -1);
			undone = [...undone, now];
		}
		replace(previous);
	};

	const move = (by: 1 | -1) => {
		if (stepRows.length === 0) return false;
		const at = stepRows.findIndex((row) => row.id === selected);
		const next =
			at === -1
				? by === 1
					? stepRows[0]
					: stepRows.at(-1)
				: stepRows[Math.min(stepRows.length - 1, Math.max(0, at + by))];
		if (next?.kind === "step") {
			selected = next.id;
			selectedEdge = null;
		}
		return true;
	};

	// The commands of the keys bar, by command id.
	const commands: Record<EditorCommand, () => void> = {
		"workflows.editor.add": add,
		"workflows.editor.connect": connectSelected,
		"workflows.editor.settings": () => {
			if (selected !== null) focusSettings?.();
		},
		"workflows.editor.delete": remove,
		"workflows.editor.test": test,
		"workflows.editor.generate": generate,
		"workflows.editor.save": () => void save(),
		"workflows.editor.undo": () => history("undo"),
		"workflows.editor.redo": () => history("redo"),
	};

	return {
		get entry() {
			return entry;
		},
		// The file as listed again, after a save or a change on disk. The
		// working copy follows it unless it holds unsaved changes.
		sync(next: WorkflowEntry) {
			entry = next;
			if (same(next.definition, base)) return;
			const unsaved = dirty;
			base = next.definition;
			if (!unsaved) {
				working = next.definition;
				checked = null;
			} else if (working !== null) {
				check(working);
			}
		},
		get working() {
			return working;
		},
		get dirty() {
			return dirty;
		},
		get rows() {
			return rows;
		},
		get problems() {
			return problems;
		},
		problemsOf(step: string) {
			return problems.filter((problem) => problem.step === step);
		},
		get selected() {
			return selected;
		},
		select(id: string | null) {
			selected = id;
			selectedEdge = null;
		},
		get selectedEdge() {
			return selectedEdge;
		},
		selectEdge(edge: Port | null) {
			selectedEdge = edge;
			if (edge !== null) selected = null;
		},
		get proposal() {
			return proposal;
		},
		keepProposal() {
			const kept = proposal;
			if (kept === null) return;
			proposal = null;
			edit(() => kept.definition);
		},
		dropProposal() {
			proposal = null;
		},
		get message() {
			return message;
		},
		get busy() {
			return busy;
		},
		get tab() {
			return tab;
		},
		setTab(next: string) {
			tab = next === "json" || next === "runs" ? next : "graph";
		},
		// The step with its title or stage set, as the schema reads it.
		withField(step: WorkflowStep, key: "title" | "stage", value: string) {
			const { [key]: _old, ...rest } = step;
			const parsed = workflowStep.safeParse(
				value === "" ? rest : { ...rest, [key]: value },
			);
			return parsed.success
				? parsed.data
				: { problem: parsed.error.issues[0]?.message ?? "Does not fit" };
		},
		get canUndo() {
			return undone.length > 0;
		},
		get canRedo() {
			return redone.length > 0;
		},
		edit,
		// Changes one step, as the settings do; returns why it could not.
		updateStep(
			id: string,
			change: (step: WorkflowStep) => WorkflowStep | { problem: string },
		): string | null {
			const step = working?.steps[id];
			if (step === undefined) return "The step is gone";
			const next = change(step);
			if ("problem" in next) return next.problem;
			edit((definition) => ({
				...definition,
				steps: { ...definition.steps, [id]: next },
			}));
			return null;
		},
		rename(from: string, to: string) {
			if (edit((definition) => renameStep(definition, from, to))) selected = to;
		},
		// Leads the port to the step; "" leads it nowhere.
		connect(from: Port, to: string) {
			edit((definition) =>
				from.port === "body"
					? setBody(definition, from.step, to)
					: connect(definition, from, to === "" ? null : to),
			);
		},
		place(id: string, at: { x: number; y: number }) {
			edit((definition) => placeStep(definition, id, at));
		},
		tidy() {
			edit(tidy);
		},
		// The JSON tab's text, if it fits the schema; why not, if not.
		applyJson(text: string): string | null {
			let data: unknown;
			try {
				data = JSON.parse(text);
			} catch {
				return "This is not valid JSON";
			}
			const parsed = workflowDefinition.safeParse(data);
			if (!parsed.success) {
				const issue = parsed.error.issues[0];
				return `${issue?.path.join(".") ?? ""}: ${issue?.message ?? "Does not fit the schema"}`;
			}
			if (parsed.data.id !== entry.id) {
				return `Its id must stay ${entry.id}, its file's name`;
			}
			edit(() => parsed.data);
			return null;
		},
		// Where Enter puts focus: the selected step's first setting.
		onFocusSettings(focus: (() => void) | null) {
			focusSettings = focus;
		},
		commands,
		save,
		generate,
		test,
		next: () => move(1),
		previous: () => move(-1),
		dispose() {
			clearTimeout(checking);
		},
	};
};

export type Editor = ReturnType<typeof createEditor>;

// Gives the page's keys to the editor on screen while the page is: its
// commands, and the list keys to its outline. Called as the page sets up.
export const bindEditorKeys = (
	context: SectionContext,
	editor: () => Editor,
) => {
	registerCommands(
		context.commands,
		Object.fromEntries(
			EDITOR_COMMANDS.map((command) => [
				command,
				() => editor().commands[command](),
			]),
		),
		() => true,
	);
	$effect(() => {
		const list = context.list({
			next: () => editor().next(),
			previous: () => editor().previous(),
			enabled: () => editor().tab === "graph",
		});
		return () => list.dispose();
	});
};
