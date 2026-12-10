import type { Annotation } from "@yaa/contracts/annotations";
import type {
	PublishPlan,
	PublishVerdict,
	ReviewView,
} from "@yaa/contracts/review";
import { publishBody } from "@yaa/contracts/review-report";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { SvelteSet } from "svelte/reactivity";

type PublishForm = {
	picked: SvelteSet<string>;
	verdict: PublishVerdict;
	body: string;
	// The body as the panel last drafted it from the plan: the body follows
	// the plan until the user changes it.
	drafted: string;
	plan: PublishPlan | undefined;
	posting: boolean;
	generating: boolean;
};

// Publishing, in place at the panel's foot: the findings to publish, the
// plan of where each lands, the verdict and the summary
// (docs/spec/14-review.md).
export const createPublishing = ({
	panel,
	run,
	review,
	all,
	fail,
	tell,
}: {
	panel: PanelContext;
	// Runs an action as the panel's busy one, showing what fails.
	run(task: () => Promise<unknown>): Promise<void>;
	review(): ReviewView | null | undefined;
	all(): readonly Annotation[];
	fail(reason: unknown): void;
	// Shows a line under the list: what went wrong, or what the host did
	// instead.
	tell(text: string, problem: boolean): void;
}) => {
	let form = $state<PublishForm>();
	// The open and dismissed-for-now ones, ticked where picked or suggested.
	const publishable = $derived(
		all().filter(
			(one) =>
				one.published === undefined &&
				one.author.kind !== "reviewer" &&
				(one.state === "open" ||
					one.state === "sent" ||
					one.state === "dismissed"),
		),
	);
	// Counts the plans asked for, so only the latest one's answer shows.
	let plans = 0;
	const replan = () => {
		const shown = form;
		if (shown === undefined) return;
		const asked = ++plans;
		panel.review.plan([...shown.picked]).then((plan) => {
			if (form !== shown || asked !== plans) return;
			shown.plan = plan;
			const summaryOnly = plan.summary.flatMap(
				({ id }) => all().find((one) => one.id === id) ?? [],
			);
			const current = review();
			if (current == null || shown.body !== shown.drafted) return;
			shown.body = publishBody(current, summaryOnly);
			shown.drafted = shown.body;
		}, fail);
	};

	return {
		get form() {
			return form;
		},
		get publishable() {
			return publishable;
		},
		open() {
			if (review()?.request == null) {
				tell("This branch has no change request to publish to", true);
				return;
			}
			form = {
				picked: new SvelteSet(
					publishable
						.filter((one) => one.pick !== "no" && one.state !== "dismissed")
						.map(({ id }) => id),
				),
				verdict: "comment",
				body: "",
				drafted: "",
				plan: undefined,
				posting: false,
				generating: false,
			};
			replan();
		},
		close() {
			form = undefined;
		},
		generateSummary() {
			const shown = form;
			if (shown === undefined || shown.generating) return;
			shown.generating = true;
			void run(async () => {
				try {
					shown.body = await panel.review.generateSummary([...shown.picked]);
				} finally {
					shown.generating = false;
				}
			});
		},
		pick(id: string) {
			const shown = form;
			if (shown === undefined) return;
			if (!publishable.some((one) => one.id === id)) return;
			if (!shown.picked.delete(id)) shown.picked.add(id);
			replan();
		},
		post() {
			const shown = form;
			if (shown === undefined || shown.posting) return;
			shown.posting = true;
			void run(async () => {
				try {
					const asked = review()?.own ? "comment" : shown.verdict;
					const { verdict } = await panel.review.publish(
						[...shown.picked],
						asked,
						shown.body,
					);
					form = undefined;
					if (verdict !== asked) {
						tell(
							"Posted as a comment: the host did not record the request for changes. It needs a tier that has it and the right to approve.",
							false,
						);
					}
				} finally {
					shown.posting = false;
				}
			});
		},
	};
};
