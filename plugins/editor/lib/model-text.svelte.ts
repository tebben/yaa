import type { editor } from "monaco-editor/editor";
import { createSubscriber } from "svelte/reactivity";

// A model's text, which reads as reactive state: it changes as the text is
// edited.
export const liveText = (model: editor.ITextModel): (() => string) => {
	const subscribe = createSubscriber((update) => {
		const listener = model.onDidChangeContent(update);
		return () => listener.dispose();
	});
	return () => {
		subscribe();
		return model.getValue();
	};
};
