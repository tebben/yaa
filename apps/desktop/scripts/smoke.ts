// The smoke test: runs the built app in dev mode, with a fresh data folder,
// and drives its window over the DevTools protocol. The app starts with a
// project (added beforehand: the system's folder picker cannot be driven),
// its overview opens, search finds it, its main checkout opens, the leader
// menu runs a command, a worktree
// is created and finished, the palette opens the files panel at the right edge,
// a new view takes panels and is deleted and restored,
// which filters on /, follows the folder and makes and deletes a file, a file
// opens from it in the editor, is edited and saved with vim keys, and another
// by quick open, Space opens the leader menu in vim's normal mode and in the
// terminal's, flash jump focuses a file's row and goes back into the editor's
// text, commands run in two terminals, which keep Ctrl W and are
// still there after a reload, text search opens from the terminal and opens a
// match in the editor, the palette runs the hello plugin's command, a plugin
// in the user's folder is built from its sources, runs, shows and hot-reloads
// both its UI and backend, and
// the fake agent plays a turn into the chat panel, with the worktree's state
// following it, then a turn of markdown picked as a slash command, whose file
// link opens the editor, where annotations are made on both a file and a diff,
// go stale and back as the file changes, and are sent to the chat. A second
// worktree is opened, where the fake agent streams a long reply and file tabs,
// a diff and two terminals are opened, and keys switch between it and the main
// checkout. A restart brings both worktrees' editor tabs, terminals and chats
// back.
// It prints the launch, palette open, worktree switch and flash jump times and the frames
// of the streamed reply against the targets in docs/spec/12-stack-packaging.md,
// and fails only when a step fails (docs/decisions/0022-smoke-test.md). Run
// `pnpm run smoke`, which builds first, or `pnpm run smoke:package <program>`
// to run a packaged app.
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { median, reportFrames, reportTime } from "./measure.ts";
import { useAnnotations } from "./smoke/annotations.ts";
import { launch, quit, running } from "./smoke/app.ts";
import { playFakeTurn, readMarkdownTurn } from "./smoke/chat.ts";
import { editorShows, editorTab, useEditor } from "./smoke/editor.ts";
import { useFilesPanel } from "./smoke/files.ts";
import { useFlash } from "./smoke/flash.ts";
import { useGit } from "./smoke/git.ts";
import {
	useLeaderInEditor,
	useLeaderInTerminal,
	useLeaderMenu,
} from "./smoke/leader.ts";
import { useMarkdownPreview } from "./smoke/markdown.ts";
import { menuWidthRestored, useMenuWidth } from "./smoke/menu.ts";
import { useNavigation } from "./smoke/navigation.ts";
import { waitFor } from "./smoke/page.ts";
import { paletteOpenMs, runPluginCommand } from "./smoke/palette.ts";
import { checkPanelPlacement, DOCK } from "./smoke/panels.ts";
import {
	addRepo,
	createAndFinishWorktree,
	openProject,
} from "./smoke/projects.ts";
import { useReview } from "./smoke/review.ts";
import { useSearch } from "./smoke/search.ts";
import { useSettings } from "./smoke/settings.ts";
import {
	atDesktopSize,
	MAIN,
	openWorktreeTabsAndTerminals,
	resumeChat,
	STREAMED,
	streamInWorktree,
	switchMs,
	switchWithSwitcher,
} from "./smoke/switching.ts";
import { runInTerminal, terminalTabs, useTerminal } from "./smoke/terminal.ts";
import {
	FLASH_KEY_TARGET_MS,
	FLASH_OPEN_TARGET_MS,
	LAUNCH_TARGET_MS,
	PALETTE_OPENS,
	PALETTE_TARGET_MS,
	SWITCH_ROUNDS,
	SWITCH_TARGET_MS,
	WARM_LAUNCHES,
} from "./smoke/timing.ts";
import { addUserPlugin, useUserPlugin } from "./smoke/user-plugin.ts";
import { useViews } from "./smoke/views.ts";

const dataDir = await mkdtemp(join(tmpdir(), "yaa-smoke-"));
const logFile = join(dataDir, "logs", "yaa.log");
try {
	await addRepo(dataDir, join(dataDir, "repo"));
	await addUserPlugin(dataDir);
	const first = await launch(dataDir);
	console.log("The app started.");
	await openProject(first.page);
	console.log("The project's overview, search and main checkout opened.");
	await useLeaderMenu(first.page);
	console.log("The leader menu walked its groups and ran a command.");
	await useGit(first.page, join(dataDir, "repo"));
	console.log(
		"The Git panel opened a diff, staged, unstaged, discarded and committed a file.",
	);
	await createAndFinishWorktree(first.page, dataDir);
	console.log(
		"A worktree was created, set up, settled, reopened, torn down and finished.",
	);
	await checkPanelPlacement(first.page);
	console.log("The palette opened a panel at the right edge.");
	await useSettings(first.page, dataDir);
	console.log(
		"A setting changed the page and settings.json, and reset; the agents showed.",
	);
	await useFilesPanel(first.page, join(dataDir, "repo"));
	console.log("The files panel followed the folder, made and deleted a file.");
	await useEditor(first.page, join(dataDir, "repo"));
	console.log("The editor opened, saved and quick-opened files.");
	await useLeaderInEditor(first.page);
	console.log("Space opened the leader menu in vim's normal mode.");
	const flash = await useFlash(first.page);
	console.log(
		"Flash jump focused a file's row and put the cursor in the editor.",
	);
	await useMarkdownPreview(first.page, join(dataDir, "repo"));
	console.log(
		"Markdown preview rendered unsaved text, images, Mermaid and the outline.",
	);
	await useTerminal(first.page, dataDir);
	console.log("The terminal ran commands and came back after a reload.");
	await useLeaderInTerminal(first.page, dataDir);
	console.log("The terminal's normal mode gave Space to the leader menu.");
	await useSearch(first.page, join(dataDir, "repo"));
	console.log("Text search found a line from the terminal and opened it.");
	await useViews(first.page);
	console.log(
		"A new view took panels, kept the editor, and was deleted and restored.",
	);
	await runPluginCommand(first.page, logFile);
	console.log("The palette ran the hello plugin's command.");
	await useUserPlugin(first.page, dataDir, logFile);
	console.log(
		"A plugin in the user's folder was built, ran, showed and reloaded.",
	);
	await playFakeTurn(first.page);
	console.log("The fake agent's turn played to its end.");
	await readMarkdownTurn(first.page, join(dataDir, "repo"));
	console.log("A slash command's markdown reply opened a file.");
	await useAnnotations(first.page, join(dataDir, "repo"));
	console.log(
		"Annotations on a file and a diff followed their lines and were sent to the chat from the review panel.",
	);
	await useReview(first.page, dataDir);
	console.log(
		"A review by the fake agent wrote findings and a summary, which were fixed.",
	);
	const streamed = await streamInWorktree(first.page);
	// The files panel the main checkout opened is the project's view's.
	await waitFor(first.page, `(${DOCK}).querySelector('[aria-label="Files"]')`);
	await openWorktreeTabsAndTerminals(
		first.page,
		join(dataDir, "worktrees", "repo", "2-stream"),
	);
	console.log(
		"A second worktree opened with the project's view, streamed a long reply, and opened tabs, a diff and terminals.",
	);
	const switchTimes = await atDesktopSize(first.page, async () => {
		const times: number[] = [];
		for (let round = 0; round < SWITCH_ROUNDS; round += 1) {
			times.push(await switchMs(first.page, MAIN));
			times.push(await switchMs(first.page, STREAMED));
		}
		// The restarts expect the main checkout.
		times.push(await switchMs(first.page, MAIN));
		return times;
	});
	console.log("Keys switched between the worktrees.");
	await switchWithSwitcher(first.page, STREAMED);
	await switchWithSwitcher(first.page, MAIN);
	console.log("The worktree switcher switched there and back.");
	await useNavigation(first.page);
	console.log(
		"Ctrl+O, Ctrl+I and mouse back/forward stepped through navigation history.",
	);
	const paletteTimes: number[] = [];
	for (let run = 0; run < PALETTE_OPENS; run += 1) {
		paletteTimes.push(await paletteOpenMs(first.page));
	}
	console.log("The palette opened and closed.");
	await useMenuWidth(first.page);
	console.log("The left menu resized by dragging and keyboard, and reset.");
	await quit(first);

	const warmTimes: number[] = [];
	// The first switch to a worktree builds its grid from the saved layout.
	const firstSwitchTimes: number[] = [];
	for (let run = 0; run < WARM_LAUNCHES; run += 1) {
		const app = await launch(dataDir);
		await menuWidthRestored(app.page);
		warmTimes.push(app.launchMs);
		await waitFor(app.page, editorTab("first.ts"));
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
		await runInTerminal(
			app.page,
			'basename "$PWD"',
			join(dataDir, `terminal-restart-${run}`),
			"inner\n",
		);
		if (run === 0) {
			await resumeChat(app.page);
			console.log("The chat came back and resumed its session.");
		}
		await quit(app);
		console.log(`The app started again (${run + 1}/${WARM_LAUNCHES}).`);
	}

	console.log("Smoke test passed.");
	reportTime("First launch, new data folder", first.launchMs, LAUNCH_TARGET_MS);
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
	reportTime("Flash jump open, median", flash.openMs, FLASH_OPEN_TARGET_MS);
	reportTime("Flash jump key, median", flash.keyMs, FLASH_KEY_TARGET_MS);
	reportFrames("Chat streaming", streamed);
} catch (error) {
	console.error(await readFile(logFile, "utf8").catch(() => "No log file."));
	throw error;
} finally {
	if (running && running.exitCode === null && running.signalCode === null) {
		const exited = once(running, "exit");
		running.kill();
		await exited;
	}
	await rm(dataDir, { recursive: true, force: true });
}
