// Files dragged from the system onto an element: whether some are over it
// now, and how many, and the handlers that take them when dropped.
export const createDropZone = (onfiles: (files: File[]) => void) => {
	let dragging = $state(false);
	let count = $state(0);
	return {
		get dragging() {
			return dragging;
		},
		// How many files are dragged; their names come only with the drop.
		get count() {
			return count;
		},
		ondragover(event: DragEvent) {
			if (!event.dataTransfer?.types.includes("Files")) return;
			event.preventDefault();
			dragging = true;
			count = [...event.dataTransfer.items].filter(
				(item) => item.kind === "file",
			).length;
		},
		ondragleave(event: DragEvent) {
			const to = event.relatedTarget;
			const here = event.currentTarget;
			if (!(to instanceof Node && here instanceof Node && here.contains(to)))
				dragging = false;
		},
		ondrop(event: DragEvent) {
			event.preventDefault();
			dragging = false;
			onfiles([...(event.dataTransfer?.files ?? [])]);
		},
	};
};
