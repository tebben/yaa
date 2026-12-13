import { parseLink } from "@yaa/contracts/links";
import type { Place } from "@yaa/contracts/projects";

type LinkRouterOptions = {
	// The project of a worktree, when there is one with that id.
	projectOf(worktree: string): string | undefined;
	hasProject(project: string): boolean;
	// Goes to the place, as the left menu does.
	go(place: Place): void;
	// Opens the worktree, then the panel of that kind on it.
	goToPanel(project: string, worktree: string, panel: string): void;
	// Shows a plugin's section, which gets the path.
	openSection(section: string, path: string): void;
	report(message: string): void;
};

// Opens yaa links (docs/spec/11-platform-services.md, Links): a
// notification's, or one the OS handed yaa. A link only shows something; it
// never changes anything.
export const createLinkRouter = ({
	projectOf,
	hasProject,
	go,
	goToPanel,
	openSection,
	report,
}: LinkRouterOptions) => ({
	open(text: string) {
		const link = parseLink(text);
		if (link === undefined) {
			report(`yaa cannot open the link ${text}.`);
			return;
		}
		switch (link.kind) {
			case "worktree": {
				const project = projectOf(link.worktree);
				if (project === undefined) {
					report("The link's worktree is gone.");
				} else if (link.panel === undefined) {
					go({ project, worktree: link.worktree });
				} else {
					goToPanel(project, link.worktree, link.panel);
				}
				return;
			}
			case "project":
				if (hasProject(link.project)) go({ project: link.project });
				else report("The link's project is gone.");
				return;
			case "section":
				openSection(link.section, link.path);
				return;
		}
	},
});
