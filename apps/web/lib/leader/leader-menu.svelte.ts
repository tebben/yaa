import { SquareChevronRight } from "@lucide/svelte";
import { keyLabel, keyParts } from "@yaa/commands/key-chord";
import type { KeyTone } from "@yaa/contracts/plugin-manifest";
import type { IconSource } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { CommandsController, LeaderEntry } from "../commands/index.ts";

export type LeaderRow = {
	key: string;
	// The key as the row shows it.
	label: string;
	name: string;
	group: boolean;
	icon: IconSource;
	tone: KeyTone;
};

type LeaderMenuOptions = {
	commands(): Pick<
		CommandsController,
		"following" | "group" | "leader" | "run"
	>;
};

const ROOT = "leader";

// The leader menu: the keys typed so far and what can follow them. Focus
// stays where it was while it is open, so a command runs there
// (docs/spec/01-ui-layout-theming.md).
export const createLeaderMenu = ({ commands }: LeaderMenuOptions) => {
	// The sequence typed so far, while the menu is open.
	let sequence = $state<string>();
	let entries = $state.raw<readonly LeaderEntry[]>([]);
	let rows = $state.raw<readonly LeaderRow[]>([]);
	let overflows = $state(false);
	let list: HTMLElement | undefined;

	const rowOf = (entry: LeaderEntry, within: string): LeaderRow => {
		const { key } = entry;
		const isGroup = "sequence" in entry;
		const group = commands().group(isGroup ? entry.sequence : within);
		const shown = { key, label: keyLabel(key), group: isGroup };
		const tone = group?.tone ?? "neutral";
		if ("command" in entry) {
			const { title, icon = group?.icon ?? SquareChevronRight } = entry.command;
			return { ...shown, name: title, icon, tone };
		}
		const name = group?.title ?? `${entry.count} keys`;
		return { ...shown, name, icon: group?.icon ?? SquareChevronRight, tone };
	};

	const show = (next: string) => {
		sequence = next;
		entries = commands().following(next);
		rows = entries.map((entry) => rowOf(entry, next));
	};

	const close = () => {
		sequence = undefined;
	};

	return {
		get open() {
			return sequence !== undefined;
		},
		get rows() {
			return rows;
		},
		// The keys typed so far, as key caps.
		get typed(): string[] {
			const { leader } = commands();
			return (sequence?.split(" ") ?? []).flatMap((key) =>
				key === ROOT ? keyParts(leader) : [keyLabel(key)],
			);
		},
		// Whether the rows need scrolling.
		get overflows() {
			return overflows;
		},
		list: ((element) => {
			list = element;
			// Read, so a new level starts at its top and is measured again.
			if (rows.length > 0) element.scrollTop = 0;
			overflows = element.scrollHeight > element.clientHeight;
			return () => {
				list = undefined;
			};
		}) satisfies Attachment<HTMLElement>,
		show: () => show(ROOT),
		close,
		back() {
			if (sequence === undefined || sequence === ROOT) close();
			else show(sequence.slice(0, sequence.lastIndexOf(" ")));
		},
		// A command's key closes the menu and runs it; a group's shows the
		// group; any other key does nothing.
		press(key: string) {
			const entry = entries.find((candidate) => candidate.key === key);
			if (sequence === undefined || entry === undefined) return;
			if ("sequence" in entry) show(entry.sequence);
			else {
				close();
				commands().run(entry.command.id);
			}
		},
		scroll(step: 1 | -1) {
			list?.scrollBy({ top: (step * list.clientHeight) / 2 });
		},
	};
};

export type LeaderMenuController = ReturnType<typeof createLeaderMenu>;
