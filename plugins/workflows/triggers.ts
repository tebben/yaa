import {
	type AppEvent,
	type AppEventType,
	appEventType,
	type TriggerOutcome,
} from "@yaa/contracts/app-events";
import type {
	Condition,
	WorkflowCatalog,
	WorkflowTrigger,
} from "@yaa/contracts/workflow";
import type { TriggerEntry } from "@yaa/contracts/workflow-run";

// How triggers, events and their outcomes read on the Triggers page and a
// workflow's page (docs/spec/10-workflows.md, Triggers). Pure, so it is
// tested without Svelte.

const DAY_NAMES: Record<string, string> = {
	mon: "Mon",
	tue: "Tue",
	wed: "Wed",
	thu: "Thu",
	fri: "Fri",
	sat: "Sat",
	sun: "Sun",
};

const EVENT_NAMES: Record<AppEventType, string> = {
	"worktree.created": "a worktree is made",
	"change.opened": "a change request opens",
	"checks.finished": "a change request's checks finish",
	"issue.assigned": "an issue is assigned to you",
	"kb.document.ingested": "a document is added to the knowledge base",
	"kb.source.synced": "a knowledge source syncs",
	"message.received": "a bot hears a message",
};

// An event as a trigger names it: core's in words, a plugin's by the title
// its plugin gives it, such as "a greeting is sent".
const eventTitle = (name: string, catalog: WorkflowCatalog) => {
	const core = appEventType.safeParse(name);
	if (core.success) return EVENT_NAMES[core.data];
	return catalog.events.find((event) => event.name === name)?.title ?? name;
};

const conditionText = (condition: Condition): string => {
	if ("all" in condition) return condition.all.map(conditionText).join(" and ");
	if ("any" in condition) return condition.any.map(conditionText).join(" or ");
	if ("not" in condition) return `not (${conditionText(condition.not)})`;
	const path = condition.path.replace(/^event\./, "");
	if (!("value" in condition)) {
		return `${path} is ${condition.op === "truthy" ? "set" : "not set"}`;
	}
	return `${path} ${condition.op} ${String(condition.value)}`;
};

// A trigger in words: "Mon, Fri at 09:30", "Every 2 h", "When a worktree
// is made, if issue is set".
export const describeTrigger = (
	trigger: WorkflowTrigger,
	catalog: WorkflowCatalog,
): string => {
	switch (trigger.type) {
		case "schedule": {
			const days =
				trigger.days === undefined
					? "Every day"
					: trigger.days.map((day) => DAY_NAMES[day] ?? day).join(", ");
			return `${days} at ${trigger.at}${trigger.catchUp ? ", catching up" : ""}`;
		}
		case "interval":
			return trigger.minutes % 60 === 0
				? `Every ${trigger.minutes / 60} h`
				: `Every ${trigger.minutes} min`;
		case "event":
			return `When ${eventTitle(trigger.event, catalog)}${trigger.when === undefined ? "" : `, if ${conditionText(trigger.when)}`}`;
	}
};

// Where a trigger entry stands, as its row says it.
export const armState = (
	entry: TriggerEntry,
): { label: string; tone: "on" | "off" | "warn" } => {
	if (entry.armed) return { label: "Armed", tone: "on" };
	if (entry.disarmedByChange) {
		return { label: "File changed: arm it again", tone: "warn" };
	}
	if (entry.blocked !== null) return { label: entry.blocked, tone: "warn" };
	return { label: "Not armed", tone: "off" };
};

// What an event was about, such as "fix-cache from #12" or "#14 opened".
export const eventLine = (event: AppEvent): string => {
	switch (event.type) {
		case "worktree.created":
			return event.issue === null
				? event.branch
				: `${event.branch} from ${event.issue.key}`;
		case "change.opened":
			return `#${event.number} ${event.title}`;
		case "checks.finished":
			return `#${event.number} ${event.passed ? "passed" : "failed"}`;
		case "issue.assigned":
			return `${event.issue.key} ${event.issue.title}`;
		case "kb.document.ingested":
			return event.title;
		case "kb.source.synced":
			return `${event.queued} new in ${event.space}`;
		case "message.received":
			return `${event.author}: ${event.text.split("\n")[0]?.slice(0, 80) ?? ""}`;
		case "plugin":
			return event.name;
	}
};

// What a trigger did with the event.
export const outcomeLine = (outcome: TriggerOutcome): string =>
	outcome.skipped === null
		? `Started ${outcome.name}`
		: `${outcome.name} skipped: ${outcome.skipped}`;

// When a schedule fires next, such as "Mon 09:30".
export const fireTime = (time: number): string =>
	new Date(time).toLocaleString(undefined, {
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
