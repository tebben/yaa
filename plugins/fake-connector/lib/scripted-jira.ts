import type {
	CreateField,
	CreateFieldValues,
} from "@yaa/contracts/issue-tracker";
import type {
	JiraIssueDetail,
	JiraIssueSummary,
	JiraProtocol,
	JiraTransition,
	JiraUser,
} from "@yaa/contracts/jira";
import type { Handlers } from "@yaa/contracts/server";
import { ConnectorError } from "@yaa/plugin-api";
import { changedSince } from "./changed.ts";
import { matchesWords } from "./similar.ts";

// A Jira site's workflow, scripted: every status can move to every other.
const WORKFLOW: readonly Pick<JiraTransition, "toStatus" | "toCategory">[] = [
	{ toStatus: "To Do", toCategory: "todo" },
	{ toStatus: "In Progress", toCategory: "in-progress" },
	{ toStatus: "In Review", toCategory: "in-progress" },
	{ toStatus: "Done", toCategory: "done" },
];

const USERS: readonly JiraUser[] = [
	{ accountId: "acc-demo", displayName: "demo-user", email: "demo@demo.local" },
	{ accountId: "acc-ann", displayName: "Ann Visser", email: "ann@demo.local" },
	{ accountId: "acc-bo", displayName: "Bo Jansen", email: "bo@demo.local" },
];

const PRIORITIES = ["Highest", "High", "Medium", "Low", "Lowest"];

// The scripted site's issue types; an epic sits a level above the rest.
const STORY = { id: "10001", name: "Story", level: 0 };
const TYPES = [
	STORY,
	{ id: "10002", name: "Task", level: 0 },
	{ id: "10003", name: "Bug", level: 0 },
	{ id: "10000", name: "Epic", level: 1 },
];

const COMPONENTS = [
	{ id: "c-parser", name: "Parser" },
	{ id: "c-playground", name: "Playground" },
	{ id: "c-docs", name: "Docs" },
];

const LABELS = ["map", "measure", "search", "ux"];

const SPRINT_FIELD = "customfield_10020";

const BASE = "https://demo.local/browse";
const HOUR = 3_600_000;

const toSummary = ({
	comments: _comments,
	transitions: _transitions,
	createdAt: _created,
	updatedAt: _updated,
	...summary
}: JiraIssueDetail): JiraIssueSummary => summary;

// Tickets of the dev Jira: the same shape the Jira connector reads, held in
// memory, so the panels can be tried and smoke-tested without a site.
export const createScriptedJira = (now: () => number = Date.now) => {
	const startedAt = now();
	let nextCommentId = 10;

	const ticket = (
		number: number,
		fields: Pick<JiraIssueDetail, "title" | "issueType" | "state"> &
			Partial<JiraIssueDetail>,
	): [string, JiraIssueDetail] => {
		const key = `APP-${number}`;
		const category =
			WORKFLOW.find(({ toStatus }) => toStatus === fields.state)?.toCategory ??
			"todo";
		return [
			key,
			{
				key,
				description: "",
				stateCategory: category,
				assignee: null,
				assigneeAccountId: null,
				labels: [],
				url: `${BASE}/${key}`,
				sprint: "Sprint 12",
				priority: "Medium",
				reporter: "Ann Visser",
				author: "Ann Visser",
				comments: [],
				transitions: [],
				createdAt: startedAt - 48 * HOUR,
				updatedAt: startedAt - 6 * HOUR,
				...fields,
			},
		];
	};

	const tickets = new Map<string, JiraIssueDetail>([
		ticket(101, {
			title: "Support case-insensitive search",
			issueType: "Story",
			state: "In Progress",
			assignee: "demo-user",
			assigneeAccountId: "acc-demo",
			priority: "High",
			labels: ["search"],
			description:
				"Line search in `src/lib/search.ts` should match regardless of letter case.\n\n**Done when**\n\n- ranking puts exact matches first\n- an empty query returns nothing",
			comments: [
				{
					id: "jc-1",
					author: "Ann Visser",
					body: "Let's make sure empty queries still behave predictably.",
					createdAt: startedAt - 7_200_000,
				},
			],
		}),
		ticket(102, {
			title: "Handle empty config lines",
			issueType: "Bug",
			state: "To Do",
			priority: "High",
			description: "Parsing `config.toml` fails on a blank line.",
		}),
		ticket(103, {
			title: "Document pipeline steps",
			issueType: "Task",
			state: "To Do",
			assignee: "Ann Visser",
			assigneeAccountId: "acc-ann",
			priority: "Low",
			sprint: "Sprint 13",
		}),
		ticket(104, {
			title: "Update default accent colour",
			issueType: "Task",
			state: "Done",
			assignee: "demo-user",
			assigneeAccountId: "acc-demo",
			description: "Switch the placeholder accent from rebeccapurple to teal.",
		}),
		ticket(105, {
			title: "Parser playground v2",
			issueType: "Epic",
			state: "In Progress",
			assignee: "Bo Jansen",
			assigneeAccountId: "acc-bo",
			sprint: null,
			description: "Everything for the second playground release.",
		}),
		ticket(106, {
			title: "Tiles flicker when zooming in on the overview map",
			issueType: "Bug",
			state: "In Review",
			assignee: "Bo Jansen",
			assigneeAccountId: "acc-bo",
			priority: "Highest",
			labels: ["map"],
		}),
		ticket(107, {
			title: "Cache the parsed blocks between runs",
			issueType: "Story",
			state: "To Do",
			sprint: "Sprint 13",
		}),
		ticket(108, {
			title: "Release notes for 0.2",
			issueType: "Task",
			state: "Done",
			assignee: "Ann Visser",
			assigneeAccountId: "acc-ann",
		}),
	]);

	const find = (key: string): JiraIssueDetail => {
		const found = tickets.get(key.toUpperCase());
		if (found === undefined) {
			throw new ConnectorError("not-found", `Ticket ${key} not found`);
		}
		return found;
	};

	// The ticket as Jira reads it now: the moves its status allows are the
	// other statuses of the workflow.
	const read = (found: JiraIssueDetail): JiraIssueDetail => ({
		...found,
		transitions: WORKFLOW.filter(
			({ toStatus }) => toStatus !== found.state,
		).map((move) => ({
			id: `t-${move.toStatus}`,
			name: move.toStatus,
			...move,
		})),
	});

	const moveTo = (
		found: JiraIssueDetail,
		move: (typeof WORKFLOW)[number],
	): JiraIssueDetail => {
		found.state = move.toStatus;
		found.stateCategory = move.toCategory;
		found.updatedAt = now();
		return read(found);
	};

	const typeOf = (values: CreateFieldValues) => {
		const wanted = values["issuetype"];
		if (wanted === undefined) return STORY;
		const found = TYPES.find(({ id }) => id === wanted);
		if (found === undefined) {
			throw new ConnectorError("not-found", `No issue type ${String(wanted)}`);
		}
		return found;
	};

	// A row of the form, optional unless said.
	const row = (
		field: Pick<CreateField, "id" | "name" | "kind"> & Partial<CreateField>,
	): CreateField => ({
		required: false,
		options: [],
		rereads: false,
		remembered: false,
		placement: "row",
		...field,
	});

	// What Jira's create metadata would give the form: the project and type,
	// then priority, a component every ticket needs, and below the epic
	// level a parent and a sprint. A bug also needs its affected version,
	// a kind the form cannot ask for.
	const createFields = (values: CreateFieldValues): CreateField[] => {
		const type = typeOf(values);
		return [
			row({
				id: "project",
				name: "Jira project",
				required: true,
				kind: "choice",
				options: [{ id: "APP", name: "APP · App" }],
				value: "APP",
				rereads: true,
				remembered: true,
				placement: "chip",
			}),
			row({
				id: "issuetype",
				name: "Type",
				required: true,
				kind: "choice",
				options: TYPES.map(({ id, name }) => ({ id, name })),
				value: type.id,
				rereads: true,
				remembered: true,
			}),
			row({
				id: "priority",
				name: "Priority",
				kind: "choice",
				options: PRIORITIES.map((name) => ({ id: name, name })),
				value: "Medium",
			}),
			...(type.level === 0
				? [
						row({
							id: "parent",
							name: "Parent",
							kind: "choice",
							options: [...tickets.values()]
								.filter(({ issueType }) => issueType === "Epic")
								.map(({ key, title }) => ({
									id: key,
									name: `${key} ${title}`,
								})),
							remembered: true,
						}),
						row({
							id: SPRINT_FIELD,
							name: "Sprint",
							kind: "choice",
							options: [
								{ id: "", name: "Backlog" },
								{ id: "13", name: "Sprint 13 (active)" },
							],
							value: "",
							remembered: true,
						}),
					]
				: []),
			row({
				id: "components",
				name: "Component",
				required: true,
				kind: "choices",
				options: COMPONENTS,
			}),
			...(type.name === "Bug"
				? [
						row({
							id: "versions",
							name: "Affects version",
							required: true,
							kind: "unsupported",
						}),
					]
				: []),
		];
	};

	const handlers: Handlers<JiraProtocol> = {
		"issues.createFields": ({ values }) => ({
			visibility: "private",
			labels: LABELS,
			assignees: USERS.map(({ accountId, displayName }) => ({
				id: accountId,
				name: displayName,
			})),
			fields: createFields(values),
		}),
		"issues.create": ({ title, body, labels, assignee, fields: values }) => {
			const missing = createFields(values).filter(
				({ id, required }) => required && (values[id] ?? "") === "",
			);
			if (missing.length > 0) {
				throw new ConnectorError(
					"error",
					`Jira needs ${missing.map(({ name }) => name).join(", ")}`,
				);
			}
			const number =
				Math.max(...[...tickets.keys()].map((key) => Number(key.slice(4)))) + 1;
			const user = USERS.find((one) => one.accountId === assignee);
			const sprint = values[SPRINT_FIELD];
			const [key, created] = ticket(number, {
				title,
				description: body,
				issueType: typeOf(values).name,
				state: "To Do",
				priority:
					typeof values["priority"] === "string"
						? values["priority"]
						: "Medium",
				sprint: sprint === "13" ? "Sprint 13" : null,
				labels: [...labels],
				assignee: user?.displayName ?? null,
				assigneeAccountId: user?.accountId ?? null,
				reporter: "demo-user",
				author: "demo-user",
				createdAt: now(),
				updatedAt: now(),
			});
			tickets.set(key, created);
			return { issue: toSummary(created) };
		},
		"issues.search": ({ query }) => ({
			issues: [...tickets.values()]
				.filter(
					(item) =>
						item.stateCategory !== "done" &&
						matchesWords(query, item.title, item.description),
				)
				.sort((a, b) => b.createdAt - a.createdAt)
				.slice(0, 10)
				.map(toSummary),
		}),
		"issues.resolveId": ({ input, prefix }) => {
			const trimmed = input.trim();
			if (trimmed === "") {
				throw new ConnectorError("not-found", "Enter a ticket key or number");
			}
			return {
				key: /^\d+$/.test(trimmed)
					? `${prefix === "" ? "APP-" : prefix}${trimmed}`
					: trimmed.toUpperCase(),
			};
		},
		"issues.get": ({ key }) => ({ issue: read(find(key)) }),
		"issues.changed": ({ since, limit }) => ({
			issues: changedSince(tickets.values(), since, limit).map(read),
		}),
		// The scripted site has one project, so every scope selects all.
		"jira.listIssues": () => ({
			issues: [...tickets.values()].map(toSummary),
		}),
		"issues.comment": ({ key, body }) => {
			const found = find(key);
			const comment = {
				id: `jc-${nextCommentId++}`,
				author: "demo-user",
				body,
				createdAt: now(),
			};
			found.comments = [...found.comments, comment];
			found.updatedAt = comment.createdAt;
			return { comment };
		},
		"issues.move": ({ key, to }) => {
			const found = find(key);
			const move = WORKFLOW.find(
				({ toStatus }) => toStatus.toLowerCase() === to.trim().toLowerCase(),
			);
			if (move === undefined) {
				throw new ConnectorError(
					"error",
					`${key} cannot move to ${to}: it can move to ${WORKFLOW.map(({ toStatus }) => toStatus).join(", ")}`,
				);
			}
			return { issue: toSummary(moveTo(found, move)) };
		},
		// The scripted site has one project; a scope that names any selects
		// all its tickets.
		"issues.scope": ({ project }) => ({
			choices: { projectKeys: [{ value: "APP", label: "App" }] },
			open: Object.values(project).some((answer) => answer.trim() !== "")
				? [...tickets.values()].filter(
						({ stateCategory }) => stateCategory !== "done",
					).length
				: null,
		}),
		// The signed-in user is demo-user.
		"issues.assigned": () => ({
			issues: [...tickets.values()]
				.filter(
					(item) =>
						item.assignee === "demo-user" && item.stateCategory !== "done",
				)
				.sort((a, b) => b.createdAt - a.createdAt)
				.slice(0, 50)
				.map(toSummary),
		}),
		"jira.transition": ({ key, transitionId }) => {
			const move = WORKFLOW.find(
				({ toStatus }) => `t-${toStatus}` === transitionId,
			);
			if (move === undefined) {
				throw new ConnectorError("error", `No move ${transitionId}`);
			}
			return { issue: moveTo(find(key), move) };
		},
		"jira.assign": ({ key, accountId }) => {
			const found = find(key);
			const user = USERS.find((one) => one.accountId === accountId);
			found.assignee = user?.displayName ?? null;
			found.assigneeAccountId = user?.accountId ?? null;
			found.updatedAt = now();
			return { issue: read(found) };
		},
		"jira.edit": ({ key, title, priority }) => {
			const found = find(key);
			if (title !== undefined) found.title = title;
			if (priority !== undefined) found.priority = priority;
			found.updatedAt = now();
			return { issue: read(found) };
		},
		"jira.priorities": ({ key }) => {
			find(key);
			return { priorities: PRIORITIES };
		},
		"jira.searchUsers": ({ query }) => ({
			users: USERS.filter(({ displayName }) =>
				displayName.toLowerCase().includes(query.trim().toLowerCase()),
			),
		}),
		"jira.listProjects": () => ({ projects: [{ key: "APP", name: "App" }] }),
	};

	return handlers;
};
