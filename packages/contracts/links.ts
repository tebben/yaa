// yaa links: where a notification's click, or a link from outside yaa, takes
// you (docs/spec/11-platform-services.md, Links). One text form, which a
// notification carries and the OS scheme wraps; the window routes it.
import * as z from "zod";

// The scheme the OS hands to yaa, as in `yaa-open://worktree/<id>`. Not
// `yaa://`, which serves the app's own pages.
export const LINK_SCHEME = "yaa-open";

export type YaaLink =
	// A worktree, on the given panel or as it was left.
	| { kind: "worktree"; worktree: string; panel?: string }
	// A project's overview.
	| { kind: "project"; project: string }
	// A plugin's section, which gets the rest of the path to show.
	| { kind: "section"; section: string; path: string };

const part = (text: string) => decodeURIComponent(text);

// The link a text names, or undefined when it names none. Takes the text with
// or without the scheme.
export const parseLink = (text: string): YaaLink | undefined => {
	const bare = text.startsWith(`${LINK_SCHEME}://`)
		? text.slice(LINK_SCHEME.length + 3)
		: text;
	const [kind, id, ...rest] = bare.split("/");
	if (id === undefined || id === "") return undefined;
	try {
		switch (kind) {
			case "worktree":
				if (rest.length > 1) return undefined;
				return rest[0] === undefined || rest[0] === ""
					? { kind: "worktree", worktree: part(id) }
					: { kind: "worktree", worktree: part(id), panel: part(rest[0]) };
			case "project":
				return rest.length === 0
					? { kind: "project", project: part(id) }
					: undefined;
			case "section":
				return { kind: "section", section: part(id), path: rest.join("/") };
			default:
				return undefined;
		}
	} catch {
		// A broken %-escape names nothing.
		return undefined;
	}
};

// The text of a link, without the scheme.
export const linkText = (link: YaaLink): string => {
	const at = encodeURIComponent;
	switch (link.kind) {
		case "worktree":
			return link.panel === undefined
				? `worktree/${at(link.worktree)}`
				: `worktree/${at(link.worktree)}/${at(link.panel)}`;
		case "project":
			return `project/${at(link.project)}`;
		case "section":
			return link.path === ""
				? `section/${at(link.section)}`
				: `section/${at(link.section)}/${link.path}`;
	}
};

// A link's text, checked on the way in.
export const yaaLink = z
	.string()
	.refine((text) => parseLink(text) !== undefined, "Not a yaa link");
