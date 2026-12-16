import Bot from "@lucide/svelte/icons/bot";
import { errorMessage } from "@yaa/contracts/errors";
import { withShortNames } from "@yaa/contracts/permission-modes";
import type { PanelContext } from "@yaa/plugin-api/ui";
import { type MenuItem, registerCommands } from "@yaa/ui";
import { isTextEntry } from "@yaa/ui/focus";
import { isWorking } from "./agent-status.ts";
import {
	createArtifactOpener,
	type OpenArtifacts,
} from "./artifact-opener.svelte.ts";
import { chatArtifacts } from "./chat-artifacts.ts";
import { createChatContext } from "./chat-context.svelte.ts";
import { createChatSeen } from "./chat-seen.svelte.ts";
import {
	chatStatus,
	chatTitle,
	configOption,
	optionLabel,
} from "./chat-summary.ts";
import { createComposer } from "./composer.svelte.ts";
import { editedFiles } from "./edited-files.ts";
import { createLimitStrip } from "./limit-strip.svelte.ts";
import { createProviderPicker } from "./provider-picker.svelte.ts";
import { createProviders } from "./providers.svelte.ts";
import { createSessions, type Session } from "./sessions.svelte.ts";
import { createTranscriptView } from "./transcript-view.svelte.ts";

// The config option categories the app has pickers for, in the order they
// show: how much the agent may do, what it works as, the model and its
// effort.
const CATEGORIES = ["permissions", "mode", "model", "thought_level"] as const;
type Category = (typeof CATEGORIES)[number];
const EXPAND_THINKING = "chat.expandThinking";
const CODE_LINE_NUMBERS = "chat.codeLineNumbers";
const OPEN_ARTIFACTS = "chat.openArtifacts";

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
	// Whether the chat history menu in the header is open.
	let historyOpen = $state(false);
	// The provider whose chat is starting.
	let starting = $state<string>();
	// The provider whose last start failed, which may need a sign-in.
	let refused = $state<string>();

	const shown = $derived(
		asking ? undefined : (sessions.get(chosen ?? "") ?? sessions.all.at(-1)),
	);
	const pickingProvider = $derived(shown === undefined && sessions.read);
	const session = () => shown;
	const seen = createChatSeen(panel, () => shown?.id, failed);
	const composer = createComposer({
		panel,
		session,
		failed,
		succeeded: () => {
			failure = undefined;
		},
	});
	const limits = createLimitStrip(panel.agents.quota, () => {
		if (shown === undefined) return undefined;
		const model = configOption(shown.transcript, "model");
		return {
			provider: shown.provider,
			model: model && optionLabel(model),
		};
	});
	// Whether thinking shows unfolded, in every chat.
	let expandThinking = $state(false);
	let codeLineNumbers = $state(true);
	let openArtifacts = $state<OpenArtifacts>("first");
	panel.settings.watch((values) => {
		expandThinking = values[EXPAND_THINKING] === true;
		codeLineNumbers = values[CODE_LINE_NUMBERS] !== false;
		const open = values[OPEN_ARTIFACTS];
		openArtifacts = open === "every" || open === "never" ? open : "first";
	});
	const view = createTranscriptView({
		panel,
		session,
		expandThinking: () => expandThinking,
		codeLineNumbers: () => codeLineNumbers,
		failed,
	});
	createArtifactOpener({
		session,
		setting: () => openArtifacts,
		open: (artifact) => view.openArtifact(artifact, false),
	});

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

	// The agent's login command runs in a terminal, which comes on screen.
	const signIn = (provider: string) => {
		failure = undefined;
		panel.agents.signIn(provider).then(panel.terminals.show, failed);
	};

	const picker = createProviderPicker({
		providers,
		starting: () => starting,
		onstart: (provider) => void start(provider),
		onsignin: signIn,
	});

	const historyItem = ({ id, provider, transcript }: Session): MenuItem => {
		const status = chatStatus(transcript);
		return {
			value: id,
			label: chatTitle(transcript),
			icon: providers.icon(provider) ?? Bot,
			description: providers.title(provider),
			...(status === "idle" ? {} : { detail: status }),
		};
	};

	const history = $derived(sessions.all.toReversed().map(historyItem));

	const selectChat = (id: string) => {
		historyOpen = false;
		show(id);
		panel.agents.activate(id).catch(failed);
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
	// Without choices to list, the command ends in the prompt, as a pick does.
	const openMenu = (category: Category) => {
		if (optionOf(category)?.choices === undefined) composer.focus();
		else menu = category;
	};
	const selectOption = (category: Category, value: string) => {
		const id = shown?.id;
		const option = optionOf(category);
		menu = undefined;
		if (id !== undefined && option !== undefined) {
			panel.agents.setConfig(id, option.id, value).catch(failed);
		}
	};

	// Asks which agent the new chat is with, the picker showing how a start
	// goes.
	const newChatWith = () => {
		const preferred = shown?.provider;
		failure = undefined;
		historyOpen = false;
		asking = true;
		picker.open(preferred);
	};
	// Starts with the project's default agent or the only one ready, without
	// asking; else asks. Only ever on the user's request, so an empty worktree
	// starts no agent by being opened.
	const newChat = () => {
		const agent = providers.direct;
		newChatWith();
		if (agent !== undefined) void start(agent);
	};

	const back = () => {
		asking = false;
		failure = undefined;
		composer.focus();
	};

	const restart = () => {
		if (shown === undefined) return;
		failure = undefined;
		composer.focus();
		panel.agents.restart(shown.id).catch(failed);
	};

	const agentContext = createChatContext({
		panel,
		session,
		providers: () => providers.listed,
		restart,
		failed,
	});
	const showContext = () => {
		agentContext.open = true;
	};
	registerCommands(panel.commands, {
		"chat.context": showContext,
		"chat.contextRefresh": () => {
			showContext();
			agentContext.refresh();
		},
	});
	// The keys of the open list of MCP servers and skills.
	registerCommands(
		panel.commands,
		{
			"chat.contextFilter": agentContext.focusFilter,
			"chat.contextReset": agentContext.reset,
			"chat.contextAllOn": () => agentContext.switchAll(true),
			"chat.contextAllOff": () => agentContext.switchAll(false),
			"chat.contextRestart": () => {
				if (agentContext.canRestart) agentContext.restart();
			},
			"chat.contextClose": () => {
				agentContext.open = false;
			},
		},
		() => agentContext.open,
	);

	const toggleThinking = () => {
		panel.settings.set(EXPAND_THINKING, !expandThinking);
		composer.focus();
	};

	// Escape stops the agent; registered only while it works.
	registerCommands(
		panel.commands,
		{
			"chat.stop": () => {
				composer.focus();
				if (shown) panel.agents.cancel(shown.id).catch(failed);
			},
		},
		() => shown !== undefined && isWorking(shown.transcript),
	);

	// Escape leaves the new-chat picker when a chat exists to go back to.
	registerCommands(
		panel.commands,
		{ "chat.cancelNew": back },
		() => asking && sessions.all.length > 0,
	);

	// The list keys move through the provider picker when choosing an agent,
	// and else through the transcript unless text is being typed.
	panel.list({
		next: () => (pickingProvider ? picker.step(1) : view.step(1)),
		previous: () => (pickingProvider ? picker.step(-1) : view.step(-1)),
		first: () => (pickingProvider ? picker.first() : view.scrollToStart()),
		last: () => (pickingProvider ? picker.last() : view.scrollToEnd()),
		halfPage: (direction) =>
			pickingProvider ? false : view.halfPage(direction),
		enabled: () => !isTextEntry(document.activeElement),
	});

	// The files the agent changed in the chat on screen.
	const edited = $derived(
		shown ? editedFiles(shown.transcript.items, panel.worktree.path) : [],
	);
	// Opens a changed file's diff, or the first one's.
	const review = (path = edited[0]?.path) => {
		if (path !== undefined) view.review(path);
	};
	// The artifacts of the chat on screen, and what its agent wrote outside
	// the worktree without publishing it.
	const artifacts = $derived(
		shown
			? chatArtifacts(shown.transcript.items, panel.worktree.path)
			: { artifacts: [], outside: [] },
	);

	registerCommands(panel.commands, {
		"chat.new": newChat,
		"chat.newWith": newChatWith,
		"chat.switch": () => {
			historyOpen = true;
		},
		// In a worktree without chats, writing starts one.
		"chat.compose": () =>
			sessions.read && sessions.all.length === 0 ? newChat() : composer.focus(),
		"chat.slash": () => composer.slash(),
		"chat.attach": () => void composer.pickFiles(),
		"chat.restart": restart,
		"chat.thinking": toggleThinking,
		"chat.permissions": () => openMenu("permissions"),
		"chat.mode": () => openMenu("mode"),
		"chat.model": () => openMenu("model"),
		"chat.effort": () => openMenu("thought_level"),
		"chat.review": () => review(),
		"chat.pageUp": () => view.scroll(-1),
		"chat.pageDown": () => view.scroll(1),
		"chat.copy": view.copy,
		"chat.copyMarkdown": view.copyMarkdown,
		"chat.scrollToEnd": () => {
			view.scrollToEnd();
		},
	});

	return {
		composer,
		agentContext,
		view,
		seen,
		providers,
		picker,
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
		get artifacts() {
			return artifacts;
		},
		// The subscription limit the chat is close to.
		limits,
		// The agent the chat is with, and its official icon (fallback Bot).
		get agent() {
			return shown && providers.title(shown.provider);
		},
		get agentIcon() {
			return shown === undefined
				? undefined
				: (providers.icon(shown.provider) ?? Bot);
		},
		get history() {
			return history;
		},
		get historyOpen() {
			return historyOpen;
		},
		setHistoryOpen(open: boolean) {
			historyOpen = open;
		},
		selectChat,
		restoreFocus() {
			if (shown !== undefined) composer.focus();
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
		signIn,
		get refused() {
			return refused;
		},
		newChat,
		back,
		openAgentSettings: () => panel.openSettings("agents"),
		stop() {
			if (shown) panel.agents.cancel(shown.id).catch(failed);
		},
	};
};

export type PickerCategory = Category;

export type ChatPanelController = ReturnType<typeof createChatPanel>;
