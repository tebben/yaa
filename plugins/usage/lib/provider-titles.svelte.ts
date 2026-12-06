import { errorMessage } from "@yaa/contracts/errors";
import type { PanelAgents } from "@yaa/plugin-api/ui";
import { SvelteMap } from "svelte/reactivity";

// The names of the providers, which a provider is shown by; without them, by
// its id.
export const createProviderTitles = (providers: PanelAgents["providers"]) => {
	const titles = new SvelteMap<string, string>();
	let problem = $state<string>();
	providers().then(
		(listed) => {
			for (const { id, title } of listed) titles.set(id, title);
		},
		(reason: unknown) => {
			problem = errorMessage(reason);
		},
	);
	return {
		get problem() {
			return problem;
		},
		title: (provider: string) => titles.get(provider) ?? provider,
	};
};
