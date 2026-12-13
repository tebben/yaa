import type { WorkflowTrigger } from "@yaa/contracts/workflow";

type TimeTrigger = Extract<WorkflowTrigger, { type: "schedule" | "interval" }>;

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const MINUTE_MS = 60_000;

// How late a schedule may still fire: past this, a time missed while yaa
// was closed is skipped unless the trigger catches up.
export const SCHEDULE_GRACE_MS = 5 * MINUTE_MS;

// The first time after `since` that the trigger fires, in local time
// (docs/spec/10-workflows.md, Triggers).
export const nextFire = (trigger: TimeTrigger, since: number): number => {
	if (trigger.type === "interval") return since + trigger.minutes * MINUTE_MS;
	const [hours = 0, minutes = 0] = trigger.at.split(":").map(Number);
	for (let offset = 0; offset <= 7; offset += 1) {
		const day = new Date(since);
		day.setDate(day.getDate() + offset);
		day.setHours(hours, minutes, 0, 0);
		const weekday = DAYS[day.getDay()];
		const allowed =
			trigger.days === undefined ||
			(weekday !== undefined && trigger.days.includes(weekday));
		if (allowed && day.getTime() > since) return day.getTime();
	}
	// Unreachable: some day of the next week is allowed.
	throw new Error("The schedule has no day");
};

// What a time trigger does now, last fired (or armed) at `since`: fire,
// skip a time missed while yaa was closed, or wait.
export const scheduleDue = (
	trigger: TimeTrigger,
	since: number,
	now: number,
): "fire" | "missed" | "wait" => {
	const next = nextFire(trigger, since);
	if (next > now) return "wait";
	if (
		trigger.type === "schedule" &&
		!trigger.catchUp &&
		now - next > SCHEDULE_GRACE_MS
	) {
		return "missed";
	}
	return "fire";
};
