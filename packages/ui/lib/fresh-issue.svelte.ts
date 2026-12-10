import type { Disposable } from "@yaa/contracts/protocol";

// How long a row New issue just created stays tinted.
const FRESH_MS = 3000;

type CreatedIssues = {
	watchCreated(listener: (issue: { key: string }) => void): Disposable;
};

// The key of the issue New issue created last, for a few seconds, so an issue
// list can tint its new row (docs/spec/04-connectors.md, New issue).
export const createFreshIssue = (newIssue: CreatedIssues) => {
	let key = $state<string>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	newIssue.watchCreated((created) => {
		clearTimeout(timer);
		key = created.key;
		timer = setTimeout(() => {
			key = undefined;
		}, FRESH_MS);
	});
	return {
		get key() {
			return key;
		},
	};
};
