import {
	type PromptAttachment,
	promptAttachment,
} from "@yaa/contracts/agent-events";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { editField } from "@yaa/ui/focus";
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

const parseDrafts = (value: unknown): [string, Draft][] => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return [];
	}
	const entries: [string, Draft][] = [];
	for (const [id, raw] of Object.entries(value)) {
		if (typeof raw !== "object" || raw === null || Array.isArray(raw)) continue;
		const text = "text" in raw && typeof raw.text === "string" ? raw.text : "";
		const rawAttachments =
			"attachments" in raw && Array.isArray(raw.attachments)
				? raw.attachments
				: [];
		const attachments: PromptAttachment[] = [];
		for (const item of rawAttachments) {
			const parsed = promptAttachment.safeParse(item);
			if (parsed.success) attachments.push(parsed.data);
		}
		if (text !== "" || attachments.length > 0) {
			entries.push([id, { text, attachments }]);
		}
	}
	return entries;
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
};

// The prompt being written: a draft per chat, so each keeps its own, with
// the slash commands suggested for it and its keys. Call while the component
// sets up.
export const createComposer = ({ panel, session, failed }: ComposerOptions) => {
	const drafts = new SvelteMap<string, Draft>();
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	const saveDraftsNow = () => {
		clearTimeout(saveTimer);
		saveTimer = undefined;
		const nonEmpty = Object.fromEntries(
			[...drafts].filter(
				([, value]) => value.text !== "" || value.attachments.length > 0,
			),
		);
		panel.storage
			.set("drafts", Object.keys(nonEmpty).length === 0 ? undefined : nonEmpty)
			.catch(failed);
	};
	const scheduleSaveDrafts = () => {
		clearTimeout(saveTimer);
		saveTimer = setTimeout(saveDraftsNow, SAVE_DELAY_MS);
	};
	void panel.storage.get("drafts").then((stored) => {
		for (const [id, restored] of parseDrafts(stored)) {
			if (!drafts.has(id)) drafts.set(id, restored);
		}
	}, failed);
	onDestroy(() => {
		if (saveTimer !== undefined) saveDraftsNow();
	});
	// What was sent while a turn ran, in order, per chat: it goes out as the
	// turn ends.
	const queues = new SvelteMap<string, readonly Draft[]>();
	let input: HTMLTextAreaElement | undefined;
	// The next input to mount takes focus.
	let wanted = false;
	let focused = $state(false);
	// The draft whose suggestions Escape dismissed.
	let dismissed = $state<string>();
	let selected = $state(0);

	const draft = $derived(drafts.get(session()?.id ?? "") ?? EMPTY);
	const hasDraft = $derived(
		draft.text.trim() !== "" || draft.attachments.length > 0,
	);
	const queued = $derived(queues.get(session()?.id ?? "") ?? []);
	// The files of the worktree, read each time a mention is started.
	let files = $state.raw<readonly string[]>([]);
	let mentioning = false;
	const mention = $derived(mentionQuery(draft.text));
	// The issue the worktree was started from, which `@issue` attaches.
	const issue = $derived(panel.worktree.issue);
	const suggestions = $derived<readonly Suggestion[]>(
		draft.text === dismissed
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
			.catch((reason: unknown) => {
				// What could not go goes back first, to be sent again.
				queues.set(id, [sent, ...(queues.get(id) ?? [])]);
				failed(reason);
			});
	};

	// Sends the draft, or while a turn runs queues it, to go out when the turn
	// ends.
	const send = () => {
		const shown = session();
		if (shown === undefined || !hasDraft) return;
		const sent = draft;
		drafts.delete(shown.id);
		saveDraftsNow();
		if (shown.transcript.running) {
			queues.set(shown.id, [...(queues.get(shown.id) ?? []), sent]);
		} else post(shown.id, sent);
	};

	// Sends a message into the turn that is running: the queued one at `index`,
	// or without one the draft or, with none written, the first of the queue.
	const steer = (index?: number) => {
		const shown = session();
		if (shown === undefined || !shown.transcript.steering) return;
		const queue = queues.get(shown.id) ?? [];
		const at = index ?? (hasDraft ? undefined : 0);
		const sent = at === undefined ? draft : queue[at];
		if (sent === undefined) return;
		if (at === undefined) {
			drafts.delete(shown.id);
			saveDraftsNow();
		} else
			queues.set(
				shown.id,
				queue.filter((_, place) => place !== at),
			);
		panel.agents
			.steer(shown.id, sent.text, sent.attachments)
			.catch((reason: unknown) => {
				queues.set(shown.id, [sent, ...(queues.get(shown.id) ?? [])]);
				failed(reason);
			});
	};

	// A queued message goes back into the prompt to be changed, in front of
	// what is written.
	const recall = (index: number) => {
		const shown = session();
		const queue = shown && queues.get(shown.id);
		const recalled = queue?.[index];
		if (shown === undefined || queue === undefined || recalled === undefined) {
			return;
		}
		queues.set(
			shown.id,
			queue.filter((_, at) => at !== index),
		);
		write(shown.id, {
			text: [recalled.text, draft.text]
				.filter((part) => part !== "")
				.join("\n"),
			attachments: [...recalled.attachments, ...draft.attachments],
		});
		focus();
	};

	// The queue goes out one message at a time as turns end, unless the turn
	// was stopped or failed: then what was queued waits for a word.
	$effect(() => {
		for (const [id, queue] of queues) {
			const chat = session();
			if (chat?.id !== id || chat.transcript.running) continue;
			const last = chat.transcript.items.at(-1)?.kind;
			const [next, ...rest] = queue;
			if (next === undefined || last === "stopped" || last === "error")
				continue;
			queues.set(id, rest);
			post(id, next);
		}
	});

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

	// Registered only while they can act, so their keys are free otherwise.
	const bind = (when: () => boolean, handlers: Record<string, () => void>) => {
		$effect(() => {
			if (!when()) return;
			const registered = Object.entries(handlers).map(([command, run]) =>
				panel.commands.register(command, run),
			);
			return () => {
				for (const registration of registered) registration.dispose();
			};
		});
	};
	// The list keys move through the suggestions while they show.
	const move = (step: 1 | -1) => {
		selected = (current + suggestions.length + step) % suggestions.length;
	};
	bind(() => focused, { "chat.send": send });
	bind(() => focused && (session()?.transcript.steering ?? false), {
		"chat.steer": steer,
	});
	bind(() => focused && draft.text === "" && queued.length > 0, {
		"chat.recallQueued": () => recall(queued.length - 1),
	});
	bind(() => focused && suggestions.length > 0, {
		"chat.acceptSuggestion": () => accept(),
		"chat.dismissSuggestions": () => {
			dismissed = draft.text;
		},
	});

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
			const queue = shown && queues.get(shown.id);
			if (shown && queue) {
				queues.set(
					shown.id,
					queue.filter((_, at) => at !== index),
				);
			}
		},
		get suggestions() {
			return suggestions;
		},
		get selected() {
			return current;
		},
		// Whether the list keys move through the suggestions now.
		get suggesting() {
			return focused && suggestions.length > 0;
		},
		move,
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
			return () => {
				input = undefined;
				focused = false;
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
