import type { DoctorGroup, DoctorItem } from "@yaa/contracts/doctor";
import type { IconSource } from "@yaa/ui";
import { optionalLook, stateLooks } from "./state-looks.ts";

export const groupTitles: Record<DoctorGroup, string> = {
	tools: "Tools",
	agents: "Agents",
	connectors: "Connectors",
	app: "App",
};

// An item as the dialog shows it. An optional one is an agent or a connector
// that is not installed while another of its group is ready: yaa works
// without it, so it is one quiet line.
export type DoctorRowView = {
	item: DoctorItem;
	optional: boolean;
	label: string;
	icon: IconSource;
	tone: string;
};

const viewOf = (item: DoctorItem, optional: boolean): DoctorRowView => {
	const { label, icon, tone } = optional
		? optionalLook
		: stateLooks[item.state];
	return { item, optional, label, icon, tone };
};

const order: readonly DoctorGroup[] = ["tools", "agents", "connectors", "app"];

// What needs a step first, then what is ready, then what is optional.
const rank = ({ item, optional }: DoctorRowView) =>
	optional ? 2 : item.state === "ok" ? 1 : 0;

// The items under their groups, in the order the doctor shows them; a group
// with none is left out.
export const doctorGroups = (
	items: readonly DoctorItem[],
): { group: DoctorGroup; rows: DoctorRowView[] }[] =>
	order
		.map((group) => {
			const listed = items.filter((item) => item.group === group);
			const anyReady = listed.some(({ state }) => state === "ok");
			const rows = listed.map((item) =>
				viewOf(
					item,
					anyReady &&
						item.state === "missing" &&
						(group === "agents" || group === "connectors"),
				),
			);
			// A stable sort keeps the plugins' order within a rank.
			return { group, rows: rows.sort((a, b) => rank(a) - rank(b)) };
		})
		.filter(({ rows }) => rows.length > 0);

const plural = (count: number, one: string, many: string) =>
	`${count} ${count === 1 ? one : many}`;

// One line for the dialog's head: whether yaa can work, then what is left.
export const doctorSummary = (items: readonly DoctorItem[]): string => {
	if (items.length === 0) return "";
	const rows = doctorGroups(items).flatMap(({ rows: listed }) => listed);
	const git = items.find(({ id }) => id === "git");
	const agents = items.filter(
		({ group, state }) => group === "agents" && state === "ok",
	);
	const steps = rows.filter(
		({ item, optional }) => !optional && item.state !== "ok",
	).length;
	const head =
		git?.state !== "ok"
			? "yaa needs git first"
			: agents.length === 0
				? "No agent is ready yet"
				: `Ready to use with ${agents.map(({ title }) => title).join(", ")}`;
	return steps === 0
		? head
		: `${head} · ${plural(steps, "item needs a step", "items need a step")}`;
};

// A message's text and its `code` spans, which the dialog sets in mono.
export const messageParts = (text: string): { text: string; code: boolean }[] =>
	text
		.split("`")
		.map((part, index) => ({ text: part, code: index % 2 === 1 }))
		.filter(({ text: part }) => part !== "");
