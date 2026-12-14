import type { BotInput, BotView, ChannelChoices } from "@yaa/contracts/bots";
import type { ModelOption, SectionContext } from "@yaa/plugin-api/ui";
import { coalesce } from "@yaa/ui";
import { BOT_TEMPLATE, botChanged, botInputOf, botProblem } from "../bots.ts";

// The bots, kept up to date by `bots.changed`, and the bot being edited:
// its draft, the channels and models it may pick from, saving and removing
// (docs/spec/16-knowledge-base.md, Bots). The draft stays while the user
// looks elsewhere, so unsaved changes are never lost by leaving the page.
export const createBots = (
	section: SectionContext,
	fail: (reason: unknown) => void,
) => {
	let bots = $state.raw<BotView[]>([]);
	let channels = $state.raw<ChannelChoices[] | undefined>(undefined);
	let models = $state.raw<readonly ModelOption[] | undefined>(undefined);
	let draft = $state<BotInput | undefined>(undefined);
	let editing = $state<string | undefined>(undefined);
	let busy = $state(false);
	// Whether Save was pressed with something missing, which shows what.
	let tried = $state(false);

	const read = coalesce(async () => {
		bots = (await section.workflows.request("bots.list", {})).bots;
	}, fail);
	const subscription = section.workflows.subscribe(
		"bots.changed",
		() => void read(),
	);
	// The first read, which a bot's page opened before it waits for.
	const loaded = read();

	// What a bot may pick from, read when its page opens: the channels of
	// every messages connector, and the connected agents' models.
	const readChoices = () => {
		channels = undefined;
		section.workflows.request("bots.channels", {}).then(
			(answer) => {
				channels = answer.connectors;
			},
			(reason: unknown) => {
				channels = [];
				fail(reason);
			},
		);
		if (models === undefined) {
			section.models.list().then(
				(found) => {
					models = found;
				},
				(reason: unknown) => {
					models = [];
					fail(reason);
				},
			);
		}
	};

	return {
		loaded,
		get bots() {
			return bots;
		},
		get listening() {
			return bots.filter(({ enabled }) => enabled).length;
		},
		get channels() {
			return channels;
		},
		get models() {
			return models;
		},
		get draft() {
			return draft;
		},
		get editing() {
			return editing;
		},
		get busy() {
			return busy;
		},
		get problem() {
			return draft === undefined ? null : botProblem(draft);
		},
		get tried() {
			return tried;
		},
		// Whether the draft holds changes Save would keep; a new bot always.
		get changed() {
			const saved = bots.find(({ id }) => id === editing);
			if (draft === undefined) return false;
			return saved === undefined || botChanged(draft, saved);
		},
		bot: (id: string | undefined) => bots.find((one) => one.id === id),
		// Starts editing a bot, or a new one in the project; back on the bot
		// being edited, its draft stays.
		edit(bot: BotView | undefined, fresh: BotInput) {
			if (draft === undefined || editing !== bot?.id) {
				draft = bot === undefined ? fresh : botInputOf(bot);
				tried = false;
			}
			editing = bot?.id;
			readChoices();
		},
		// Drops the draft's changes.
		revert(fresh: BotInput) {
			const saved = bots.find(({ id }) => id === editing);
			draft = saved === undefined ? fresh : botInputOf(saved);
			tried = false;
		},
		change(patch: Partial<BotInput>) {
			if (draft !== undefined) draft = { ...draft, ...patch };
		},
		refreshChannels: readChoices,
		async save(): Promise<string | undefined> {
			if (draft === undefined) return undefined;
			if (botProblem(draft) !== null) {
				tried = true;
				return undefined;
			}
			busy = true;
			try {
				const { bot } = await section.workflows.request("bots.save", {
					...(editing === undefined ? {} : { id: editing }),
					bot: $state.snapshot(draft),
				});
				editing = bot.id;
				draft = botInputOf(bot);
				tried = false;
				await read();
				return bot.id;
			} catch (reason) {
				fail(reason);
				return undefined;
			} finally {
				busy = false;
			}
		},
		async remove(id: string) {
			await section.workflows.request("bots.remove", { id }).catch(fail);
			draft = undefined;
			editing = undefined;
			await read();
		},
		// Adds Answer as a bot to the project, for a project with no workflow
		// a bot can run.
		async addWorkflow(project: string) {
			const { file } = await section.workflows.request(
				"workflows.addTemplate",
				{
					template: BOT_TEMPLATE,
					scope: "project",
					project,
				},
			);
			return file;
		},
		dispose() {
			subscription.dispose();
		},
	};
};

export type BotsController = ReturnType<typeof createBots>;
