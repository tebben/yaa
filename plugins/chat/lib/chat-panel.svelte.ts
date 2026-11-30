import { fuzzyMatch } from "@yaa/commands/fuzzy-match";
import { errorMessage } from "@yaa/contracts/errors";
import { withShortNames } from "@yaa/contracts/permission-modes";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { isTextEntry } from "@yaa/ui/focus";
import { isWorking } from "./agent-status.ts";
import {
	chatStatus,
	chatTitle,
	configOption,
	optionLabel,
} from "./chat-summary.ts";
import { createComposer } from "./composer.svelte.ts";
import { editedFiles } from "./edited-files.ts";
import { createProviders } from "./providers.svelte.ts";
import { createSessions, type Session } from "./sessions.svelte.ts";
import { createTranscriptView } from "./transcript-view.svelte.ts";

// The config option categories the app has pickers for, in the order they
// show: how much the agent may do, what it works as, the model and its
// effort.
const CATEGORIES = ["permissions", "mode", "model", "thought_level"] as const;
type Category = (typeof CATEGORIES)[number];

// The chat panel: the worktree's chats, the one on screen, and the panel's
// commands. Call while the component sets up.
export const createChatPanel = (panel: PanelContext) => {
	// The last thing that failed.
	let failure = $state<string>();
	const failed = (reason: unknown) => {
		failure = errorMessage(reason);
	};
	const sessions = createSessions(panel.agents, failed);
	const providers = createProviders(panel.agents, failed);
	// The worktree's active chat, which core holds; the latest shows until it
	// is read.
	let chosen = $state<string>();
	panel.agents.watchActive((id) => {
		chosen = id;
	}, failed);
	// Whether the panel asks which agent a new chat is with.
	let asking = $state(false);
	// The provider whose chat is starting.
	let starting = $state<string>();
	// The provider whose last start failed, which may need a sign-in.
	let refused = $state<string>();

	const shown = $derived(
		asking ? undefined : (sessions.get(chosen ?? "") ?? sessions.all.at(-1)),
	);
	const session = () => shown;
	const composer = createComposer({ panel, session, failed });
	const view = createTranscriptView({ panel, session, failed });

	const show = (id: string) => {
		failure = undefined;
		// At once, so the composer that takes focus is this chat's.
		chosen = id;
		asking = false;
		composer.focus();
	};

	const start = async (provider: string) => {
		if (starting !== undefined) return;
		starting = provider;
		failure = undefined;
		refused = undefined;
		try {
			const id = await panel.agents.start(provider);
			sessions.started(id, provider);
			show(id);
		} catch (reason) {
			refused = provider;
			failed(reason);
		} finally {
			starting = undefined;
		}
	};

	const detail = ({ provider, transcript }: Session) => {
		const status = chatStatus(transcript);
		const title = providers.title(provider);
		return status === "idle" ? title : `${title} · ${status}`;
	};

	const pickChat = () => {
		const chats = sessions.all.toReversed();
		panel.pick({
			label: "Switch chat",
			placeholder: "Type a chat's title",
			items: (query) =>
				fuzzyMatch(query, chats, ({ transcript }) => chatTitle(transcript)).map(
					(chat) => ({
						id: chat.id,
						label: chatTitle(chat.transcript),
						detail: detail(chat),
					}),
				),
			empty: () => "No chats in this worktree",
			accept: ({ id }) => {
				show(id);
				panel.agents.activate(id).catch(failed);
			},
		});
	};

	// The session's option of a category, under the names its provider gives.
	const optionOf = (category: Category) => {
		if (shown === undefined) return undefined;
		const option = configOption(shown.transcript, category);
		return (
			option &&
			withShortNames(providers.permissionModes(shown.provider), option)
		);
	};

	// The picker whose menu is open.
	let menu = $state<Category>();
	const openMenu = (category: Category) => {
		if (optionOf(category)?.choices !== undefined) menu = category;
	};
	const selectOption = (category: Category, value: string) => {
		const id = shown?.id;
		const option = optionOf(category);
		menu = undefined;
		if (id !== undefined && option !== undefined) {
			panel.agents.setConfig(id, option.id, value).catch(failed);
		}
	};

	const newChat = () => {
		failure = undefined;
		asking = true;
	};

	// The agent's login command runs in a terminal, which comes on screen.
	const signIn = (provider: string) => {
		failure = undefined;
		panel.agents.signIn(provider).then(panel.terminals.show, failed);
	};

	const restart = () => {
		if (shown === undefined) return;
		failure = undefined;
		panel.agents.restart(shown.id).catch(failed);
	};

	// Escape stops the agent; registered only while it works.
	$effect(() => {
		const id = shown && isWorking(shown.transcript) ? shown.id : undefined;
		if (id === undefined) return;
		const stop = panel.commands.register("chat.stop", () => {
			panel.agents.cancel(id).catch(failed);
		});
		return () => stop.dispose();
	});

	// The list keys move through the suggestions while they show, and else
	// through what the transcript opens, unless text is being typed.
	panel.list({
		next: () => (composer.suggesting ? composer.move(1) : view.step(1)),
		previous: () => (composer.suggesting ? composer.move(-1) : view.step(-1)),
		enabled: () => composer.suggesting || !isTextEntry(document.activeElement),
	});

	// The files the agent changed in the chat on screen.
	const edited = $derived(
		shown ? editedFiles(shown.transcript.items, panel.worktree.path) : [],
	);
	// Opens a changed file's diff, or the first one's.
	const review = (path = edited[0]?.path) => {
		if (path !== undefined) view.review(path);
	};

	const commands: Record<string, () => void> = {
		"chat.new": newChat,
		"chat.switch": pickChat,
		"chat.compose": () => composer.focus(),
		"chat.slash": () => composer.slash(),
		"chat.attach": () => void composer.pickFiles(),
		"chat.restart": restart,
		"chat.permissions": () => openMenu("permissions"),
		"chat.mode": () => openMenu("mode"),
		"chat.model": () => openMenu("model"),
		"chat.effort": () => openMenu("thought_level"),
		"chat.review": () => review(),
		"chat.pageUp": () => view.scroll(-1),
		"chat.pageDown": () => view.scroll(1),
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}

	return {
		composer,
		view,
		providers,
		// Whether the history is in, so an empty one is really empty.
		get read() {
			return sessions.read;
		},
		get shown() {
			return shown;
		},
		get hasChats() {
			return sessions.all.length > 0;
		},
		get title() {
			return shown && chatTitle(shown.transcript);
		},
		get edited() {
			return edited;
		},
		review,
		// The agent the chat is with.
		get agent() {
			return shown && providers.title(shown.provider);
		},
		// The pickers the agent's options allow, with the menu that is open.
		get pickers() {
			return CATEGORIES.flatMap((category) => {
				const option = optionOf(category);
				return option?.choices === undefined
					? []
					: [
							{
								category,
								name: option.name,
								label: optionLabel(option),
								value: String(option.value),
								items: option.choices,
								open: menu === category,
							},
						];
			});
		},
		menuChange(category: Category, open: boolean) {
			if (open) openMenu(category);
			else if (menu === category) menu = undefined;
		},
		selectOption,
		get starting() {
			return starting;
		},
		get failure() {
			return failure;
		},
		start: (provider: string) => void start(provider),
		signIn,
		get refused() {
			return refused;
		},
		newChat,
		// Back to a chat from the choice of an agent.
		back() {
			asking = false;
		},
		pickChat,
		stop() {
			if (shown) panel.agents.cancel(shown.id).catch(failed);
		},
	};
};

export type PickerCategory = Category;

export type ChatPanelController = ReturnType<typeof createChatPanel>;
