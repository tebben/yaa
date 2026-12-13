import type { AskView } from "@yaa/contracts/workflow-run";

// What the user fills in on an Ask: its fields, starting at their defaults,
// and on an Approve the optional note a Reject sends (docs/spec/10-workflows.md,
// Asks).
export const createAskForm = (
	ask: AskView,
	send: (
		values: Record<string, string>,
		reply?: { approved: boolean; note?: string },
	) => Promise<unknown>,
) => {
	const values = $state<Record<string, string>>(
		Object.fromEntries(
			ask.fields.map((field) => [
				field.id,
				field.default ?? (field.type === "yesNo" ? "no" : ""),
			]),
		),
	);
	let rejecting = $state(false);
	let note = $state("");
	let busy = $state(false);

	const submit = (reply?: { approved: boolean; note?: string }) => {
		busy = true;
		void send({ ...values }, reply).finally(() => {
			busy = false;
		});
	};

	return {
		values,
		get rejecting() {
			return rejecting;
		},
		get note() {
			return note;
		},
		set note(text: string) {
			note = text;
		},
		get busy() {
			return busy;
		},
		submit: () => submit(),
		approve: () => submit({ approved: true }),
		// Opens the note field; Reject in it sends.
		startReject() {
			rejecting = true;
		},
		cancelReject() {
			rejecting = false;
			note = "";
		},
		reject() {
			const text = note.trim();
			submit(
				text === "" ? { approved: false } : { approved: false, note: text },
			);
		},
	};
};

export type AskForm = ReturnType<typeof createAskForm>;
