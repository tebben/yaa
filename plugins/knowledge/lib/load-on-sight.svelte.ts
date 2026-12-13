import type { Attachment } from "svelte/attachments";

// Runs `load` whenever the element comes into view, such as a line at the end
// of a list that reads its next part.
export const loadOnSight =
	(load: () => unknown): Attachment<HTMLElement> =>
	(element) => {
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) load();
		});
		observer.observe(element);
		return () => observer.disconnect();
	};
