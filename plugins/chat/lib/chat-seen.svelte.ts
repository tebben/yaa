import type { PanelContext } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";

// Tells core which chat the user is looking at: the one the panel shows,
// while the panel is on screen and the window is in front. Core reads a reply
// that waits for it, and leaves none for a turn that ends meanwhile. Call
// while the component sets up.
export const createChatSeen = (
	panel: PanelContext,
	chat: () => string | undefined,
	failed: (reason: unknown) => void,
) => {
	let onScreen = $state(false);
	let windowInFront = $state(document.hasFocus());
	const seen = $derived(onScreen && windowInFront ? chat() : undefined);

	$effect(() => {
		const id = seen;
		if (id === undefined) return;
		panel.agents.view(id, true).catch(failed);
		return () => {
			panel.agents.view(id, false).catch(failed);
		};
	});

	$effect(() => {
		const front = () => {
			windowInFront = true;
		};
		const back = () => {
			windowInFront = false;
		};
		window.addEventListener("focus", front);
		window.addEventListener("blur", back);
		return () => {
			window.removeEventListener("focus", front);
			window.removeEventListener("blur", back);
		};
	});

	// On the panel's content: whether any of it shows.
	return ((element) => {
		const observer = new IntersectionObserver(([entry]) => {
			onScreen = entry?.isIntersecting === true;
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			onScreen = false;
		};
	}) satisfies Attachment<HTMLElement>;
};
