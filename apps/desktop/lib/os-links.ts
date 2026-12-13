import { LINK_SCHEME, linkText, parseLink } from "@yaa/contracts/links";
import { app } from "electron";

type OsLinksOptions = {
	// Has the window open the link.
	open(link: string): void;
};

// The link among a start's arguments, as its text without the scheme.
const linkIn = (args: readonly string[]) => {
	for (const arg of args) {
		if (!arg.startsWith(`${LINK_SCHEME}://`)) continue;
		const link = parseLink(arg);
		if (link !== undefined) return linkText(link);
	}
	return undefined;
};

// Links the OS hands yaa, as in `yaa-open://worktree/<id>`
// (docs/spec/11-platform-services.md, Links): on Linux as an argument of a
// start, which the single-instance lock passes to the running app; on macOS
// as an event. One that comes before the window's page has connected waits
// for it, so a link that starts yaa still opens.
export const createOsLinks = ({ open }: OsLinksOptions) => {
	// The packages declare the scheme (electron-builder.yml); a dev build
	// never takes it from the installed app.
	if (app.isPackaged) app.setAsDefaultProtocolClient(LINK_SCHEME);
	let waiting = linkIn(process.argv);
	let connected = false;

	const hand = (link: string | undefined) => {
		if (link === undefined) return;
		if (connected) open(link);
		else waiting = link;
	};
	app.on("open-url", (event, url) => {
		event.preventDefault();
		hand(linkIn([url]));
	});

	return {
		// A second start's arguments.
		started(args: readonly string[]) {
			hand(linkIn(args));
		},
		// The window's page connected to core, and hears what core says.
		pageConnected() {
			connected = true;
			const link = waiting;
			waiting = undefined;
			if (link !== undefined) open(link);
		},
	};
};
