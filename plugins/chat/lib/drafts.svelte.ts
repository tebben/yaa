import {
	type PromptAttachment,
	promptAttachment,
} from "@yaa/contracts/agent-events";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { onDestroy } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import type { Draft } from "./prompt-chips.ts";

export const EMPTY_DRAFT: Draft = { text: "", attachments: [] };
const SAVE_DELAY_MS = 200;

// Drafts are stored as two records by chat: their texts, written as they are
// typed, and their attachments, written only when those change.
const entriesOf = (value: unknown): [string, unknown][] =>
	typeof value === "object" && value !== null && !Array.isArray(value)
		? Object.entries(value)
		: [];

const parseDrafts = (texts: unknown, attachments: unknown) => {
	const drafts = new Map<string, Draft>();
	for (const [id, text] of entriesOf(texts)) {
		if (typeof text === "string") drafts.set(id, { text, attachments: [] });
	}
	for (const [id, list] of entriesOf(attachments)) {
		if (!Array.isArray(list)) continue;
		const parsed: PromptAttachment[] = [];
		for (const item of list) {
			const one = promptAttachment.safeParse(item);
			if (one.success) parsed.push(one.data);
		}
		if (parsed.length === 0) continue;
		drafts.set(id, { text: drafts.get(id)?.text ?? "", attachments: parsed });
	}
	return drafts;
};

const sameItems = <T>(a: readonly T[] | undefined, b: readonly T[]) =>
	a !== undefined &&
	a.length === b.length &&
	a.every((item, at) => item === b[at]);

// The prompt being written in each chat, stored as it changes. Call while the
// component sets up.
export const createDrafts = (
	panel: PanelContext,
	failed: (reason: unknown) => void,
	// A chat's stored draft, read after the chat was shown.
	restored: (id: string) => void,
) => {
	const drafts = new SvelteMap<string, Draft>();
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	// The attachments last stored, by chat. Typing keeps a draft's
	// attachments the same, so only a change to them stores their images
	// again.
	let storedAttachments = new Map<string, readonly PromptAttachment[]>();
	const saveNow = () => {
		clearTimeout(saveTimer);
		saveTimer = undefined;
		const texts: Record<string, string> = {};
		const attachments = new Map<string, readonly PromptAttachment[]>();
		for (const [id, value] of drafts) {
			if (value.text !== "") texts[id] = value.text;
			if (value.attachments.length > 0) attachments.set(id, value.attachments);
		}
		panel.storage
			.set("drafts", Object.keys(texts).length === 0 ? undefined : texts)
			.catch(failed);
		const same =
			attachments.size === storedAttachments.size &&
			[...attachments].every(([id, value]) =>
				sameItems(storedAttachments.get(id), value),
			);
		if (same) return;
		storedAttachments = attachments;
		panel.storage
			.set(
				"draftAttachments",
				attachments.size === 0 ? undefined : Object.fromEntries(attachments),
			)
			.catch(failed);
	};
	void Promise.all([
		panel.storage.get("drafts"),
		panel.storage.get("draftAttachments"),
	]).then(([texts, attachments]) => {
		const parsed = parseDrafts(texts, attachments);
		storedAttachments = new Map(
			[...parsed].map(([id, { attachments }]) => [id, attachments]),
		);
		for (const [id, draft] of parsed) {
			if (drafts.has(id)) continue;
			drafts.set(id, draft);
			restored(id);
		}
	}, failed);
	onDestroy(() => {
		if (saveTimer !== undefined) saveNow();
	});

	return {
		get: (id: string) => drafts.get(id) ?? EMPTY_DRAFT,
		// Keeps the chat's draft, stored a moment later.
		set(id: string, draft: Draft) {
			if (draft.text === "" && draft.attachments.length === 0) {
				drafts.delete(id);
			} else drafts.set(id, draft);
			clearTimeout(saveTimer);
			saveTimer = setTimeout(saveNow, SAVE_DELAY_MS);
		},
		// Takes the chat's draft out, stored at once, as when it is sent.
		take(id: string) {
			drafts.delete(id);
			saveNow();
		},
	};
};
