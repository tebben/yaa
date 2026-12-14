// Enter in a one-line field leaves it, which saves it.
export const leaveOnEnter = (event: KeyboardEvent) => {
	if (event.key === "Enter" && event.currentTarget instanceof HTMLElement)
		event.currentTarget.blur();
};
