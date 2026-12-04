// Whether focus is still on `before`, or on nothing, as when the form that had
// it went. Work that gives focus back once it is done asks this first: focus
// the user moved elsewhere while it ran stays there.
export const focusStayed = (before: Element | null) => {
	const now = document.activeElement;
	return now === before || now === null || now === document.body;
};
