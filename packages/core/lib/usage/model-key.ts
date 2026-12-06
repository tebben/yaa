// A model's name reduced to the key its price is looked up by
// (docs/decisions/0103-usage-cost-estimate.md). Claude Code names a model by
// id (`claude-opus-5-5`, `claude-opus-4-5[1m]`) and Antigravity and Copilot
// CLI by label (`Claude Opus 5.5`), while the price table has ids, some with
// a provider prefix or a date (`vertex_ai/claude-opus-4-5@20251101`).
export const modelKey = (name: string): string =>
	name
		.toLowerCase()
		.replace(/\[[^\]]*\]\s*$/, "")
		.replace(/^.*\//, "")
		.replace(/[@-]\d{8}$/, "")
		.replace(/-\d{4}-\d{2}-\d{2}$/, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
