import type { IssueDraftDecision } from "@yaa/contracts/agent-events";
import { errorMessage } from "@yaa/contracts/errors";
import {
	type CreateField,
	type CreateFieldValue,
	type CreateFieldValues,
	type IssuePerson,
	type IssueSummary,
	type IssueTrackerMatch,
	type IssueVisibility,
	issueTrackerProtocol,
} from "@yaa/contracts/issue-tracker";
import { readIssueDrafting, type UnsentIssue } from "@yaa/contracts/new-issue";
import type { Disposable } from "@yaa/contracts/protocol";
import type { ModelChoice } from "@yaa/contracts/settings";
import { sourceControlProtocol } from "@yaa/contracts/source-control";
import type {
	ChatIssueDraft,
	CreatedIssue,
	NewIssueQuote,
	ViewConnectors,
} from "@yaa/plugin-api/ui";
import type { CoreClient } from "../core-connection.ts";
import {
	applyDraft,
	blockedLine,
	blockers,
	type CreateFailure,
	failureOf,
	fieldValues,
	issueBody,
	issueMarkdown,
	linkRelated,
	namedLabels,
	namedPerson,
	namedValues,
	nextReread,
	noteOf,
	offeredValues,
	type QuoteLink,
	quoteMarkdown,
	rememberedValues,
	rereadValues,
	splitText,
	toRemember,
} from "./issue-form.ts";

// How long the title rests before similar issues are searched for, and how
// long the toast of a created issue shows.
const SETTLE_MS = 700;
const TOAST_MS = 8000;
// How long after an edit the unsent issue is kept, so a reload or a quit
// with the form open loses at most this much.
const KEEP_MS = 500;
// A title shorter than this finds too much to be worth a search.
const MIN_QUERY = 8;

type Meta = {
	visibility: IssueVisibility;
	labels: readonly string[];
	assignees: readonly IssuePerson[];
	fields: readonly CreateField[];
};

// The tracker of the open form's project: still being found, none, or the
// connector and repository with what it asks for.
type Tracker =
	| { kind: "finding" }
	| { kind: "none" }
	| { kind: "failed"; message: string }
	| { kind: "found"; match: IssueTrackerMatch; title: string; meta?: Meta };

export type Toast = { project: string; tracker: string; issue: IssueSummary };

// What a worktree's view quotes, from that worktree.
export type QuotedFrom = { worktree: string; quote: NewIssueQuote };

type NewIssueOptions = {
	client: CoreClient;
	connectors: Pick<
		ViewConnectors,
		| "issueTrackerFor"
		| "sourceControlFor"
		| "projectConfig"
		| "client"
		| "invalidate"
	>;
	// The connector's name, such as GitHub.
	connectorTitle(connector: string): Promise<string>;
	// Generated text's issue model.
	globalModel(): ModelChoice | null;
	setGlobalModel(model: ModelChoice | null): void;
	setProjectModel(project: string, model: ModelChoice | null): void;
	createWorktreeFromIssue(project: string, issue: IssueSummary): void;
	report(message: string): void;
};

// The New issue form (docs/spec/04-connectors.md, New issue): one at a time,
// for one project, keeping each project's unsent issue when it closes.
export const createNewIssue = ({
	client,
	connectors,
	connectorTitle,
	globalModel,
	setGlobalModel,
	setProjectModel,
	createWorktreeFromIssue,
	report,
}: NewIssueOptions) => {
	let project = $state<string>();
	let tracker = $state.raw<Tracker>({ kind: "finding" });
	let title = $state("");
	let body = $state("");
	// Whether the title and body are apart: after Enter, or from the start
	// when there is a body.
	let split = $state(false);
	let note = $state<string | null>(null);
	let quote = $state("");
	// Where the code quoted since the form opened is on the host; undefined
	// for a log, or a quote kept from before.
	let quoteLink = $state.raw<QuoteLink>();
	let labels = $state.raw<readonly string[]>([]);
	let assignee = $state<string | null>(null);
	let chosen = $state.raw<CreateFieldValues>({});
	// What came back "as last time": `labels`, `assignee` or a field's id.
	let fromLast = $state.raw<ReadonlySet<string>>(new Set());
	let projectModel = $state.raw<ModelChoice | undefined>();
	let similar = $state.raw<readonly IssueSummary[]>([]);
	let drafting = $state.raw<{ started: { title: string; body: string } }>();
	let draftedBy = $state<string>();
	let needsModel = $state(false);
	let creating = $state(false);
	let failure = $state.raw<CreateFailure>();
	let preview = $state(false);
	let toast = $state.raw<Toast>();
	// The chat's draft the form was filled in with, which creating decides.
	let fromDraft: ChatIssueDraft | undefined;
	// Each load, draft, search and permalink is answered only while it is the
	// latest.
	let loads = 0;
	let drafts = 0;
	let searches = 0;
	let links = 0;
	let settle: ReturnType<typeof setTimeout> | undefined;
	let keeping: ReturnType<typeof setTimeout> | undefined;
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	const created = new Map<string, Set<(issue: CreatedIssue) => void>>();

	const found = () => (tracker.kind === "found" ? tracker : undefined);
	const issues = (match: IssueTrackerMatch) =>
		connectors.client(match.connector, issueTrackerProtocol);
	const values = () => fieldValues(found()?.meta?.fields ?? [], chosen);
	const model = () => projectModel ?? globalModel();

	const readFields = (match: IssueTrackerMatch, wanted: CreateFieldValues) =>
		issues(match).request("issues.createFields", {
			repo: match.repo,
			values: wanted,
		});

	// The tracker's fields with the wanted values that decide them settled,
	// one at a time, as far as the tracker offers them. What is wanted may
	// depend on the fields offered, as a draft's fields named by name do.
	const settledFields = async (
		match: IssueTrackerMatch,
		want: (fields: readonly CreateField[]) => CreateFieldValues,
	) => {
		let settled: CreateFieldValues = {};
		let meta = await readFields(match, settled);
		for (
			let next = nextReread(meta.fields, want(meta.fields), settled);
			next !== undefined;
			next = nextReread(meta.fields, want(meta.fields), settled)
		) {
			const value = want(meta.fields)[next.id];
			if (value === undefined) break;
			settled = { ...settled, [next.id]: value };
			if (value !== next.value) meta = await readFields(match, settled);
		}
		return meta;
	};

	const reset = () => {
		title = "";
		body = "";
		split = false;
		note = null;
		quote = "";
		quoteLink = undefined;
		labels = [];
		assignee = null;
		chosen = {};
		fromLast = new Set();
		similar = [];
		drafting = undefined;
		draftedBy = undefined;
		needsModel = false;
		failure = undefined;
		preview = false;
		fromDraft = undefined;
	};

	const restore = (unsent: UnsentIssue) => {
		title = unsent.title;
		body = unsent.body;
		// A drafted issue stays apart, so Back to my note is there.
		split = unsent.body !== "" || unsent.note !== null;
		note = unsent.note;
		draftedBy = unsent.draftedBy ?? undefined;
		quote = unsent.quote;
		labels = unsent.labels;
		assignee = unsent.assignee;
	};

	// The form as an agent's draft fills it: its labels, assignee and fields
	// once the tracker says which it offers.
	const fill = (draft: ChatIssueDraft) => {
		title = draft.title;
		body = draft.body;
		split = true;
		note = null;
		quote = "";
	};

	const load = async (
		id: string,
		from: { quoted?: QuotedFrom; draft?: ChatIssueDraft },
	) => {
		const load = ++loads;
		const current = () => load === loads && project === id;
		const { quoted, draft } = from;
		tracker = { kind: "finding" };
		try {
			const [{ unsent, remembered }, match, config] = await Promise.all([
				client.request("newIssue.get", { project: id }),
				connectors.issueTrackerFor(id),
				connectors.projectConfig(id),
			]);
			if (!current()) return;
			projectModel = readIssueDrafting(config.config).model;
			if (draft !== undefined) {
				fill(draft);
				keepSoon();
			} else if (unsent !== null) restore(unsent);
			if (quoted !== undefined) quoteFrom(id, quoted);
			if (match === undefined) {
				tracker = { kind: "none" };
				return;
			}
			const name = `${await connectorTitle(match.connector)} · ${match.repo.fullPath}`;
			if (!current()) return;
			tracker = { kind: "found", match, title: name };
			const wanted = unsent?.fields ?? remembered?.fields ?? {};
			const meta = await settledFields(match, (fields) =>
				draft === undefined ? wanted : namedValues(fields, draft.fields),
			);
			if (!current()) return;
			if (draft !== undefined) {
				chosen = namedValues(meta.fields, draft.fields);
				labels = namedLabels(meta.labels, draft.labels);
				assignee = namedPerson(meta.assignees, draft.assignee);
				keepSoon();
			} else {
				const kept =
					unsent === null
						? rememberedValues(meta.fields, wanted)
						: offeredValues(meta.fields, wanted);
				chosen = kept;
				if (unsent === null && remembered !== null) {
					labels = remembered.labels.filter((label) =>
						meta.labels.includes(label),
					);
					assignee = meta.assignees.some(({ id }) => id === remembered.assignee)
						? remembered.assignee
						: null;
					fromLast = new Set([
						...(labels.length > 0 ? ["labels"] : []),
						...(assignee !== null ? ["assignee"] : []),
						...Object.keys(kept),
					]);
				}
			}
			tracker = { kind: "found", match, title: name, meta };
			searchSoon();
		} catch (reason) {
			if (current())
				tracker = { kind: "failed", message: errorMessage(reason) };
		}
	};

	const unsent = (): UnsentIssue | null =>
		title.trim() === "" && body.trim() === "" && quote === ""
			? null
			: {
					title,
					body,
					note,
					draftedBy: draftedBy ?? null,
					quote,
					labels: [...labels],
					assignee,
					fields: chosen,
				};

	// Keeps what the form holds for its project: soon after each edit, and
	// at once when it is put away.
	const keep = () => {
		clearTimeout(keeping);
		if (project === undefined) return;
		void client
			.request("newIssue.keep", { project, unsent: unsent() })
			.catch((reason: unknown) => report(errorMessage(reason)));
	};
	const keepSoon = () => {
		clearTimeout(keeping);
		keeping = setTimeout(keep, KEEP_MS);
	};

	// Quotes what a view selected in place of the quote there was. Code shows
	// at once and gains its permalink when one is found; creating never waits
	// for it.
	const quoteFrom = (id: string, { worktree, quote: quoted }: QuotedFrom) => {
		const link = ++links;
		const show = (found: QuoteLink | undefined) => {
			if (link !== links || project !== id) return;
			quoteLink = found;
			quote = quoteMarkdown(quoted, found ?? { kind: "none" });
			keepSoon();
		};
		if (quoted.kind === "log") {
			show(undefined);
			return;
		}
		show({ kind: "finding" });
		const permalink = async (): Promise<QuoteLink> => {
			const [{ at }, match] = await Promise.all([
				client.request("git.pushedCommit", {
					worktree,
					path: quoted.path,
					source: quoted.source,
				}),
				connectors.sourceControlFor(id),
			]);
			if (at === null || match === undefined) return { kind: "none" };
			const { url } = await connectors
				.client(match.connector, sourceControlProtocol)
				.request("sc.fileUrl", {
					repo: match.repo,
					commit: at.commit,
					path: quoted.path,
					startLine: quoted.startLine,
					endLine: quoted.endLine,
				});
			return { kind: "found", ...at, url };
		};
		permalink().then(show, (reason: unknown) => {
			show({ kind: "none" });
			report(errorMessage(reason));
		});
	};

	// Keeps what the form holds for its project and empties it.
	const putAway = () => {
		if (project === undefined) return;
		keep();
		clearTimeout(settle);
		loads += 1;
		drafts += 1;
		links += 1;
		project = undefined;
		reset();
	};

	const search = async () => {
		const at = found();
		const query = title.trim();
		const search = ++searches;
		if (at?.meta === undefined || query.length < MIN_QUERY) {
			similar = [];
			return;
		}
		try {
			const { issues: list } = await issues(at.match).request("issues.search", {
				repo: at.match.repo,
				values: rereadValues(at.meta.fields, values()),
				query,
			});
			if (search === searches) similar = list;
		} catch {
			// Similar issues never block: without them the form goes on.
			if (search === searches) similar = [];
		}
	};
	const searchSoon = () => {
		clearTimeout(settle);
		settle = setTimeout(() => void search(), SETTLE_MS);
	};

	const draft = async () => {
		const at = found();
		if (project === undefined || drafting !== undefined) return;
		const choice = model();
		if (choice === null) {
			needsModel = true;
			return;
		}
		needsModel = false;
		const id = project;
		const started = { title, body };
		const draft = ++drafts;
		drafting = { started };
		try {
			const reply = await client.request("newIssue.draft", {
				project: id,
				note: noteOf(started),
				quote,
				labels: [...(at?.meta?.labels ?? [])],
				similar: similar.map(({ key, title: name }) => ({ key, title: name })),
			});
			if (draft !== drafts) return;
			note ??= noteOf(started);
			const next = applyDraft({ title, body, labels }, started, reply);
			title = next.title;
			body = next.body;
			labels = next.labels;
			split = true;
			draftedBy = choice.model;
			searchSoon();
			keepSoon();
		} catch (reason) {
			if (draft === drafts) report(errorMessage(reason));
		} finally {
			if (draft === drafts) drafting = undefined;
		}
	};

	// Stops the draft under way, whose reply is then ignored.
	const stopDraft = () => {
		drafts += 1;
		drafting = undefined;
	};

	// Creates the issue in the project's tracker; the next one starts from its
	// fields, and the tracker's panels read again.
	const createIssue = async (
		id: string,
		match: IssueTrackerMatch,
		fields: readonly CreateField[],
		input: {
			title: string;
			body: string;
			labels: readonly string[];
			assignee: string | null;
			fields: CreateFieldValues;
		},
	) => {
		const { issue } = await issues(match).request("issues.create", {
			repo: match.repo,
			...input,
			labels: [...input.labels],
		});
		void client
			.request("newIssue.remember", {
				project: id,
				fields: toRemember(fields, input.fields, input.labels, input.assignee),
			})
			.catch((reason: unknown) => report(errorMessage(reason)));
		void connectors
			.invalidate(match.connector, match.repo.fullPath)
			.catch((reason: unknown) => report(errorMessage(reason)));
		for (const listener of created.get(id) ?? []) {
			listener({ tracker: match.connector, key: issue.key });
		}
		return issue;
	};

	// Decides a chat's draft, folding its card and telling its agent.
	const decide = (draft: ChatIssueDraft, decision: IssueDraftDecision) =>
		client.request("agent.decideIssueDraft", {
			sessionId: draft.sessionId,
			id: draft.id,
			decision,
		});
	const createdAs = (issue: IssueSummary): IssueDraftDecision => ({
		kind: "created",
		key: issue.key,
		url: issue.url,
		title: issue.title,
	});

	const create = async (start: boolean) => {
		const at = found();
		const id = project;
		if (at?.meta === undefined || id === undefined || creating) return;
		const now = values();
		const blocked = blockers(at.meta.fields, now);
		if (
			title.trim() === "" ||
			blocked.missing.length > 0 ||
			blocked.unsupported.length > 0
		) {
			return;
		}
		creating = true;
		failure = undefined;
		const draft = fromDraft;
		try {
			const issue = await createIssue(id, at.match, at.meta.fields, {
				title,
				body: issueBody(body, quote),
				labels,
				assignee,
				fields: now,
			});
			if (draft !== undefined) {
				decide(draft, createdAs(issue)).catch((reason: unknown) =>
					report(errorMessage(reason)),
				);
			}
			title = "";
			body = "";
			quote = "";
			putAway();
			clearTimeout(toastTimer);
			toast = { project: id, tracker: at.title, issue };
			toastTimer = setTimeout(() => {
				toast = undefined;
			}, TOAST_MS);
			if (start) createWorktreeFromIssue(id, issue);
		} catch (reason) {
			failure = failureOf(reason, Date.now());
		} finally {
			creating = false;
		}
	};

	// Creates a chat's draft as it is, without the form, and decides it.
	const createDraft = async (
		id: string,
		draft: ChatIssueDraft,
		start: boolean,
	) => {
		const match = await connectors.issueTrackerFor(id);
		if (match === undefined)
			throw new Error("The project has no issue tracker");
		const meta = await settledFields(match, (fields) =>
			namedValues(fields, draft.fields),
		);
		const now = fieldValues(
			meta.fields,
			namedValues(meta.fields, draft.fields),
		);
		const blocked = blockers(meta.fields, now);
		if (blocked.missing.length > 0 || blocked.unsupported.length > 0) {
			throw new Error(`${blockedLine(blocked)}: use Edit`);
		}
		const issue = await createIssue(id, match, meta.fields, {
			title: draft.title,
			body: draft.body,
			labels: namedLabels(meta.labels, draft.labels),
			assignee: namedPerson(meta.assignees, draft.assignee),
			fields: now,
		});
		await decide(draft, createdAs(issue));
		if (start) createWorktreeFromIssue(id, issue);
	};

	return {
		get project() {
			return project;
		},
		get tracker() {
			return tracker;
		},
		get title() {
			return title;
		},
		set title(text: string) {
			if (!split && text.includes("\n")) {
				const parts = splitText(text);
				title = parts.title;
				body = parts.body;
				split = true;
			} else {
				title = text;
			}
			searchSoon();
			keepSoon();
		},
		get body() {
			return body;
		},
		set body(text: string) {
			body = text;
			keepSoon();
		},
		get split() {
			return split;
		},
		// Enter in the single field: the title and body come apart.
		splitAtEnd() {
			split = true;
		},
		get note() {
			return note;
		},
		backToNote() {
			if (note === null) return;
			const parts = splitText(note);
			title = parts.title;
			body = parts.body;
			split = parts.body !== "";
			note = null;
			draftedBy = undefined;
			searchSoon();
			keepSoon();
		},
		get labels() {
			return labels;
		},
		toggleLabel(label: string) {
			labels = labels.includes(label)
				? labels.filter((one) => one !== label)
				: [...labels, label];
			fromLast = new Set([...fromLast].filter((key) => key !== "labels"));
			keepSoon();
		},
		get assignee() {
			return assignee;
		},
		set assignee(id: string | null) {
			assignee = id;
			fromLast = new Set([...fromLast].filter((key) => key !== "assignee"));
			keepSoon();
		},
		get values() {
			return values();
		},
		// Sets one of the tracker's fields; one that decides the others reads
		// them again, keeping the values the new ones still offer.
		async setField(field: CreateField, value: CreateFieldValue) {
			chosen = { ...chosen, [field.id]: value };
			fromLast = new Set([...fromLast].filter((key) => key !== field.id));
			keepSoon();
			const at = found();
			if (!field.rereads || at?.meta === undefined) return;
			const load = ++loads;
			try {
				const wanted = rereadValues(at.meta.fields, values());
				const meta = await settledFields(at.match, () => wanted);
				if (load !== loads) return;
				chosen = offeredValues(meta.fields, chosen);
				tracker = { ...at, meta };
			} catch (reason) {
				if (load === loads) report(errorMessage(reason));
			}
		},
		asLastTime: (key: string) => fromLast.has(key),
		get blockers() {
			return blockers(found()?.meta?.fields ?? [], values());
		},
		get similar() {
			return similar;
		},
		linkInBody(key: string) {
			body = linkRelated(body, key);
			split = true;
			keepSoon();
		},
		get markdown() {
			return issueMarkdown({ title, body: issueBody(body, quote) });
		},
		// The quote under the typed text, as markdown, and where its code is on
		// the host.
		get quote() {
			return quote;
		},
		get quoteLink() {
			return quoteLink;
		},
		removeQuote() {
			links += 1;
			quote = "";
			quoteLink = undefined;
			keepSoon();
		},
		get model() {
			return model();
		},
		// The model in effect changes: the project's own when it has one.
		setModel(choice: ModelChoice | null) {
			if (project === undefined) return;
			needsModel = false;
			if (projectModel !== undefined) {
				projectModel = choice ?? undefined;
				setProjectModel(project, choice);
			} else {
				setGlobalModel(choice);
			}
		},
		// Draft with AI found no model and opened the model's menu, once.
		get needsModel() {
			return needsModel;
		},
		stopAskingModel() {
			needsModel = false;
		},
		get drafting() {
			return drafting !== undefined;
		},
		get draftedBy() {
			return draftedBy;
		},
		draft,
		stopDraft,
		// Esc: stops a draft, else closes the form keeping what it holds.
		back() {
			if (drafting !== undefined) stopDraft();
			else putAway();
		},
		close: putAway,
		discard() {
			reset();
			putAway();
		},
		get preview() {
			return preview;
		},
		set preview(on: boolean) {
			preview = on;
		},
		get creating() {
			return creating;
		},
		get failure() {
			return failure;
		},
		create,
		get toast() {
			return toast;
		},
		dismissToast() {
			clearTimeout(toastTimer);
			toast = undefined;
		},
		// Opens the form for the project, putting away one open for another;
		// open already, it takes the quote.
		open(id: string, quoted?: QuotedFrom) {
			if (project === id) {
				if (quoted !== undefined) quoteFrom(id, quoted);
				return;
			}
			putAway();
			project = id;
			void load(id, quoted === undefined ? {} : { quoted });
		},
		// Opens the form filled in with a chat's draft, in place of what it
		// held; creating there decides the draft.
		editDraft(id: string, draft: ChatIssueDraft) {
			putAway();
			project = id;
			fromDraft = draft;
			void load(id, { draft });
		},
		createDraft,
		discardDraft: (draft: ChatIssueDraft) =>
			decide(draft, { kind: "discarded" }).then(() => undefined),
		watchCreated(id: string, listener: (issue: CreatedIssue) => void) {
			const listeners = created.get(id) ?? new Set();
			listeners.add(listener);
			created.set(id, listeners);
			const stop: Disposable = { dispose: () => listeners.delete(listener) };
			return stop;
		},
	};
};

export type NewIssueController = ReturnType<typeof createNewIssue>;
