import type { EditorState, TransactionSpec } from "@codemirror/state";
import type { ViewUpdate } from "@codemirror/view";
import type { PromptAttachment } from "@yaa/contracts/agent-events";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { registerCommands } from "@yaa/ui";
import { editField, park } from "@yaa/ui/focus";
import { untrack } from "svelte";
import { createDrafts, EMPTY_DRAFT } from "./drafts.svelte.ts";
import {
	type Draft,
	draftOf,
	insertAttachments,
	insertDraft,
	markedDraft,
	mentionAt,
	promptChips,
	promptState,
} from "./prompt-chips.ts";
import { createPromptView } from "./prompt-view.svelte.ts";
import type { Session } from "./sessions.svelte.ts";
import {
	ISSUE_MENTION,
	promptSuggestions,
	type Suggestion,
} from "./suggestions.ts";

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
// its attachments as chips in the text, the slash commands and mentions
// suggested for it, and its keys. Call while the component sets up.
export const createComposer = ({
	panel,
	session,
	failed,
	succeeded,
}: ComposerOptions) => {
	let editor: ReturnType<typeof createPromptView> | undefined;
	// The prompt of each chat not on screen as the editor left it, with its
	// undo history, while the editor lives.
	const states = new Map<string, EditorState>();
	// The chat whose prompt the editor shows, and the prompt as it is now.
	let shownId: string | undefined;
	let shown = $state.raw<EditorState>();

	// Shows the chat's stored draft afresh, with nothing to undo.
	const refresh = (id: string) => {
		states.delete(id);
		if (editor === undefined || shownId !== id) return;
		const state = editor.stateFor(drafts.get(id));
		editor.show(state);
		shown = state;
	};
	const drafts = createDrafts(panel, failed, refresh);

	const showChat = (id: string | undefined) => {
		if (editor === undefined || id === shownId) return;
		if (shownId !== undefined) states.set(shownId, editor.view.state);
		shownId = id;
		const state =
			(id === undefined ? undefined : states.get(id)) ??
			editor.stateFor(id === undefined ? EMPTY_DRAFT : drafts.get(id));
		editor.show(state);
		shown = state;
	};
	$effect(() => {
		const id = session()?.id;
		// Only the chat shown is followed, not the drafts it reads.
		untrack(() => showChat(id));
	});

	// Changes the chat's prompt as `spec` says, in the editor where it shows;
	// otherwise its draft, with the cursor at its end.
	const edit = (id: string, spec: (state: EditorState) => TransactionSpec) => {
		if (editor !== undefined && shownId === id) {
			editor.view.dispatch(spec(editor.view.state));
			return;
		}
		states.delete(id);
		const state = promptState(drafts.get(id), promptChips);
		drafts.set(id, draftOf(state.update(spec(state)).state));
	};

	// With the app's vim keys on, Enter leaves the prompt parked once it has
	// sent, so the keys after it act on the chat.
	let vim = false;
	panel.settings.watch((values) => {
		vim = values["keyboard.vim"] === true;
	});
	// The next editor to mount takes focus.
	let wanted = false;
	let focused = $state(false);
	// Whether the prompt is parked: the suggestions show only while it is
	// being edited.
	let parked = $state(false);
	// The draft whose suggestions Escape dismissed.
	let dismissed = $state<string>();
	let selected = $state(0);

	const draft = $derived(drafts.get(session()?.id ?? ""));
	const hasDraft = $derived(
		draft.text.trim() !== "" || draft.attachments.length > 0,
	);
	const queued = $derived(session()?.transcript.queued ?? []);
	// The files of the worktree, read each time a mention is started.
	let files = $state.raw<readonly string[]>([]);
	let mentioning = false;
	const mention = $derived(shown === undefined ? undefined : mentionAt(shown));
	// The issue the worktree was started from, which `@issue` attaches.
	const issue = $derived(panel.worktree.issue);
	const suggestions = $derived<readonly Suggestion[]>(
		parked || draft.text === dismissed
			? []
			: promptSuggestions({
					text: draft.text,
					mention: mention?.query,
					files,
					issue,
					commands: session()?.transcript.commands ?? [],
				}),
	);
	// The list can shrink under the selection.
	const current = $derived(Math.min(selected, suggestions.length - 1));

	const changed = (update: ViewUpdate) => {
		if (update.focusChanged) focused = update.view.hasFocus;
		if (!update.docChanged && !update.selectionSet) return;
		shown = update.state;
		if (!update.docChanged || shownId === undefined) return;
		selected = 0;
		drafts.set(shownId, draftOf(update.state));
		const starting = mentionAt(update.state) !== undefined;
		if (starting && !mentioning) {
			panel.git.files().then((found) => {
				files = found.files;
			}, failed);
		}
		mentioning = starting;
	};

	// The whole prompt as `text`, with the cursor at its end.
	const replaceText = (id: string, text: string) =>
		edit(id, (state) => ({
			changes: { from: 0, to: state.doc.length, insert: text },
			selection: { anchor: text.length },
			userEvent: "input",
		}));
	const attach = (id: string, attachments: readonly PromptAttachment[]) => {
		if (attachments.length > 0) {
			edit(id, (state) => insertAttachments(state, attachments));
		}
	};

	const focus = () => {
		if (editor === undefined) wanted = true;
		else editField(editor.view.contentDOM);
	};

	// Puts a draft that could not be sent back into its chat's prompt.
	const restore = (id: string, sent: Draft) => {
		drafts.set(id, sent);
		refresh(id);
	};

	const post = (id: string, sent: Draft) => {
		panel.agents
			.prompt(id, sent.text, sent.attachments)
			.then(succeeded)
			.catch((reason: unknown) => {
				restore(id, sent);
				failed(reason);
			});
	};

	// Takes the draft out of the chat's prompt, to send it.
	const takeDraft = (id: string) => {
		const sent = drafts.get(id);
		drafts.take(id);
		refresh(id);
		return sent;
	};

	// Sends the draft, or while a turn runs queues it, to go out when the turn
	// ends. False when there was nothing to send.
	const send = () => {
		const shownSession = session();
		if (shownSession === undefined || !hasDraft) return false;
		post(shownSession.id, takeDraft(shownSession.id));
		return true;
	};
	const sendByKey = () => {
		if (send() && vim && editor !== undefined) park(editor.view.contentDOM);
	};

	// Sends a message into the turn that is running: the queued one at `index`,
	// or without one the draft or, with none written, the first of the queue.
	const steer = (index?: number) => {
		const shownSession = session();
		if (shownSession === undefined || !shownSession.transcript.steering) {
			return;
		}
		const { id } = shownSession;
		const queue = shownSession.transcript.queued;
		const at = index ?? (hasDraft ? undefined : 0);
		if (at !== undefined) {
			const message = queue[at];
			if (message !== undefined) {
				panel.agents.steerQueued(id, message.id).then(succeeded, failed);
			}
			return;
		}
		const sent = takeDraft(id);
		panel.agents
			.steer(id, sent.text, sent.attachments)
			.then(succeeded)
			.catch((reason: unknown) => {
				restore(id, sent);
				failed(reason);
			});
	};

	// A queued message goes back into the prompt to be changed, in front of
	// what is written.
	const recall = (index: number) => {
		const shownSession = session();
		const recalled = shownSession?.transcript.queued[index];
		if (shownSession === undefined || recalled === undefined) return;
		const { id } = shownSession;
		panel.agents.dequeue(id, recalled.id).then((removed) => {
			const { text, attachments } = markedDraft(removed);
			edit(id, (state) => ({
				...insertDraft(
					{ text: state.doc.length === 0 ? text : `${text}\n`, attachments },
					0,
				),
				userEvent: "input",
			}));
			succeeded();
			focus();
		}, failed);
	};

	// The issue as the tracker has it now, in place of its mention. Its
	// suggestion goes meanwhile, so it is not taken twice.
	const attachIssue = (id: string, key: string) => {
		dismissed = draft.text;
		panel.connectors
			.issue(panel.project.id, key)
			.then(
				({ title, description, url }) =>
					edit(id, (state) =>
						insertAttachments(
							state,
							[{ type: "issue", key, title, description, url }],
							mentionAt(state),
						),
					),
				failed,
			);
	};

	// Takes the suggestion: a command goes into the prompt, and a file or the
	// issue the user mentioned goes in place of the mention, as a chip.
	const accept = (name = suggestions[current]?.name) => {
		const id = session()?.id;
		if (name === undefined || id === undefined) return;
		if (mention === undefined) replaceText(id, `/${name} `);
		else if (name === ISSUE_MENTION) {
			if (issue !== undefined) attachIssue(id, issue.key);
		} else {
			const path = `${panel.worktree.path}/${name}`;
			edit(id, (state) =>
				insertAttachments(state, [{ type: "file", path }], mentionAt(state)),
			);
		}
		focus();
	};

	// Takes the images of a paste; false when it held none, so the paste goes
	// on as text.
	const pasteFiles = (pasted: FileList): boolean => {
		const images = [...pasted].filter(({ type }) => type.startsWith("image/"));
		const id = session()?.id;
		if (images.length === 0 || id === undefined) return false;
		if (session()?.transcript.images !== true) {
			failed("This agent takes no images");
			return true;
		}
		Promise.all(images.map(readImage)).then((read) => attach(id, read), failed);
		return true;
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
			const shownSession = session();
			const message = shownSession?.transcript.queued[index];
			if (shownSession && message) {
				panel.agents
					.dequeue(shownSession.id, message.id)
					.then(succeeded, failed);
			}
		},
		get suggestions() {
			return suggestions;
		},
		get selected() {
			return current;
		},
		send,
		accept,
		focus,
		// Starts a slash command, unless something else is being written.
		slash() {
			const id = session()?.id;
			if (id !== undefined && draft.text === "") {
				dismissed = undefined;
				replaceText(id, "/");
			}
			focus();
		},
		// The prompt's editor, in the element it is attached to. It lives as
		// long as the element: what it reads as it starts is not followed.
		input(node: HTMLElement) {
			const created = untrack(() => {
				const view = createPromptView(node, {
					label: "Prompt",
					pasteFiles,
					changed,
					parkedChange(now) {
						parked = now;
					},
				});
				editor = view;
				showChat(session()?.id);
				if (wanted) editField(view.view.contentDOM);
				wanted = false;
				return view;
			});
			return () => {
				created.destroy();
				editor = undefined;
				states.clear();
				shownId = undefined;
				shown = undefined;
				focused = false;
				parked = false;
			};
		},
		async pickFiles() {
			const id = session()?.id;
			if (id === undefined) return;
			try {
				const paths = await panel.pickFiles();
				attach(
					id,
					paths.map((path) => ({ type: "file", path })),
				);
				focus();
			} catch (reason) {
				failed(reason);
			}
		},
	};
};

export type Composer = ReturnType<typeof createComposer>;
