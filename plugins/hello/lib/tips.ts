import type { SourcePageInput } from "@yaa/plugin-api";

// The hello plugin's source: a few tips on yaa, the example of a source a
// plugin contributes. Each keeps its key, so a sync changes nothing until a
// tip does.
const TIPS = [
	{
		key: "spaces",
		title: "A plugin can own spaces",
		text: "Hello notes is the hello plugin's own space, declared under kbSpaces in its manifest. It reads and adds to it without asking.",
	},
	{
		key: "extractors",
		title: "A plugin can read new formats",
		text: "Drop a CSV file on a space: the hello plugin's extractor reads it as a table.",
	},
	{
		key: "sources",
		title: "A plugin can be a source",
		text: "These tips come from the hello plugin's source. Follow it from a space to keep them in sync.",
	},
];

export const tipsPage = (): SourcePageInput => ({
	items: TIPS.map(({ key, title, text }) => ({
		key,
		title,
		url: null,
		author: "hello",
		date: null,
		changedAt: null,
		content: { type: "markdown", text },
	})),
	cursor: null,
	more: false,
});
