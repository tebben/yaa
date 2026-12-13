import type { JiraIssueSummary, JiraScope } from "@yaa/contracts/jira";

// What the overview's Jira panel does with the tickets its scope selects: the
// panel reads them once and filters and groups them itself
// (docs/decisions/0091-jira-panels.md).

type Category = NonNullable<JiraIssueSummary["stateCategory"]>;

// What narrows the tickets: words of text, and the assignee, type or sprint
// clicked on a ticket. `unassigned` stands for tickets nobody has.
export type TicketFilter = {
	query: string;
	assignee?: string | undefined;
	issueType?: string | undefined;
	sprint?: string | undefined;
};

export type Facet = "assignee" | "issueType" | "sprint";

export const UNASSIGNED = "Unassigned";

type Filtered = Pick<
	JiraIssueSummary,
	"key" | "title" | "labels" | "assignee" | "issueType" | "sprint"
>;

// Whether every word typed is in the ticket's key, title, labels, assignee,
// type or sprint, ignoring case, and the clicked assignee, type and sprint
// are its.
export const matchesTicket = (
	ticket: Filtered,
	{ query, assignee, issueType, sprint }: TicketFilter,
): boolean => {
	if (assignee !== undefined && (ticket.assignee ?? UNASSIGNED) !== assignee) {
		return false;
	}
	if (issueType !== undefined && ticket.issueType !== issueType) return false;
	if (sprint !== undefined && ticket.sprint !== sprint) return false;
	const haystack = [
		ticket.key,
		ticket.title,
		...ticket.labels,
		ticket.assignee ?? "",
		ticket.issueType,
		ticket.sprint ?? "",
	]
		.join("\n")
		.toLowerCase();
	return query
		.toLowerCase()
		.split(/\s+/)
		.every((word) => haystack.includes(word));
};

export type StatusGroup = {
	name: string;
	category: Category;
	tickets: JiraIssueSummary[];
};

const RANK: Record<Category, number> = {
	todo: 0,
	"in-progress": 1,
	done: 2,
};

// The tickets by status, in the order of the status categories (to do, in
// progress, done) and by name inside one; a Jira board's own columns are
// not read.
export const groupByStatus = (
	tickets: readonly JiraIssueSummary[],
): StatusGroup[] => {
	const groups = new Map<string, StatusGroup>();
	for (const ticket of tickets) {
		const group = groups.get(ticket.state);
		if (group === undefined) {
			groups.set(ticket.state, {
				name: ticket.state,
				category: ticket.stateCategory ?? "todo",
				tickets: [ticket],
			});
		} else {
			group.tickets.push(ticket);
		}
	}
	return [...groups.values()].sort(
		(a, b) =>
			RANK[a.category] - RANK[b.category] || a.name.localeCompare(b.name),
	);
};

// Whether a status is left out: one the user switched off, or, until they
// chose, any of the done category, which would crowd out the work in hand.
export const isHidden = (
	{ name, category }: Pick<StatusGroup, "name" | "category">,
	hidden: ReadonlySet<string> | undefined,
): boolean => (hidden === undefined ? category === "done" : hidden.has(name));

// The statuses, as the set of those switched off, with `status` flipped.
export const toggleStatus = (
	groups: readonly StatusGroup[],
	hidden: ReadonlySet<string> | undefined,
	status: string,
): Set<string> => {
	const next = new Set(
		groups.filter((group) => isHidden(group, hidden)).map(({ name }) => name),
	);
	if (!next.delete(status)) next.add(status);
	return next;
};

// The people the project's tickets are given to, by name, with Unassigned
// last when some ticket has nobody: those of the scope, not the site's.
export const assignees = (tickets: readonly JiraIssueSummary[]): string[] => {
	const names = [
		...new Set(tickets.flatMap(({ assignee }) => (assignee ? [assignee] : []))),
	].sort((a, b) => a.localeCompare(b));
	return tickets.some(({ assignee }) => !assignee)
		? [...names, UNASSIGNED]
		: names;
};

const list = (text: unknown): string[] =>
	typeof text === "string"
		? text
				.split(/[\s,;]+/)
				.map((part) => part.trim())
				.filter(Boolean)
		: [];

const text = (value: unknown): string | undefined =>
	typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;

// The scope a project's answers to the fields the connector's manifest asks
// of each project make, by the field's key.
export const scopeFrom = (answer: (key: string) => unknown): JiraScope => {
	const parent = text(answer("parent"));
	const jql = text(answer("jql"));
	return {
		projectKeys: list(answer("projectKeys")),
		...(parent === undefined ? {} : { parent }),
		...(jql === undefined ? {} : { jql }),
	};
};

// The same from a project's connector choices, which keep the answers under
// the connector's id.
export const scopeOf = (
	config: Readonly<Record<string, unknown>>,
	connector: string,
): JiraScope => scopeFrom((key) => config[`${connector}.${key}`]);

// Whether the scope selects anything at all: Jira refuses a query without a
// condition.
export const isScoped = ({ projectKeys, parent, jql }: JiraScope): boolean =>
	projectKeys.length > 0 || parent !== undefined || jql !== undefined;
