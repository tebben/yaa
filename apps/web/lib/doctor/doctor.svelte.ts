import type { DoctorItem } from "@yaa/contracts/doctor";
import { errorMessage } from "@yaa/contracts/errors";
import type { CoreConnection } from "../core-connection.ts";
import { doctorGroups, doctorSummary } from "./doctor-groups.ts";

type DoctorOptions = {
	core: CoreConnection;
	report(message: string): void;
	// A worktree to open a sign-in terminal in, if any is there.
	activeWorktree(): string | undefined;
	openTerminal(worktree: string, terminal: string): void;
};

// How long a copied command shows its check mark.
const COPIED_MS = 1500;

// The environment check (docs/spec/11-platform-services.md, First run and
// environment check): open from the palette, or by itself at the first start.
export const createDoctor = ({
	core: { client },
	report,
	activeWorktree,
	openTerminal,
}: DoctorOptions) => {
	let open = $state(false);
	let firstRun = $state(false);
	let checking = $state(false);
	let items = $state.raw<readonly DoctorItem[]>([]);
	let problem = $state<string>();
	let copied = $state<string>();
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;
	const groups = $derived(doctorGroups(items));
	const summary = $derived(doctorSummary(items));

	const check = async () => {
		if (checking) return;
		checking = true;
		problem = undefined;
		try {
			items = (await client.request("doctor.check", {})).items;
		} catch (reason) {
			problem = errorMessage(reason);
		} finally {
			checking = false;
		}
	};

	const show = (first: boolean) => {
		firstRun = first;
		open = true;
		void check();
	};

	return {
		get open() {
			return open;
		},
		get firstRun() {
			return firstRun;
		},
		get checking() {
			return checking;
		},
		get groups() {
			return groups;
		},
		get summary() {
			return summary;
		},
		// Why the check itself failed, such as a core that went away.
		get problem() {
			return problem;
		},
		// The id of the item whose command was just copied.
		get copied() {
			return copied;
		},
		// Whether a sign-in can run in a terminal: a worktree is there for it.
		get canSignIn() {
			return activeWorktree() !== undefined;
		},
		show: () => show(false),
		// At start: opens on the app's first start with a window.
		showOnFirstRun() {
			client.request("doctor.firstRun", {}).then(
				({ firstRun: first }) => {
					if (first) show(true);
				},
				(reason: unknown) => report(errorMessage(reason)),
			);
		},
		close() {
			open = false;
		},
		check,
		copy(item: DoctorItem) {
			if (item.command === undefined) return;
			const id = item.id;
			client.request("clipboard.write", { text: item.command }).then(
				() => {
					copied = id;
					clearTimeout(copiedTimer);
					copiedTimer = setTimeout(() => {
						if (copied === id) copied = undefined;
					}, COPIED_MS);
				},
				(reason: unknown) => report(errorMessage(reason)),
			);
		},
		// Runs an agent's or a connector's sign-in in a terminal of the open
		// worktree, and leaves the check for it.
		async signIn(item: DoctorItem) {
			const worktree = activeWorktree();
			if (worktree === undefined) return;
			try {
				const terminal = item.id.startsWith("provider.")
					? (
							await client.request("agent.signIn", {
								worktree,
								provider: item.id.slice("provider.".length),
							})
						).terminal
					: await client
							.request("connectors.signIn", {
								connector: item.id.slice("connector.".length),
								worktree,
							})
							.then((reply) =>
								reply.kind === "terminal" ? reply.terminal : undefined,
							);
				if (terminal === undefined) return;
				open = false;
				openTerminal(worktree, terminal);
			} catch (reason) {
				report(errorMessage(reason));
			}
		},
	};
};

export type DoctorController = ReturnType<typeof createDoctor>;
