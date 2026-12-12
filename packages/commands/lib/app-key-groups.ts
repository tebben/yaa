import type { KeyTone } from "@yaa/contracts/plugin-manifest";

// The app's groups of the leader menu; plugins bind under them or declare
// their own (docs/spec/01-ui-layout-theming.md).
export const appKeyGroups = {
	"leader a": { title: "agent", tone: "purple" },
	"leader b": { title: "buffer", tone: "cyan" },
	"leader c": { title: "code", tone: "orange" },
	"leader d": { title: "debug", tone: "red" },
	"leader f": { title: "file", tone: "green" },
	"leader g": { title: "git", tone: "orange" },
	"leader l": { title: "layout", tone: "blue" },
	"leader l m": { title: "move", tone: "blue" },
	"leader l s": { title: "split", tone: "blue" },
	"leader l t": { title: "into tabs", tone: "blue" },
	"leader m": { title: "MCP and skills", tone: "cyan" },
	"leader n": { title: "notifications", tone: "orange" },
	"leader p": { title: "project", tone: "blue" },
	"leader r": { title: "review", tone: "orange" },
	"leader s": { title: "search", tone: "green" },
	"leader t": { title: "terminal", tone: "green" },
	"leader tab": { title: "sections", tone: "blue" },
	"leader u": { title: "app", tone: "blue" },
	"leader v": { title: "views", tone: "blue" },
	"leader w": { title: "worktree", tone: "purple" },
	"leader x": { title: "extensions", tone: "neutral" },
} satisfies Record<string, { title: string; tone: KeyTone }>;
