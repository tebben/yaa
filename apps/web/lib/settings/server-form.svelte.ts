import { errorMessage } from "@yaa/contracts/errors";
import type { ModelServer, ServerReport } from "@yaa/contracts/model-servers";
import type { ServersController } from "./servers.svelte.ts";

const PROBE_DELAY_MS = 400;

// A name for a server from its address, until the user gives one.
export const nameFromUrl = (url: string): string => {
	try {
		return new URL(/:\/\//.test(url) ? url : `http://${url}`).hostname;
	} catch {
		return "";
	}
};

// Adding a model server, or changing one: the fields, and what the address
// answers, asked again shortly after each change of the address or key
// (docs/spec/05-agents-chat.md, Model servers).
export const createServerForm = (
	servers: ServersController,
	editing: ModelServer | undefined,
	done: () => void,
) => {
	let url = $state(editing?.url ?? "");
	let name = $state(editing?.name ?? "");
	// Typed anew; empty keeps the kept key.
	let key = $state("");
	let removeKey = $state(false);
	let privateSpaces = $state(editing?.private ?? false);
	let answer = $state<
		| { url: string; local: boolean; report: ServerReport }
		| { problem: string }
		| undefined
	>(undefined);
	let probing = $state(false);
	let saving = $state(false);
	let problem = $state<string | undefined>(undefined);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asked = 0;

	const probe = () => {
		clearTimeout(timer);
		const typed = url.trim();
		if (typed === "") {
			answer = undefined;
			return;
		}
		timer = setTimeout(() => {
			const turn = ++asked;
			probing = true;
			servers
				.probe(
					typed,
					key.trim() === "" ? undefined : key.trim(),
					removeKey ? undefined : editing?.id,
				)
				.then(
					(found) => {
						if (turn === asked) answer = found;
					},
					(reason: unknown) => {
						if (turn === asked) answer = { problem: errorMessage(reason) };
					},
				)
				.finally(() => {
					if (turn === asked) probing = false;
				});
		}, PROBE_DELAY_MS);
	};
	if (editing !== undefined) probe();

	return {
		get url() {
			return url;
		},
		set url(next: string) {
			url = next;
			probe();
		},
		get name() {
			return name;
		},
		set name(next: string) {
			name = next;
		},
		get placeholderName() {
			return nameFromUrl(url) || "Ollama";
		},
		get key() {
			return key;
		},
		set key(next: string) {
			key = next;
			probe();
		},
		get hasKey() {
			return editing?.hasKey === true && !removeKey;
		},
		dropKey() {
			removeKey = true;
			key = "";
			probe();
		},
		// A server on this computer always reads private spaces.
		get local() {
			return answer !== undefined && "local" in answer
				? answer.local
				: editing?.local === true;
		},
		get privateSpaces() {
			return privateSpaces;
		},
		set privateSpaces(next: boolean) {
			privateSpaces = next;
		},
		// The answer to the address as it is typed.
		get answer() {
			return answer;
		},
		get probing() {
			return probing;
		},
		get saving() {
			return saving;
		},
		get problem() {
			return problem;
		},
		get canSave() {
			return url.trim() !== "" && !saving;
		},
		async save() {
			if (url.trim() === "") return;
			saving = true;
			problem = undefined;
			try {
				await servers.save(editing?.id, {
					name: name.trim() || nameFromUrl(url) || "Model server",
					url: url.trim(),
					...(key.trim() !== ""
						? { key: key.trim() }
						: removeKey
							? { key: null }
							: {}),
					private: privateSpaces,
				});
				done();
			} catch (reason) {
				problem = errorMessage(reason);
			} finally {
				saving = false;
			}
		},
		async remove() {
			if (editing === undefined) return;
			try {
				await servers.remove(editing.id);
				done();
			} catch (reason) {
				problem = errorMessage(reason);
			}
		},
		dispose() {
			clearTimeout(timer);
		},
	};
};

export type ServerForm = ReturnType<typeof createServerForm>;
