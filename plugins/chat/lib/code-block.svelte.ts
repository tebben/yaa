import { onDestroy } from "svelte";
import { highlight } from "./highlight.ts";

export const createCodeBlock = ({
	code,
	language,
	done,
	copy,
}: {
	code(): string;
	language(): string;
	done(): boolean;
	copy(text: string, copied: () => void): void;
}) => {
	const label = $derived(language().split(/\s/)[0]?.toLowerCase() ?? "");
	const textLines = $derived(code().split("\n"));
	const tokens = $derived(done() ? highlight(code(), label) : undefined);
	let copied = $state<string>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let disposed = false;

	onDestroy(() => {
		disposed = true;
		clearTimeout(timer);
	});

	return {
		get label() {
			return label;
		},
		get textLines() {
			return textLines;
		},
		get tokens() {
			return tokens;
		},
		get copied() {
			return copied === code();
		},
		copy() {
			const text = code();
			copy(text, () => {
				if (disposed || text !== code()) return;
				clearTimeout(timer);
				copied = text;
				timer = setTimeout(() => {
					copied = undefined;
				}, 2_000);
			});
		},
	};
};
