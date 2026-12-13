// The smoke test's scenarios. Each starts the app on a data folder of its own
// with a fresh repository, its main checkout open, so what one leaves behind
// never decides whether another passes, and they can run side by side. CI
// runs each in a job of its own: a new one joins the smoke job's matrix in
// .github/workflows/check.yml.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { keyOf } from "../key.ts";
import { median, reportFrames, reportTime } from "../measure.ts";
import { addChangedFile, useAnnotations } from "./annotations.ts";
import { type App, launch, quit } from "./app.ts";
import { playFakeTurn, readMarkdownTurn } from "./chat.ts";
import { editorShows, editorTab, quickOpen, useEditor } from "./editor.ts";
import { useFilesPanel } from "./files.ts";
import { useFlash } from "./flash.ts";
import { useGit } from "./git.ts";
import {
	useLeaderInEditor,
	useLeaderInTerminal,
	useLeaderMenu,
} from "./leader.ts";
import { useMarkdownPreview } from "./markdown.ts";
import { menuWidthRestored, useMenuWidth } from "./menu.ts";
import { useNavigation } from "./navigation.ts";
import { press, waitFor } from "./page.ts";
import { paletteOpenMs, runPluginCommand } from "./palette.ts";
import { checkPanelPlacement, DOCK } from "./panels.ts";
import { createArchiveAndDeleteWorktree } from "./projects.ts";
import { useReview } from "./review.ts";
import { useSearch } from "./search.ts";
import { useSettings } from "./settings.ts";
import {
	atDesktopSize,
	MAIN,
	openWorktreeTabsAndTerminals,
	resumeChat,
	STREAMED,
	streamInWorktree,
	switchMs,
	switchWithSwitcher,
} from "./switching.ts";
import {
	FOLDER_KNOWN,
	openSecondTerminal,
	runInTerminal,
	terminalTabs,
	useTerminal,
} from "./terminal.ts";
import {
	FLASH_KEY_TARGET_MS,
	FLASH_OPEN_TARGET_MS,
	LAUNCH_TARGET_MS,
	PALETTE_OPENS,
	PALETTE_TARGET_MS,
	SWITCH_ROUNDS,
	SWITCH_TARGET_MS,
	WARM_LAUNCHES,
} from "./timing.ts";
import { addUserPlugin, useUserPlugin } from "./user-plugin.ts";
import { useViews } from "./views.ts";

export type Run = {
	app: App;
	dataDir: string;
	repo: string;
	logFile: string;
	// Prints what passed.
	say(text: string): void;
};

export type Scenario = {
	// What the data folder and the repository need before the app starts.
	prepare?(dataDir: string, repo: string): Promise<void>;
	// Ends with the app it leaves running, if one is.
	run(run: Run): Promise<App | undefined>;
};

// The workbench without agents: menus, git, worktrees, settings, files, the
// editor and plugins.
const workbench: Scenario = {
	prepare: (dataDir) => addUserPlugin(dataDir),
	async run({ app, dataDir, repo, logFile, say }) {
		const { page } = app;
		reportTime("First launch, new data folder", app.launchMs, LAUNCH_TARGET_MS);
		await useLeaderMenu(page);
		say("The leader menu walked its groups and ran a command.");
		await useGit(page, repo);
		say(
			"The Git panel opened a diff, staged, unstaged, discarded and committed a file.",
		);
		await createArchiveAndDeleteWorktree(page, dataDir);
		say(
			"A worktree was created, set up, archived, restored, torn down and deleted.",
		);
		await checkPanelPlacement(page);
		say("The palette opened a panel at the right edge.");
		await useSettings(page, dataDir);
		say(
			"A setting changed the page and settings.json, and reset; the agents showed.",
		);
		await useFilesPanel(page, repo);
		say("The files panel followed the folder, made and deleted a file.");
		await useEditor(page, repo);
		say("The editor opened, saved and quick-opened files.");
		await useLeaderInEditor(page);
		say("Space opened the leader menu in vim's normal mode.");
		const flash = await useFlash(page);
		say("Flash jump focused a file's row and put the cursor in the editor.");
		await useMarkdownPreview(page, repo);
		say(
			"Markdown preview rendered unsaved text, images, Mermaid and the outline.",
		);
		await useViews(page);
		say(
			"A new view took panels, kept the editor, and was deleted and restored.",
		);
		await runPluginCommand(page, logFile);
		say("The palette ran the hello plugin's command.");
		await useUserPlugin(page, dataDir, logFile);
		say("A plugin in the user's folder was built, ran, showed and reloaded.");
		reportTime("Flash jump open, median", flash.openMs, FLASH_OPEN_TARGET_MS);
		reportTime("Flash jump key, median", flash.keyMs, FLASH_KEY_TARGET_MS);
		return app;
	},
};

// The terminal, its keys, and text search from it.
const terminal: Scenario = {
	async run({ app, dataDir, repo, say }) {
		const { page } = app;
		await useTerminal(page, dataDir);
		say("The terminal ran commands and came back after a reload.");
		await useLeaderInTerminal(page, dataDir);
		say("The terminal's normal mode gave Space to the leader menu.");
		await useSearch(page, repo);
		say("Text search found a line from the terminal and opened it.");
		return app;
	},
};

// The fake agent's turns, annotations sent to its chat, and a review.
const review: Scenario = {
	prepare: (_dataDir, repo) => addChangedFile(repo),
	async run({ app, dataDir, repo, say }) {
		const { page } = app;
		await playFakeTurn(page);
		say("The fake agent's turn played to its end.");
		await readMarkdownTurn(page, repo);
		say("A slash command's markdown reply opened a file.");
		await useAnnotations(page, repo);
		say(
			"Annotations on a file and a diff followed their lines and were sent to the chat from the review panel.",
		);
		await useReview(page, dataDir);
		say(
			"A review by the fake agent wrote findings and a summary, which were fixed.",
		);
		return app;
	},
};

// Two full worktrees, one streaming, switched between, and the app started
// again with both restored: the timings of docs/spec/12-stack-packaging.md.
const switching: Scenario = {
	async run({ app: first, dataDir, repo, say }) {
		const { page } = first;
		// The main checkout: a chat whose last reply is the fake turn's, a file
		// in the editor, and two terminals, the first in a folder of its own.
		await playFakeTurn(page);
		await mkdir(join(repo, "src"), { recursive: true });
		await writeFile(join(repo, "src", "greeting.ts"), "export const hi = 3;\n");
		await quickOpen(page, "greeting", "greeting.ts");
		await waitFor(
			page,
			`${editorShows("hi")} && document.activeElement?.closest(".cm-editor")`,
		);
		// Kept, not a preview, so a restart opens it again.
		await press(page, keyOf("space"));
		await press(page, keyOf("b"));
		await press(page, keyOf("k"));
		const greeting = editorTab("src/greeting.ts");
		await waitFor(page, `${greeting} && !${greeting}.closest(".italic")`);
		await runInTerminal(
			page,
			'mkdir inner && cd inner && basename "$PWD"',
			join(dataDir, "terminal-cd"),
			"inner\n",
		);
		await openSecondTerminal(page);
		say("The main checkout has a chat, a file and two terminals.");
		const streamed = await streamInWorktree(page);
		// The files panel the main checkout opened is the project's view's.
		await waitFor(page, `(${DOCK}).querySelector('[aria-label="Files"]')`);
		await openWorktreeTabsAndTerminals(
			page,
			join(dataDir, "worktrees", "repo", "2-stream"),
		);
		say(
			"A second worktree opened with the project's view, streamed a long reply, and opened tabs, a diff and terminals.",
		);
		const switchTimes = await atDesktopSize(page, async () => {
			const times: number[] = [];
			for (let round = 0; round < SWITCH_ROUNDS; round += 1) {
				times.push(await switchMs(page, MAIN));
				times.push(await switchMs(page, STREAMED));
			}
			// The restarts expect the main checkout.
			times.push(await switchMs(page, MAIN));
			return times;
		});
		say("Keys switched between the worktrees.");
		await switchWithSwitcher(page, STREAMED);
		await switchWithSwitcher(page, MAIN);
		say("The worktree switcher switched there and back.");
		await useNavigation(page);
		say(
			"Ctrl+O, Ctrl+I and mouse back/forward stepped through navigation history.",
		);
		const paletteTimes: number[] = [];
		for (let run = 0; run < PALETTE_OPENS; run += 1) {
			paletteTimes.push(await paletteOpenMs(page));
		}
		say("The palette opened and closed.");
		await useMenuWidth(page);
		say("The left menu resized by dragging and keyboard, and reset.");
		await quit(first);

		const warmTimes: number[] = [];
		// The first switch to a worktree builds its grid from the saved layout.
		const firstSwitchTimes: number[] = [];
		for (let run = 0; run < WARM_LAUNCHES; run += 1) {
			const app = await launch(dataDir);
			await menuWidthRestored(app.page);
			warmTimes.push(app.launchMs);
			await waitFor(app.page, editorTab("src/greeting.ts"));
			await waitFor(app.page, editorShows("hi"));
			await waitFor(
				app.page,
				`${terminalTabs(2)} && (${DOCK}).querySelector(".xterm")`,
			);
			await atDesktopSize(app.page, async () => {
				firstSwitchTimes.push(await switchMs(app.page, STREAMED));
				await waitFor(app.page, editorTab("git-smoke.txt"));
				await waitFor(app.page, editorTab("stream-one.ts"));
				await waitFor(app.page, terminalTabs(2));
				await switchMs(app.page, MAIN);
			});
			if (FOLDER_KNOWN) {
				await runInTerminal(
					app.page,
					'basename "$PWD"',
					join(dataDir, `terminal-restart-${run}`),
					"inner\n",
				);
			}
			// Last, as its long reply scrolls the switch's reply out of view.
			if (run === WARM_LAUNCHES - 1) {
				await resumeChat(app.page);
				say("The chat came back and resumed its session.");
			}
			await quit(app);
			say(`The app started again (${run + 1}/${WARM_LAUNCHES}).`);
		}

		reportTime(
			`Launch, median of ${WARM_LAUNCHES}`,
			median(warmTimes),
			LAUNCH_TARGET_MS,
		);
		reportTime(
			`Palette open, median of ${PALETTE_OPENS}`,
			median(paletteTimes),
			PALETTE_TARGET_MS,
		);
		reportTime(
			`Worktree switch, median of ${switchTimes.length}`,
			median(switchTimes),
			SWITCH_TARGET_MS,
		);
		reportTime(
			`Worktree switch, first visit after a launch, median of ${WARM_LAUNCHES}`,
			median(firstSwitchTimes),
			SWITCH_TARGET_MS,
		);
		reportFrames("Chat streaming", streamed);
		return undefined;
	},
};

export const scenarios: Record<string, Scenario> = {
	workbench,
	terminal,
	review,
	switching,
};
