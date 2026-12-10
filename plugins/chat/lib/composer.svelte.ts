import {
	type PromptAttachment,
	promptAttachment,
} from "@yaa/contracts/agent-events";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import { editField, park, watchParked } from "@yaa/ui/focus";
import { onDestroy } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import type { Session } from "./sessions.svelte.ts";
import {
	ISSUE_MENTION,
	mentionQuery,
	mentionsIssue,
	suggestCommands,
	suggestFiles,
	withoutMention,
} from "./suggestions.ts";

// One line of the list that opens over the prompt: a command, a file or the
// worktree's issue.
export type Suggestion = { name: string; label: string; description: string };

export type Draft = { text: string; attachments: PromptAttachment[] };

const EMPTY: Draft = { text: "", attachments: [] };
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

// An image pasted into the prompt, as the prompt carries it.
const readImage = (file: File) =>
	new Promise<PromptAttachment>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			// A data URL: its data follows the first comma.
			const url = String(reader.result);
			resolve({
				type: "image",
				name: file.name,
				mimeType: file.type,
				data: url.slice(url.indexOf(",") + 1),
			});
		};
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});

type ComposerOptions = {
	panel: PanelContext;
	// The chat on screen.
	session(): Session | undefined;
	failed(reason: unknown): void;
	succeeded(): void;
};

// The prompt being written: a draft per chat, so each keeps its own, with
// the slash commands suggested for it and its keys. Call while the component
// sets up.
export const createComposer = ({
	panel,
	session,
	failed,
	succeeded,
}: ComposerOptions) => {
	const drafts = new SvelteMap<string, Draft>();
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	// The attachments last stored, by chat. Typing keeps a draft's
	// attachments the same array, so only a change to them stores their
	// images again.
	let storedAttachments = new Map<string, readonly PromptAttachment[]>();
	const saveDraftsNow = () => {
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
			[...attachments].every(
				([id, value]) => storedAttachments.get(id) === value,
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
	const scheduleSaveDrafts = () => {
		clearTimeout(saveTimer);
		saveTimer = setTimeout(saveDraftsNow, SAVE_DELAY_MS);
	};
	void Promise.all([
		panel.storage.get("drafts"),
		panel.storage.get("draftAttachments"),
	]).then(([texts, attachments]) => {
		const restored = parseDrafts(texts, attachments);
		storedAttachments = new Map(
			[...restored].map(([id, { attachments }]) => [id, attachments]),
		);
		for (const [id, draft] of restored) {
			if (!drafts.has(id)) drafts.set(id, draft);
		}
	}, failed);
	onDestroy(() => {
		if (saveTimer !== undefined) saveDraftsNow();
	});
	let input: HTMLTextAreaElement | undefined;
	// With the app's vim keys on, Enter leaves the prompt parked once it has
	// sent, so the keys after it act on the chat.
	let vim = false;
	panel.settings.watch((values) => {
		vim = values["keyboard.vim"] === true;
	});
	// The next input to mount takes focus.
	let wanted = false;
	let focused = $state(false);
	// Whether the prompt is parked: the suggestions show only while it is
	// being edited.
	let parked = $state(false);
	// The draft whose suggestions Escape dismissed.
	let dismissed = $state<string>();
	let selected = $state(0);

	const draft = $derived(drafts.get(session()?.id ?? "") ?? EMPTY);
	const hasDraft = $derived(
		draft.text.trim() !== "" || draft.attachments.length > 0,
	);
	const queued = $derived(session()?.transcript.queued ?? []);
	// The files of the worktree, read each time a mention is started.
	let files = $state.raw<readonly string[]>([]);
	let mentioning = false;
	const mention = $derived(mentionQuery(draft.text));
	// The issue the worktree was started from, which `@issue` attaches.
	const issue = $derived(panel.worktree.issue);
	const suggestions = $derived<readonly Suggestion[]>(
		parked || draft.text === dismissed
			? []
			: mention !== undefined
				? [
						...(issue !== undefined && mentionsIssue(mention)
							? [
									{
										name: ISSUE_MENTION,
										label: "@issue",
										description: `${issue.key} ${issue.title}`,
									},
								]
							: []),
						...suggestFiles(mention, files).map((path) => {
							const at = path.lastIndexOf("/");
							return {
								name: path,
								label: path.slice(at + 1),
								description: at < 0 ? "" : path.slice(0, at),
							};
						}),
					]
				: suggestCommands(draft.text, session()?.transcript.commands ?? []).map(
						({ name, description }) => ({
							name,
							label: `/${name}`,
							description,
						}),
					),
	);
	// The list can shrink under the selection.
	const current = $derived(Math.min(selected, suggestions.length - 1));

	const write = (id: string, change: Partial<Draft>) => {
		drafts.set(id, { ...(drafts.get(id) ?? EMPTY), ...change });
		scheduleSaveDrafts();
	};
	const setText = (text: string) => {
		const id = session()?.id;
		if (id === undefined) return;
		selected = 0;
		const starting = mentionQuery(text) !== undefined;
		if (starting && !mentioning) {
			panel.git.files().then((found) => {
				files = found.files;
			}, failed);
		}
		mentioning = starting;
		write(id, { text });
	};
	const attach = (attachments: readonly PromptAttachment[]) => {
		const id = session()?.id;
		if (id === undefined || attachments.length === 0) return;
		write(id, {
			attachments: [...(drafts.get(id) ?? EMPTY).attachments, ...attachments],
		});
	};

	const focus = () => {
		if (input === undefined) wanted = true;
		else editField(input);
	};

	const post = (id: string, sent: Draft) => {
		panel.agents
			.prompt(id, sent.text, sent.attachments)
			.then(succeeded)
			.catch((reason: unknown) => {
				write(id, sent);
				failed(reason);
			});
	};

	// Sends the draft, or while a turn runs queues it, to go out when the turn
	// ends. False when there was nothing to send.
	const send = () => {
		const shown = session();
		if (shown === undefined || !hasDraft) return false;
		const sent = draft;
		drafts.delete(shown.id);
		saveDraftsNow();
		post(shown.id, sent);
		return true;
	};
	const sendByKey = () => {
		if (send() && vim && input !== undefined) park(input);
	};

	// Sends a message into the turn that is running: the queued one at `index`,
	// or without one the draft or, with none written, the first of the queue.
	const steer = (index?: number) => {
		const shown = session();
		if (shown === undefined || !shown.transcript.steering) return;
		const queue = shown.transcript.queued;
		const at = index ?? (hasDraft ? undefined : 0);
		const sent = at === undefined ? draft : queue[at];
		if (sent === undefined) return;
		if (at === undefined) {
			drafts.delete(shown.id);
			saveDraftsNow();
		} else {
			const message = queue[at];
			if (message !== undefined) {
				panel.agents.steerQueued(shown.id, message.id).then(succeeded, failed);
			}
			return;
		}
		panel.agents
			.steer(shown.id, sent.text, sent.attachments)
			.then(succeeded)
			.catch((reason: unknown) => {
				write(shown.id, sent);
				failed(reason);
			});
	};

	// A queued message goes back into the prompt to be changed, in front of
	// what is written.
	const recall = (index: number) => {
		const shown = session();
		const recalled = shown?.transcript.queued[index];
		if (shown === undefined || recalled === undefined) return;
		panel.agents.dequeue(shown.id, recalled.id).then((removed) => {
			const written = drafts.get(shown.id) ?? EMPTY;
			write(shown.id, {
				text: [removed.text, written.text]
					.filter((part) => part !== "")
					.join("\n"),
				attachments: [...removed.attachments, ...written.attachments],
			});
			succeeded();
			focus();
		}, failed);
	};

	// The issue as the tracker has it now, attached to the draft.
	const attachIssue = (key: string) => {
		panel.connectors
			.issue(panel.project.id, key)
			.then(
				({ title, description, url }) =>
					attach([{ type: "issue", key, title, description, url }]),
				failed,
			);
	};

	// Takes the suggestion: a command goes into the prompt, and a file or the
	// issue the user mentioned becomes an attachment, with the mention taken
	// out.
	const accept = (name = suggestions[current]?.name) => {
		if (name === undefined) return;
		if (mention === undefined) setText(`/${name} `);
		else {
			setText(withoutMention(draft.text));
			if (name === ISSUE_MENTION) {
				if (issue !== undefined) attachIssue(issue.key);
			} else {
				attach([{ type: "file", path: `${panel.worktree.path}/${name}` }]);
			}
		}
		focus();
	};

	// The list keys move through the suggestions while they show.
	const move = (step: 1 | -1) => {
		selected = (current + suggestions.length + step) % suggestions.length;
	};
	// Registered only while they can act, so their keys are free otherwise.
	registerCommands(panel.commands, { "chat.send": sendByKey }, () => focused);
	registerCommands(
		panel.commands,
		{ "chat.steer": steer },
		() => focused && (session()?.transcript.steering ?? false),
	);
	registerCommands(
		panel.commands,
		{ "chat.recallQueued": () => recall(queued.length - 1) },
		() => focused && draft.text === "" && queued.length > 0,
	);
	registerCommands(
		panel.commands,
		{
			"chat.nextSuggestion": () => move(1),
			"chat.previousSuggestion": () => move(-1),
			"chat.acceptSuggestion": () => accept(),
			"chat.dismissSuggestions": () => {
				dismissed = draft.text;
			},
		},
		() => focused && suggestions.length > 0,
	);

	return {
		get draft() {
			return draft;
		},
		get hasDraft() {
			return hasDraft;
		},
		// What waits for the turn to end.
		get queued() {
			return queued;
		},
		steer,
		recall,
		unqueue(index: number) {
			const shown = session();
			const message = shown?.transcript.queued[index];
			if (shown && message) {
				panel.agents.dequeue(shown.id, message.id).then(succeeded, failed);
			}
		},
		get suggestions() {
			return suggestions;
		},
		get selected() {
			return current;
		},
		setText,
		send,
		accept,
		focus,
		// Starts a slash command, unless something else is being written.
		slash() {
			if (draft.text === "") {
				dismissed = undefined;
				setText("/");
			}
			focus();
		},
		input(node: HTMLTextAreaElement) {
			input = node;
			if (wanted) node.focus();
			wanted = false;
			const unwatch = watchParked(node, (now) => {
				parked = now;
			});
			return () => {
				unwatch();
				input = undefined;
				focused = false;
				parked = false;
			};
		},
		focused(has: boolean) {
			focused = has;
		},
		async pickFiles() {
			try {
				const paths = await panel.pickFiles();
				attach(paths.map((path) => ({ type: "file", path })));
				focus();
			} catch (reason) {
				failed(reason);
			}
		},
		// Takes the images of a paste; false when it held none, so the paste
		// goes on as text.
		paste(files: Iterable<File>): boolean {
			const images = [...files].filter(({ type }) => type.startsWith("image/"));
			if (images.length === 0) return false;
			if (session()?.transcript.images !== true) {
				failed("This agent takes no images");
				return true;
			}
			Promise.all(images.map(readImage)).then(attach, failed);
			return true;
		},
		remove(index: number) {
			const id = session()?.id;
			if (id === undefined) return;
			write(id, {
				attachments: draft.attachments.filter((_, at) => at !== index),
			});
		},
	};
};

export type Composer = ReturnType<typeof createComposer>;
