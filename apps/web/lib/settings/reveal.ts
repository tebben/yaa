// Brings the row marked `data-reveal="<target>"` into view and focus, once
// it is in `root`: a page's rows can come after its data. Stops looking
// when the attachment goes.
export const revealIn = (
	root: HTMLElement,
	target: string,
	done: () => void,
): (() => void) => {
	const find = () =>
		root.querySelector<HTMLElement>(`[data-reveal="${CSS.escape(target)}"]`);
	const show = (row: HTMLElement) => {
		row.scrollIntoView({ block: "center" });
		// A field before a button, such as a picker's text before its chips.
		(
			row.querySelector<HTMLElement>("input, textarea") ??
			row.querySelector<HTMLElement>("button, [tabindex]")
		)?.focus({ preventScroll: true, focusVisible: true });
		done();
	};
	const found = find();
	if (found !== null) {
		show(found);
		return () => undefined;
	}
	const observer = new MutationObserver(() => {
		const row = find();
		if (row === null) return;
		observer.disconnect();
		show(row);
	});
	observer.observe(root, { childList: true, subtree: true });
	return () => observer.disconnect();
};
