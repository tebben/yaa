import type { Annotation } from "@yaa/contracts/annotations";
import type { ReviewView } from "@yaa/contracts/review";
import { reviewReport } from "@yaa/contracts/review-report";
import type { PanelContext } from "@yaa/plugin-api/ui";

// The worktree's review report as Markdown, watched only while its tab is
// shown so opening other files costs nothing. Call while the component sets up.
export const createReviewReport = (
	panel: PanelContext,
	active: () => boolean,
	fail: (reason: unknown) => void,
) => {
	let review = $state.raw<ReviewView | null | undefined>(undefined);
	let annotations = $state.raw<readonly Annotation[]>([]);

	$effect(() => {
		if (!active()) return;
		const stopReview = panel.review.watch((next) => {
			review = next;
		}, fail);
		const stopAnnotations = panel.annotations.watch((next) => {
			annotations = next;
		}, fail);
		return () => {
			stopReview.dispose();
			stopAnnotations.dispose();
		};
	});

	const text = $derived(
		review == null ? undefined : reviewReport(review, annotations),
	);

	return {
		get text() {
			return text;
		},
		get loaded() {
			return review !== undefined;
		},
	};
};
